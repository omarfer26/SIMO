"use client";

import { useState, useEffect } from "react";
import { useProductos } from "@/components/catalogo/ProductosContext";
import { useNotificaciones } from "@/components/notificaciones/NotificacionesContext";
import { ACCION_VER_INVENTARIO } from "@/lib/notificaciones/mensajes";
import type { NotificacionNueva } from "@/lib/notificaciones/tipos";
import type { Producto } from "@/components/catalogo/tipos";
import InputText from "@/components/ui/InputText";
import Button from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import ConfirmarVenta from "@/components/ventas/ConfirmarVenta";
import SeleccionarCliente from "@/components/ventas/SeleccionarCliente";
import SelectorCajeroTurno from "@/components/ventas/SelectorCajeroTurno";
import TicketTermico, { type DatosTicket } from "@/components/ventas/TicketTermico";
import type { Cliente } from "@/lib/clientes/tipos";
import { formatoDocumento } from "@/lib/clientes/validaciones";
import type { ItemCanasta } from "@/lib/ventas/tipos";
import { leerIdUsuario, leerRol } from "@/lib/auth/sesion";
import { listarUsuarios } from "@/lib/auth/authService";
import { puedeOperarPOS } from "@/lib/auth/permisos";
import { useRolSesion } from "@/lib/auth/useRolSesion";
import type { UsuarioListado } from "@/lib/auth/tipos";
import HistorialVentas from "@/components/ventas/HistorialVentas";
import ModalAutorizarAnulacion from "@/components/ventas/ModalAutorizarAnulacion";
import ModalAtajosTeclado from "@/components/ventas/ModalAtajosTeclado";
import {
  anexarVentaHistorial,
  listarVentas,
} from "@/lib/ventas/anulacionService";
import type { ResultadoAnulacion, VentaHistorial } from "@/lib/ventas/tipos";
import {
  guardarCanasta,
  leerCanastaGuardada,
  reconstruirCanasta,
  type CanastaRecuperada,
} from "@/lib/ventas/canastaGuardada";

// SCRUM-50 (Camilo) — Formato de pesos para el aviso de venta registrada.
const formatoMoneda = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

// SCRUM-121 (Camilo) — Hora en que se guardó la canasta recuperada.
const formatoHora = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit" });

function cuandoSeGuardo(fecha: Date) {
  const hora = formatoHora.format(fecha);
  return fecha.toDateString() === new Date().toDateString() ? `a las ${hora}` : `ayer a las ${hora}`;
}

// Centro de notificaciones — Todo aviso del POS sale con origen "pos", para no
// repetirlo en cada llamada.
type AvisoPos = Omit<NotificacionNueva, "origen">;

