"use client";

// SCRUM-31 (Camilo) — Estado compartido de productos entre /catalogo y
// /formuProductos. Antes cada página tenía su propia lista por separado:
// el formulario de crear producto armaba el objeto y solo lo mandaba a la
// consola del navegador (console.log), así que nunca aparecía en el
// catálogo — eso es lo que se arregló acá. Ahora las dos páginas leen y
// escriben la MISMA lista, guardada con Context + useState, empezando
// desde `productosMock`. Se provee una sola vez en app/layout.tsx (junto
// al Shell), para que sobreviva mientras se navega entre páginas.
//
// SCRUM-catalogoBD (Camilo) — La lista ya no arranca de `productosMock`: al
// abrir la app se le pide al backend (GET /api/products), que la lee de la
// base de datos. Los nombres que llegan son los de la tabla `productos`
// (sku, stock_total, stock_minimo_bodega...) y `aProducto` los convierte a
// los que usa el frontend.
//
// (Camilo, 2026-11-10) — Ya no hay respaldo con productos de prueba: si el
// backend no responde, la lista queda vacía y `origen` vale "error" para
// que cada pantalla avise que no se pudo traer el inventario real (y ofrezca
// reintentar con refrescarProductos).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { productosMock } from "./productos.mock";
import { leerToken } from "@/lib/auth/sesion";
import type { Categoria, Producto } from "./tipos";

type ProductoNuevo = Omit<Producto, "id" | "stockActual" | "stockBodega" | "stockAlmacen" | "estado">;

// SCRUM-155 (Camilo) — Resultado de crear un producto. Antes la función no
// devolvía nada: si el backend lo rechazaba salía un alert() y el formulario
// igual mostraba "¡Éxito!". Ahora dice si se guardó y, si no, por qué y en
// qué campo (para pintar el error debajo de ese campo).
export type ResultadoAgregarProducto =
  | { ok: true }
  | { ok: false; mensaje: string; campo?: "codigo" | "precioVenta" };

// De dónde salió la lista que se está mostrando.
export type OrigenProductos = "cargando" | "backend" | "error";

interface ProductosContextValue {
  productos: Producto[];
  origen: OrigenProductos;
  /** Momento del último GET /products que sí respondió (null si aún no hay). */
  ultimaSincronizacion: Date | null;
  agregarProducto: (datos: ProductoNuevo) => Promise<ResultadoAgregarProducto>;
  descontarStock: (vendidos: { id: number; cantidad: number }[]) => void;
  reponerStock: (devueltos: { id: number; cantidad: number }[]) => void;
  actualizarUbicaciones: (id: number, saldoBodega: number, saldoAlmacen: number) => void;
  limpiarProductos: () => void;
  /**
   * Centro de notificaciones — Vuelve a pedir el catálogo al backend y dice si
   * funcionó. Lo llama VigilanteStockMinimo en su sondeo periódico; devuelve
   * false sin tocar `productos` ni `origen`, porque lo que ya está en pantalla
   * sigue siendo la última foto válida del inventario.
   */
  refrescarProductos: () => Promise<boolean>;
}

const ProductosContext = createContext<ProductosContextValue | null>(null);

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