export default function VentasPage() {
  const { productos, origen, descontarStock, reponerStock } = useProductos();
  const { notificar } = useNotificaciones();
  // EP-03 — Solo el Vendedor opera el POS; el Administrador y el Gerente
  // entran únicamente al historial para autorizar anulaciones. El rol vive en
  // una cookie, así que el hook lo lee en el cliente (sin setState en efectos).
  const rol = useRolSesion();
  const operaPOS = puedeOperarPOS(rol);

  // Pestaña que pidió el usuario. Si su rol no opera el POS se le fuerza el
  // historial, que es la vista que ven todos los roles del módulo.
  const [pestañaElegida, setPestañaElegida] = useState<"pos" | "historial">("pos");
  const pestañaActiva: "pos" | "historial" = operaPOS ? pestañaElegida : "historial";
  const [busqueda, setBusqueda] = useState("");
  const [canasta, setCanasta] = useState<ItemCanasta[]>([]);

  // Historial de ventas y anulación con autorización
  const [ventasHistorial, setVentasHistorial] = useState<VentaHistorial[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(true);
  const [ventaParaAnular, setVentaParaAnular] = useState<VentaHistorial | null>(null);
  const [modalAnularAbierto, setModalAnularAbierto] = useState(false);
  const [modalAtajosAbierto, setModalAtajosAbierto] = useState(false);

  // Cargar historial de ventas
  useEffect(() => {
    let activo = true;
    async function cargarHistorial() {
      try {
        const data = await listarVentas();
        if (activo) setVentasHistorial(data);
      } catch (err) {
        console.error("Error cargando historial de ventas:", err);
      } finally {
        if (activo) setCargandoHistorial(false);
      }
    }
    cargarHistorial();
    return () => {
      activo = false;
    };
  }, []);

  // SCRUM-121 (Camilo) — Persistencia de la canasta en el navegador.
  const [recuperacion, setRecuperacion] = useState<"pendiente" | "lista">("pendiente");
  const [recuperada, setRecuperada] = useState<CanastaRecuperada | null>(null);
  if (recuperacion === "pendiente" && origen !== "cargando") {
    setRecuperacion("lista");
    const guardada = leerCanastaGuardada(leerIdUsuario());
    if (guardada) {
      const resultado = reconstruirCanasta(guardada, productos);
      setCanasta(resultado.items);
      setRecuperada(resultado);
    }
  }

  // 2. Guardar: cada vez que cambia la canasta
  useEffect(() => {
    if (recuperacion === "lista") guardarCanasta(canasta, leerIdUsuario());
  }, [canasta, recuperacion]);

  const [confirmando, setConfirmando] = useState(false);

  // SCRUM-123 (Camilo) — Cliente de la venta. null = Consumidor final.
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [eligiendoCliente, setEligiendoCliente] = useState(false);
  const [aperturasCliente, setAperturasCliente] = useState(0);

  // Ticket / Comprobante Térmico de 80mm
  const [ticketImprimir, setTicketImprimir] = useState<DatosTicket | null>(null);

  // Cajero / Vendedor en turno POS
  const [cajeroActual, setCajeroActual] = useState<UsuarioListado | null>(null);
  const [cajerosDisponibles, setCajerosDisponibles] = useState<UsuarioListado[]>([]);
  const [cargandoCajeros, setCargandoCajeros] = useState(true);

  // Cargar usuarios para asociar la transacción al cajero en turno.
  // EP-03 — GET /api/users es de ADMIN y GERENTE, y un 403 cierra la sesión
  // (apiClient.ts): al Vendedor no se le pide. Al registrar la venta el backend
  // toma al vendedor del token, así que no necesita elegir cajero.
  useEffect(() => {
    let activo = true;
    async function cargarCajeros() {
      const rolSesion = leerRol();
      if (rolSesion !== "ADMIN" && rolSesion !== "GERENTE") {
        if (!activo) return;
        setCajerosDisponibles([]);
        setCajeroActual(null);
        setCargandoCajeros(false);
        return;
      }

      try {
        const lista = await listarUsuarios();
        if (!activo) return;
        const activos = lista.filter((u) => u.activo);
        setCajerosDisponibles(activos);

        const idSesion = leerIdUsuario();
        const enSesion = activos.find((u) => u.id === idSesion);
        setCajeroActual(enSesion || activos[0] || null);
      } catch (err) {
        console.error("Error al cargar cajeros en turno:", err);
      } finally {
        if (activo) setCargandoCajeros(false);
      }
    }
    cargarCajeros();
    return () => {
      activo = false;
    };
  }, []);

  const abrirBuscarCliente = () => {
    setAperturasCliente((n) => n + 1);
    setEligiendoCliente(true);
  };

  // Centro de notificaciones — Antes el POS tenía un Toast propio (un useState
  // con su setTimeout) pintado a mano en el JSX. Ahora el aviso entra a la cola
  // global: ahí se decide cuánto dura, cómo se ve, cómo lo anuncia el lector de
  // pantalla y si queda en la Campana. Las alertas de stock NO se disparan acá:
  // descontarStock/reponerStock mueven el catálogo y VigilanteStockMinimo avisa.
  const avisar = (aviso: AvisoPos) => notificar({ origen: "pos", ...aviso });

  // 1. Buscador Predictivo (Filtra por nombre o SKU)
  const productosFiltrados = productos.filter((p) => {
    const termino = busqueda.toLowerCase();
    return (
      p.estado === "Activo" &&
      (p.nombre.toLowerCase().includes(termino) ||
        p.codigo.toLowerCase().includes(termino))
    );
  });

  const getStockDisponible = (producto: Producto) => {
    const enCanasta = canasta.find((item) => item.producto.id === producto.id)?.cantidad || 0;
    return producto.stockActual - enCanasta;
  };

  // 2. Funciones de Canasta
  // Devuelve si el producto alcanzó a entrar, para no festejar un escaneo que
  // se rechazó por falta de stock.
  const agregarProducto = (producto: Producto): boolean => {
    const stockDisponible = getStockDisponible(producto);

    if (stockDisponible <= 0) {
      avisar({
        variante: "critico",
        titulo: `Agotado: ${producto.nombre}`,
        detalle: `${producto.codigo} · no quedan unidades disponibles para la canasta.`,
        accion: ACCION_VER_INVENTARIO,
      });
      return false;
    }

    setCanasta((prev) => {
      const existe = prev.find((item) => item.producto.id === producto.id);

      if (existe) {
        return prev.map((item) =>
          item.producto.id === producto.id
            ? { ...item, cantidad: item.cantidad + 1 }
            : item
        );
      }

      return [...prev, { producto, cantidad: 1 }];
    });
    return true;
  };

  // Función para procesar y agregar directamente un código de barras / SKU escaneado
  const procesarCodigoEscaneado = (skuOcodigo: string) => {
    const codigoLimpio = skuOcodigo.trim().toLowerCase();
    if (!codigoLimpio) return;

    const productoEncontrado = productos.find(
      (p) => p.estado === "Activo" && p.codigo.trim().toLowerCase() === codigoLimpio
    );

    if (productoEncontrado) {
      if (agregarProducto(productoEncontrado)) {
        avisar({
          variante: "exito",
          titulo: "Escaneado y agregado",
          detalle: productoEncontrado.nombre,
          // El lector de códigos dispara esto varias veces por minuto: dura poco
          // a propósito, como el aviso anterior (2500 ms).
          duracionMs: 2500,
        });
      }
      setBusqueda("");
    } else {
      avisar({
        variante: "critico",
        titulo: "Código no encontrado",
        detalle: `Ningún producto activo coincide con “${skuOcodigo.trim()}”.`,
      });
    }
  };

  // 3. Listener para Lector de Código de Barras USB y Atajos de Teclado Globales en Caja POS
  // Atajos:
  // - F1: Guía de comandos rápidos
  // - F2: Procesar cobro / Confirmar venta
  // - F4: Enfocar buscador predictivo de SKU / Producto
  // - Esc: Limpiar carrito / vaciar canasta
  // - F3: Buscar / asociar cliente
  // - F8: Anular última venta
  useEffect(() => {
    let buffer = "";
    let ultimoTiempo = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Atajo F1: Guía de atajos de teclado
      if (e.key === "F1") {
        e.preventDefault();
        setModalAtajosAbierto((prev) => !prev);
        return;
      }

      // Atajo F2: Procesar cobro / Confirmar venta (según HU de atajos globales)
      if (e.key === "F2") {
        e.preventDefault();
        if (canasta.length > 0) {
          setConfirmando(true);
        } else {
          avisar({
            variante: "aviso",
            titulo: "Canasta vacía",
            detalle: "Agregue al menos un producto a la canasta antes de procesar el cobro.",
          });
        }
        return;
      }

      // Atajo F4: Enfocar buscador de SKU / productos
      if (e.key === "F4") {
        e.preventDefault();
        const inputBuscar = document.querySelector<HTMLInputElement>('input[name="busqueda"]');
        if (inputBuscar) {
          inputBuscar.focus();
          inputBuscar.select();
        }
        return;
      }

      // Atajo Esc: Limpiar carrito / canasta
      if (e.key === "Escape") {
        // Si hay modales abiertos, dejar que el modal gestione su propio cierre
        if (confirmando || eligiendoCliente || modalAnularAbierto || modalAtajosAbierto) {
          return;
        }

        if (canasta.length > 0) {
          e.preventDefault();
          if (window.confirm("¿Deseas limpiar y vaciar la canasta de compras actual?")) {
            setCanasta([]);
            avisar({
              variante: "info",
              titulo: "Canasta limpiada",
              detalle: "Se vació la canasta de compras.",
              duracionMs: 2500,
            });
          }
        } else if (busqueda.trim().length > 0) {
          e.preventDefault();
          setBusqueda("");
        }
        return;
      }

      // Atajo F3: Buscar/seleccionar cliente
      if (e.key === "F3") {
        e.preventDefault();
        abrirBuscarCliente();
        return;
      }

      // Atajo F8: Anular última venta
      if (e.key === "F8") {
        e.preventDefault();
        const ultima = ventasHistorial.find((v) => v.estado === "COMPLETADA");
        if (ultima) {
          setVentaParaAnular(ultima);
          setModalAnularAbierto(true);
        } else {
          avisar({
            variante: "aviso",
            titulo: "Sin ventas activas",
            detalle: "No hay ventas recientes pendientes de anulación.",
          });
        }
        return;
      }

      // Atajo Delete / Supr adicional: Vaciar canasta
      if (e.key === "Delete" && e.ctrlKey) {
        if (canasta.length > 0) {
          e.preventDefault();
          if (window.confirm("¿Deseas vaciar la canasta de compras actual?")) {
            setCanasta([]);
          }
        }
        return;
      }

      // Ignorar teclas especiales que no corresponden a caracteres imprimibles ni Enter
      if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") {
        return;
      }

      const ahora = Date.now();
      const delta = ahora - ultimoTiempo;
      ultimoTiempo = ahora;

      // Si el tiempo entre teclas supera 65ms, se asume entrada manual y se reinicia el búfer del escáner
      if (delta > 65) {
        buffer = "";
      }

      if (e.key === "Enter") {
        // Los lectores USB envían "Enter" tras volcar el código a alta velocidad
        if (buffer.length >= 2) {
          e.preventDefault();
          procesarCodigoEscaneado(buffer);
          buffer = "";
        }
        return;
      }

      // Si es un solo carácter imprimible
      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [productos, canasta, ventasHistorial]);

  const modificarCantidad = (id: number, delta: number) => {
    // La revisión se hace fuera del actualizador de setCanasta: notificar desde
    // ahí dentro sería un efecto secundario en plena cuenta de React (en doble
    // render estricto el mismo aviso saldría dos veces).
    const item = canasta.find((linea) => linea.producto.id === id);
    if (!item) return;

    const nuevaCantidad = item.cantidad + delta;
    if (nuevaCantidad < 1) return; // Para eliminar, se usa otra función

    if (nuevaCantidad > item.producto.stockActual) {
      avisar({
        variante: "critico",
        titulo: `Stock insuficiente: ${item.producto.nombre}`,
        detalle: `Solo quedan ${item.producto.stockActual} ${item.producto.unidadMedida.toLowerCase()} en total.`,
      });
      return;
    }

    setCanasta((prev) =>
      prev.map((linea) => (linea.producto.id === id ? { ...linea, cantidad: nuevaCantidad } : linea)),
    );
  };

  const eliminarDeCanasta = (id: number) => {
    setCanasta((prev) => prev.filter((item) => item.producto.id !== id));
  };

  // 3. Cálculos Totales
  const total = canasta.reduce(
    (sum, item) => sum + item.producto.precioVenta * item.cantidad,
    0
  );


  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8 relative">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {pestañaActiva === "pos" ? "Punto de Venta (POS)" : "Historial y Anulación de Ventas"}
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {pestañaActiva === "pos"
              ? "Busca productos, escanea con el lector USB o registra transacciones de caja."
              : "Consulta transacciones registradas y autoriza la anulación de ventas con credenciales gerenciales."}
          </p>
        </div>

        {/* Pestañas de Navegación y Acceso Rápido */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
            {operaPOS && (
              <button
                type="button"
                onClick={() => setPestañaElegida("pos")}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all ${
                  pestañaActiva === "pos"
                    ? "bg-white text-emerald-700 shadow-xs dark:bg-zinc-700 dark:text-emerald-400"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Punto de Venta (POS)
              </button>
            )}
            <button
              type="button"
              onClick={() => setPestañaActiva("pos")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all ${pestañaActiva === "pos"
                  ? "bg-white text-emerald-700 shadow-xs dark:bg-zinc-700 dark:text-emerald-400"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              Punto de Venta (POS)
            </button>
            <button
              type="button"
              onClick={() => setPestañaActiva("historial")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all ${pestañaActiva === "historial"
                  ? "bg-white text-emerald-700 shadow-xs dark:bg-zinc-700 dark:text-emerald-400"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Historial y Anulaciones ({ventasHistorial.length})
            </button>
          </div>

          {/* Botón de Ayuda de Atajos de Teclado F1 */}
          {pestañaActiva === "pos" && (
            <Button
              variant="secondary"
              className="text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-xs"
              onClick={() => setModalAtajosAbierto(true)}
              title="Ver guía de atajos de teclado (F1)"
            >
              <kbd className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                F1
              </kbd>
              <span>Atajos</span>
            </Button>
          )}

          {/* Botón directo de anulación desde el POS */}
          {pestañaActiva === "pos" && (
            <Button
              variant="danger"
              className="text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-xs"
              onClick={() => {
                const ultima = ventasHistorial.find((v) => v.estado === "COMPLETADA");
                if (ultima) {
                  setVentaParaAnular(ultima);
                  setModalAnularAbierto(true);
                } else {
                  setPestañaElegida("historial");
                  avisar({
                    variante: "aviso",
                    titulo: "No hay ventas recientes activas",
                    detalle: "Seleccione una del historial para anularla.",
                  });
                }
              }}
              title="Anular la venta más reciente registrada en caja"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Anular Venta
            </Button>
          )}

          {pestañaActiva === "pos" && (
            <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Lector USB Activo
            </div>
          )}
        </div>
      </div>

      {/* VISTA 1: HISTORIAL Y ANULACIONES */}
      {pestañaActiva === "historial" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 animate-in fade-in duration-200">
          <HistorialVentas
            ventas={ventasHistorial}
            cargando={cargandoHistorial}
            onSolicitarAnulacion={(venta) => {
              setVentaParaAnular(venta);
              setModalAnularAbierto(true);
            }}
          />
        </div>
      )}

      {/* VISTA 2: PUNTO DE VENTA (POS) */}
      {pestañaActiva === "pos" && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 animate-in fade-in duration-200">
          {/* Lado Izquierdo: Buscador y Catálogo */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <InputText
              name="busqueda"
              placeholder="🔍 Buscar por nombre, SKU [F4] o escanear código de barras..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && busqueda.trim().length > 0) {
                  e.preventDefault();
                  procesarCodigoEscaneado(busqueda.trim());
                }
              }}
              autoComplete="off"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto pr-2 max-h-[65vh]">
              {productosFiltrados.length === 0 ? (
                <p className="text-sm text-zinc-500 col-span-2 py-4">No se encontraron productos.</p>
              ) : (
                productosFiltrados.map((prod) => {
                  const stockDisponible = getStockDisponible(prod);
                  const sinStock = stockDisponible <= 0;

                  return (
                    <div
                      key={prod.id}
                      className={`flex flex-col justify-between rounded-lg border p-4 shadow-sm transition-colors
                      ${!sinStock
                          ? "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                          : "border-red-300 bg-red-50/80 dark:border-red-900 dark:bg-red-950/30"
                        }
                    `}
                    >
                      <div>
                        <div className="flex justify-between items-start">
                          <span className="text-xs font-mono text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                            {prod.codigo}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${!sinStock
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300"
                              : "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300"
                              }`}
                          >
                            Stock Disp: {stockDisponible}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>Alm: <strong className="text-zinc-700 dark:text-zinc-300">{prod.stockAlmacen}</strong></span>
                          <span>·</span>
                          <span>Bod: <strong className="text-zinc-700 dark:text-zinc-300">{prod.stockBodega}</strong></span>
                          {prod.stockAlmacen === 0 && prod.stockBodega > 0 && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
                              En Bodega
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {prod.nombre}
                        </h3>
                        <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                          ${prod.precioVenta.toLocaleString()}
                        </p>
                      </div>

                      <Button
                        className={`mt-4 w-full transition-all ${sinStock ? "opacity-75 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-800 text-white cursor-not-allowed" : ""}`}
                        disabled={sinStock}
                        onClick={() => agregarProducto(prod)}
                      >
                        {!sinStock ? "Agregar a Canasta" : "Sin stock disponible"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        {/* Lado Derecho: Canasta de Compras */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm flex flex-col h-full max-h-[75vh] dark:border-zinc-800 dark:bg-zinc-900">
            <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3 mb-4 space-y-3">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Canasta de Compras
              </h2>

              {/* Selector de Cajero / Vendedor en turno. Solo aparece si el rol
                  puede listar usuarios (ver el efecto de arriba). */}
              {cajerosDisponibles.length > 0 && (
                <SelectorCajeroTurno
                  cajeroActual={cajeroActual}
                  cajerosDisponibles={cajerosDisponibles}
                  cargando={cargandoCajeros}
                  onCambiarCajero={(cajero) => {
                    setCajeroActual(cajero);
                    avisar({
                      variante: "info",
                      titulo: "Cajero en turno",
                      detalle: cajero.nombreCompleto,
                    });
                  }}
                />
              </div>

              {/* SCRUM-121 (Camilo) — Aviso de canasta recuperada, con lo que
                se quitó o se ajustó porque el catálogo cambió mientras tanto. */}
              {recuperada && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200"
                >
                  <div className="flex-1 space-y-1">
                    <p>
                      Recuperamos la canasta que quedó sin terminar (guardada{" "}
                      {cuandoSeGuardo(recuperada.guardadaEn)}).
                    </p>
                    {recuperada.quitados.length > 0 && (
                      <p className="text-xs">
                        Se quitaron porque ya no están disponibles:{" "}
                        <strong>{recuperada.quitados.join(", ")}</strong>.
                      </p>
                    )}
                    {recuperada.ajustados.length > 0 && (
                      <p className="text-xs">
                        Se bajó la cantidad al stock que queda:{" "}
                        <strong>{recuperada.ajustados.join(", ")}</strong>.
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => setRecuperada(null)}
                    className="text-sky-500 hover:text-sky-700 dark:hover:text-sky-300"
                    aria-label="Cerrar aviso"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                {canasta.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-zinc-400">
                    <p className="text-sm">La canasta está vacía</p>
                    <p className="text-xs mt-1">Busca un producto y presiona Agregar</p>
                  </div>
                ) : (
                  canasta.map((item) => {
                    const limiteAlcanzado = item.cantidad >= item.producto.stockActual;

                    return (
                      <div key={item.producto.id} className="flex flex-col gap-2 p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-100 dark:border-zinc-800">
                        <div className="flex justify-between items-start">
                          <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100 leading-tight">
                            {item.producto.nombre}
                          </h4>
                          <button
                            onClick={() => eliminarDeCanasta(item.producto.id)}
                            className="text-zinc-400 hover:text-red-600 transition-colors"
                            title="Eliminar"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-1">
                          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md">
                            <button
                              className="px-2 py-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                              onClick={() => modificarCantidad(item.producto.id, -1)}
                            >
                              -
                            </button>
                            <span className="text-sm font-medium w-8 text-center text-zinc-900 dark:text-zinc-100">
                              {item.cantidad}
                            </span>
                            <button
                              className={`px-2 py-1 transition-colors ${limiteAlcanzado ? "text-zinc-300 dark:text-zinc-600 cursor-not-allowed" : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
                              disabled={limiteAlcanzado}
                              onClick={() => modificarCantidad(item.producto.id, 1)}
                              title={limiteAlcanzado ? "Stock máximo alcanzado" : "Aumentar cantidad"}
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              ${item.producto.precioVenta.toLocaleString()} c/u
                            </p>
                            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                              ${(item.producto.precioVenta * item.cantidad).toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {/* Indicador de deducción en cascada: Almacén vs Bodega */}
                        {item.cantidad > item.producto.stockAlmacen && (
                          <div className="mt-1 flex items-center gap-1.5 rounded bg-amber-50/80 px-2 py-1 text-[11px] text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
                            <span>📦 Despacho cascada:</span>
                            <strong>
                              {Math.min(item.cantidad, item.producto.stockAlmacen)} Almacén +{" "}
                              {item.cantidad - Math.min(item.cantidad, item.producto.stockAlmacen)} Bodega
                            </strong>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* SCRUM-123 (Camilo) — Cliente de la venta: Consumidor final o
                el elegido en el modal, con sus datos para la factura. */}
              <section className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Cliente
                    </p>
                    {cliente ? (
                      <>
                        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {cliente.nombre}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {cliente.tipoDocumento} {formatoDocumento(cliente.documento)}
                          {cliente.telefono && ` · ${cliente.telefono}`}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-zinc-700 dark:text-zinc-300">Consumidor final</p>
                    )}
                  </div>
                  {cliente && (
                    <button
                      onClick={() => setCliente(null)}
                      className="shrink-0 text-xs text-zinc-400 hover:text-red-600"
                      title="Quitar cliente (Consumidor final)"
                    >
                      Quitar
                    </button>
                  )}
                </div>
                <Button variant="secondary" className="mt-2 w-full" onClick={abrirBuscarCliente}>
                  {cliente ? "Cambiar cliente" : "🔍 Buscar por Cédula/NIT"}
                </Button>
              </section>

              <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex justify-between items-center mb-6">
                  <span className="text-base font-medium text-zinc-600 dark:text-zinc-400">Total a Cobrar</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    ${total.toLocaleString()}
                  </span>
                </div>
                <Button
                  className="w-full h-12 text-base shadow-sm"
                  disabled={canasta.length === 0}
                  onClick={() => setConfirmando(true)}
                >
                  Confirmar Venta <span className="ml-1 text-xs opacity-75 font-mono">[F2]</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Ayuda de Atajos de Teclado F1 */}
      <ModalAtajosTeclado
        isOpen={modalAtajosAbierto}
        onClose={() => setModalAtajosAbierto(false)}
      />

      {/* Modal de Autorización Gerencial para Anular Venta */}
      <ModalAutorizarAnulacion
        venta={ventaParaAnular}
        isOpen={modalAnularAbierto}
        onClose={() => {
          setModalAnularAbierto(false);
          setVentaParaAnular(null);
        }}
        onAnulacionExitosa={(resultado, ventaAnulada) => {
          // 1. Actualizar estado local del historial
          setVentasHistorial((prev) =>
            prev.map((v) =>
              v.idVenta === resultado.idVenta
                ? {
                  ...v,
                  estado: "ANULADA",
                  anulacion: {
                    fecha: resultado.fechaAnulacion,
                    autorizadoPor: resultado.autorizadoPor.nombre,
                    idAutorizador: resultado.autorizadoPor.id,
                    rolAutorizador: resultado.autorizadoPor.rol,
                    motivo: "Anulación autorizada en el POS",
                  },
                }
                : v,
            ),
          );

          // 2. Restituir el stock al catálogo/inventario
          reponerStock(
            ventaAnulada.items.map((it) => ({
              id: it.idProducto,
              cantidad: it.cantidad,
            })),
          );

          // El aviso de reposición no se arma acá: reponerStock ya movió el
          // catálogo y VigilanteStockMinimo detecta la transición de cada producto.
          avisar({
            variante: "exito",
            titulo: "Venta anulada",
            detalle: resultado.mensaje,
          });
        }}
      />

      {/* SCRUM-50 (Camilo) — Modal de confirmación de venta: método de pago,
          descuento, total y cambio. No se cierra al hacer clic afuera, para
          no perder lo que se escribió por un clic accidental. */}
      <Modal
        isOpen={confirmando}
        onClose={() => setConfirmando(false)}
        title="Confirmar venta"
        maxWidth="lg"
        closeOnBackdropClick={false}
      >
        <ConfirmarVenta
          items={canasta}
          cliente={cliente}
          cajero={cajeroActual}
          onCancelar={() => setConfirmando(false)}
          onConfirmada={(venta, cambio, info) => {
            const itemsVendidos = [...canasta];
            const clienteVendido = cliente;
            const cajeroVendido = cajeroActual;

            descontarStock(
              canasta.map((item) => ({ id: item.producto.id, cantidad: item.cantidad })),
            );
            setConfirmando(false);
            setCanasta([]);
            setCliente(null);
            setRecuperada(null);
            setBusqueda("");

            // Preparar datos del comprobante térmico de 80mm
            setTicketImprimir({
              venta,
              items: itemsVendidos,
              cliente: clienteVendido,
              cajero: cajeroVendido,
              metodoPago: info?.metodoPago ?? "EFECTIVO",
              subtotal: info?.subtotal ?? venta.total,
              descuento: info?.descuento ?? 0,
              impuestos: info?.impuestos ?? 0,
              total: info?.total ?? venta.total,
              recibido: info?.recibido ?? 0,
              cambio: info?.cambio ?? cambio,
              referenciaPago: info?.soportePago?.referencia,
            });

            // Guardar en el historial de transacciones para trazabilidad y anulación
            const ventaGuardadaHistorial = anexarVentaHistorial(
              venta,
              {
                metodoPago: info?.metodoPago ?? "EFECTIVO",
                idCliente: clienteVendido?.id ?? null,
                idVendedor: cajeroVendido?.id ?? null,
                items: itemsVendidos,
                subtotal: info?.subtotal ?? venta.total,
                descuento: info?.descuento ?? 0,
                impuestos: info?.impuestos ?? 0,
                total: info?.total ?? venta.total,
                soportePago: info?.soportePago ?? null,
              },
              cajeroVendido?.nombreCompleto,
              clienteVendido?.nombre,
              clienteVendido?.documento,
            );
            setVentasHistorial((prev) => [ventaGuardadaHistorial, ...prev]);

            avisar({
              variante: "exito",
              titulo: `Venta #${venta.idVenta} registrada`,
              detalle:
                `${formatoMoneda.format(venta.total)}` +
                (cambio > 0 ? ` · Cambio ${formatoMoneda.format(cambio)}` : ""),
            });
          }}
        />
      </Modal>

      {/* Modal de Comprobante Térmico (80mm) con vista previa e impresión directa */}
      <Modal
        isOpen={Boolean(ticketImprimir)}
        onClose={() => setTicketImprimir(null)}
        title="Comprobante de Venta (80mm)"
        maxWidth="md"
      >
        {ticketImprimir && (
          <TicketTermico
            datos={ticketImprimir}
            onCerrar={() => setTicketImprimir(null)}
          />
        )}
      </Modal>

      {/* SCRUM-123 (Camilo) — Modal de búsqueda rápida por Cédula/NIT. */}
      <SeleccionarCliente
        key={aperturasCliente}
        abierto={eligiendoCliente}
        onCerrar={() => setEligiendoCliente(false)}
        onSeleccionar={(elegido) => {
          setCliente(elegido);
          setEligiendoCliente(false);
        }}
      />
    </main>
  );
}