// (Ramón, integración Sprint 3) — /api/products ahora exige sesión: antes
// cualquiera podía crear productos y leer los precios de compra sin iniciar
// sesión. Se envía el mismo token que usa apiClient. El backend le devuelve
// precio_compra = null al Vendedor (costo confidencial).
function cabecerasSesion(): Record<string, string> {
  const token = leerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Fila de producto tal como sale de la tabla `productos`
// (backend/db/migrations/003_catalogo.sql). Los NUMERIC de PostgreSQL llegan
// como texto ("89900.00"), por eso se aceptan texto o número. `categoria` y
// `unidad` (los nombres) son opcionales: si el backend no los manda, se
// deducen del id con las tablitas de abajo.
interface ProductoApi {
  id_producto: number;
  id_categoria: number;
  id_unidad?: number;
  sku: string;
  nombre: string;
  descripcion: string | null;
  precio_compra: string | number | null;
  precio_venta: string | number;
  stock_total: string | number;
  // SCRUM-124 (Camilo) — Opcionales por si el backend no los manda.
  stock_bodega?: string | number;
  stock_almacen?: string | number;
  stock_minimo_bodega: string | number;
  estado: boolean;
  categoria?: string;
  unidad?: string;
}

// Mismos id que crean la migración y los datos de prueba del backend en una
// base nueva. Lo ideal es que el backend mande el nombre directamente.
const NOMBRE_CATEGORIA: Record<number, Categoria> = {
  1: "Electrónica",
  2: "Ropa",
  3: "Ferretería",
  4: "Papelería",
  5: "Hogar",
};
const NOMBRE_UNIDAD: Record<number, string> = {
  1: "Unidad",
  2: "Kilogramo",
  3: "Gramo",
  4: "Litro",
};

function aProducto(fila: ProductoApi): Producto {
  return {
    id: fila.id_producto,
    codigo: fila.sku,
    nombre: fila.nombre,
    descripcion: fila.descripcion ?? "",
    categoria:
      (fila.categoria as Categoria | undefined) ??
      NOMBRE_CATEGORIA[fila.id_categoria] ??
      (`Categoría ${fila.id_categoria}` as Categoria),
    unidadMedida:
      fila.unidad ?? NOMBRE_UNIDAD[fila.id_unidad ?? 1] ?? "Unidad",
    precioCompra: Number(fila.precio_compra),
    precioVenta: Number(fila.precio_venta),
    stockActual: Number(fila.stock_total),
    // SCRUM-124 (Camilo) — Si el backend no manda el reparto, se asume que
    // todo está en Bodega, que es donde entra la mercancía.
    stockBodega: Number(fila.stock_bodega ?? fila.stock_total),
    stockAlmacen: Number(fila.stock_almacen ?? 0),
    stockMinimo: Number(fila.stock_minimo_bodega),
    estado: fila.estado ? "Activo" : "Inactivo",
  };
}

// El backend entrega los productos por páginas; se piden todas, porque el
// catálogo busca y filtra en el navegador sobre la lista completa.
async function pedirProductos(): Promise<Producto[]> {
  const filas: ProductoApi[] = [];
  const token = typeof window !== "undefined" ? leerToken() : null;
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
  for (let pagina = 1; ; pagina++) {
    const res = await fetch(`${API_URL}/products?page=${pagina}&limit=100`, { headers });
    if (!res.ok) throw new Error(`GET /products respondió ${res.status}`);
    const cuerpo: { data: ProductoApi[]; meta?: { hasNextPage?: boolean } } =
      await res.json();
    filas.push(...cuerpo.data);
    if (!cuerpo.meta?.hasNextPage) break;
  }
  return filas.map(aProducto);
}

// La carga devuelve un resultado en lugar de lanzar, para que quien llama
// decida qué hacer si falla (marcar el error en la primera carga, o avisar
// en una revalidación) sin repetir el try/catch en cada sitio.
type ResultadoCarga = { ok: true; lista: Producto[] } | { ok: false; error: unknown };

async function cargarLista(): Promise<ResultadoCarga> {
  try {
    return { ok: true, lista: await pedirProductos() };
  } catch (error) {
    return { ok: false, error };
  }
}

export function ProductosProvider({ children }: { children: ReactNode }) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [origen, setOrigen] = useState<OrigenProductos>("cargando");
  const [ultimaSincronizacion, setUltimaSincronizacion] = useState<Date | null>(null);

  useEffect(() => {
    let vigente = true;
    cargarLista().then((resultado) => {
      if (!vigente) return;
      if (resultado.ok) {
        setProductos(resultado.lista);
        setOrigen("backend");
        setUltimaSincronizacion(new Date());
        return;
      }
      console.error("No se pudo cargar el catálogo desde el backend", resultado.error);
      setProductos([]);
      setOrigen("error");
    });
    return () => {
      vigente = false;
    };
  }, []);

  const refrescarProductos = useCallback(async (): Promise<boolean> => {
    const resultado = await cargarLista();
    if (!resultado.ok) {
      console.error("No se pudo revalidar el catálogo desde el backend", resultado.error);
      return false;
    }
    setProductos(resultado.lista);
    setOrigen("backend");
    setUltimaSincronizacion(new Date());
    return true;
  }, []);

  async function agregarProducto(datos: ProductoNuevo): Promise<ResultadoAgregarProducto> {
    try {
      const categoryMap: Record<string, number> = {
        "Electrónica": 1,
        "Ropa": 2,
        "Ferretería": 3,
        "Papelería": 4,
        "Hogar": 5
      };

      // (Camilo) — IDs de la tabla `unidades_medida` del esquema de Ramón
      // (003_catalogo.sql). El formulario tiene la unidad como texto libre,
      // así que se aceptan nombre y abreviatura; si no coincide, "Unidad".
      const unitMap: Record<string, number> = {
        "unidad": 1, "und": 1,
        "kilogramo": 2, "kg": 2,
        "gramo": 3, "g": 3,
        "litro": 4, "litros": 4, "l": 4
      };

      // (Camilo) — Nombres de campos alineados con el POST /api/products de
      // la rama back-end (sku, id_unidad, stock mínimo por bodega/almacén).
      // El formulario tiene un solo stock mínimo: se envía como el de bodega
      // y el de almacén queda en 0 (valor por defecto del backend).
      const payload = {
        id_categoria: categoryMap[datos.categoria] || 1,
        id_unidad: unitMap[datos.unidadMedida.trim().toLowerCase()] || 1,
        sku: datos.codigo,
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        precio_compra: datos.precioCompra,
        precio_venta: datos.precioVenta,
        stock_minimo_bodega: datos.stockMinimo
      };

      const res = await fetch(`${API_URL}/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(leerToken() ? { Authorization: `Bearer ${leerToken()}` } : {}),
        },
        body: JSON.stringify(payload)
      });

      // SCRUM-155 (Camilo) — Sin alert(): el error vuelve al formulario.
      // 409 = SKU repetido (eso solo lo sabe la base de datos). El mensaje
      // de la regla de precios se reconoce por su texto (REGLA_PRECIO en
      // backend/src/routes/productos.routes.js).
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        console.error("El backend rechazó el producto:", errorData);
        const mensaje: string =
          typeof errorData?.message === "string"
            ? errorData.message
            : `El servidor respondió con el código ${res.status}.`;
        if (res.status === 409) return { ok: false, mensaje, campo: "codigo" };
        if (/precio de venta/i.test(mensaje)) return { ok: false, mensaje, campo: "precioVenta" };
        return { ok: false, mensaje };
      }

      const { producto } = await res.json();

      setProductos((actuales) => [
        ...actuales,
        {
          ...datos,
          id: producto.id_producto,
          codigo: producto.sku,
          // stock_total es NUMERIC en PostgreSQL y llega como texto ("0.000")
          stockActual: Number(producto.stock_total),
          stockBodega: Number(producto.stock_bodega ?? producto.stock_total),
          stockAlmacen: Number(producto.stock_almacen ?? 0),
          estado: producto.estado ? "Activo" : "Inactivo",
        },
      ]);
      return { ok: true };
    } catch (error) {
      console.error("Error conectando al backend", error);
      return {
        ok: false,
        mensaje: "No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
      };
    }
  }

  // SCRUM-50 (Camilo) — Después de confirmar una venta en el POS, resta lo
  // vendido del stock que se ve en pantalla (RN-02), para que el POS y el
  // catálogo no sigan mostrando el stock de antes. Es solo la copia del
  // navegador: el descuento de verdad lo hace el backend al registrar la
  // venta, y la próxima vez que se cargue la lista llegará ya descontado.
  // SCRUM-124 (Camilo) — Ahora también reparte el descuento entre las dos
  // ubicaciones con la deducción en cascada (RN-02, ver backend/db/README.md):
  // primero sale de Almacén y lo que falte, de Bodega.
  function descontarStock(vendidos: { id: number; cantidad: number }[]) {
    setProductos((actuales) =>
      actuales.map((producto) => {
        const vendido = vendidos.find((v) => v.id === producto.id);
        if (!vendido) return producto;
        const desdeAlmacen = Math.min(vendido.cantidad, producto.stockAlmacen);
        const desdeBodega = Math.min(vendido.cantidad - desdeAlmacen, producto.stockBodega);
        return {
          ...producto,
          stockAlmacen: producto.stockAlmacen - desdeAlmacen,
          stockBodega: producto.stockBodega - desdeBodega,
          stockActual: Math.max(0, producto.stockActual - vendido.cantidad),
        };
      }),
    );
  }

  // SCRUM-Anulacion — Al anular una venta autorizada, se restituye el stock
  // al Almacén (o en general al stock actual) para mantener la consistencia en el catálogo.
  function reponerStock(devueltos: { id: number; cantidad: number }[]) {
    setProductos((actuales) =>
      actuales.map((producto) => {
        const itemDevuelto = devueltos.find((d) => d.id === producto.id);
        if (!itemDevuelto) return producto;
        return {
          ...producto,
          stockAlmacen: producto.stockAlmacen + itemDevuelto.cantidad,
          stockActual: producto.stockActual + itemDevuelto.cantidad,
        };
      }),
    );
  }

  // SCRUM-124 (Camilo) — Después de registrar un traslado, deja en pantalla
  // los saldos que respondió el backend (o el mock).
  // SCRUM-38 (Camilo) — Ahora también recalcula el total (stockActual),
  // porque un ajuste sí lo cambia. En un traslado da el mismo total de antes.
  function actualizarUbicaciones(id: number, saldoBodega: number, saldoAlmacen: number) {
    setProductos((actuales) =>
      actuales.map((producto) =>
        producto.id === id
          ? {
              ...producto,
              stockBodega: saldoBodega,
              stockAlmacen: saldoAlmacen,
              stockActual: Math.round((saldoBodega + saldoAlmacen) * 1000) / 1000,
            }
          : producto,
      ),
    );
  }

  // (Camilo, 2026-11-10) — Al cerrar sesión se vacía la lista (antes volvía a
  // los productos de prueba); el siguiente login la pide al backend.
  function limpiarProductos() {
    setProductos([]);
    setOrigen("cargando");
  }

  return (
    <ProductosContext.Provider
      value={{
        productos,
        origen,
        ultimaSincronizacion,
        agregarProducto,
        descontarStock,
        reponerStock,
        actualizarUbicaciones,
        limpiarProductos,
        refrescarProductos,
      }}
    >
      {children}
    </ProductosContext.Provider>
  );
}

export function useProductos() {
  const contexto = useContext(ProductosContext);
  if (!contexto) {
    throw new Error("useProductos debe usarse dentro de <ProductosProvider>");
  }
  return contexto;
}
