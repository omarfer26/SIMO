// SCRUM-50 (Camilo) — Tipos del módulo de Ventas (POS): la línea de la
// canasta, los métodos de pago y lo que se le manda al backend al confirmar
// una venta.

import type { Producto } from "@/components/catalogo/tipos";
import type { SoportePago, SoportePagoGuardado } from "./soportePago";

// Una línea de la canasta del POS: qué producto y cuántas unidades. Antes
// estaba definido dentro de app/(protected)/ventas/page.tsx; se movió acá
// porque ahora también lo usa el modal de confirmación.
export interface ItemCanasta {
  producto: Producto;
  cantidad: number;
}

// Códigos de la tabla `metodos_pago` (backend/db/migrations/005_ventas.sql,
// rama back-end). El método es solo informativo (RF-15): no hay
// integración bancaria ni conciliación automática con Nequi/Daviplata.
export type CodigoMetodoPago =
  | "EFECTIVO"
  | "NEQUI"
  | "DAVIPLATA"
  | "TRANSFERENCIA"
  | "TARJETA"
  | "OTRO";

export interface MetodoPago {
  codigo: CodigoMetodoPago;
  nombre: string;
  descripcion: string;
}

// Mismo orden y nombres que inserta la migración 005. No existe un endpoint
// que los liste; si algún día se agrega (GET /api/payment-methods), esta
// lista se puede reemplazar por la respuesta del backend.
export const METODOS_PAGO: MetodoPago[] = [
  { codigo: "EFECTIVO", nombre: "Efectivo", descripcion: "Billetes y monedas" },
  { codigo: "NEQUI", nombre: "Nequi", descripcion: "Transferencia a Nequi" },
  { codigo: "DAVIPLATA", nombre: "Daviplata", descripcion: "Transferencia a Daviplata" },
  { codigo: "TRANSFERENCIA", nombre: "Transferencia bancaria", descripcion: "Desde cualquier banco" },
  { codigo: "TARJETA", nombre: "Tarjeta débito/crédito", descripcion: "Datáfono" },
  { codigo: "OTRO", nombre: "Otro", descripcion: "Cualquier otro medio" },
];

// Lo que el POS le manda al servicio de ventas al confirmar.
export interface DatosVenta {
  metodoPago: CodigoMetodoPago;
  /** SCRUM-123 (Camilo) — id_cliente; null = Consumidor final. */
  idCliente: number | null;
  /** Cajero / Vendedor en turno que opera la caja registradora */
  idVendedor?: number | null;
  items: ItemCanasta[];
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  /** SCRUM-73 (Camilo) — Código y comprobante del pago (Nequi, Daviplata o
   *  Transferencia). null o ausente con los demás métodos. */
  soportePago?: SoportePago | null;
}

// Lo que responde el servicio cuando la venta quedó registrada.
export interface VentaRegistrada {
  idVenta: number;
  fecha: string;
  total: number;
  /** SCRUM-73 — true si la venta quedó bien pero no se pudo subir su comprobante. */
  falloComprobante?: boolean;
}

// SCRUM-Anulacion: Estado de una venta
export type EstadoVenta = "COMPLETADA" | "ANULADA";

// Línea de detalle de venta en el historial
export interface DetalleVentaItem {
  idProducto: number;
  nombreProducto: string;
  codigoProducto: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

// Representación completa de una venta en el historial
export interface VentaHistorial {
  idVenta: number;
  fecha: string;
  total: number;
  subtotal: number;
  descuento: number;
  impuestos: number;
  metodoPago: CodigoMetodoPago;
  estado: EstadoVenta;
  cliente: {
    id?: number | null;
    nombre: string;
    documento?: string;
  } | null;
  vendedor: {
    id?: number | null;
    nombre: string;
  } | null;
  items: DetalleVentaItem[];
  /** SCRUM-73 (Camilo) — Soporte del pago digital (solo los datos del archivo). */
  soportePago?: SoportePagoGuardado | null;
  // Datos de auditoría si fue anulada
  anulacion?: {
    fecha: string;
    autorizadoPor: string;
    idAutorizador: number;
    rolAutorizador: string;
    motivo: string;
  };
}

// Parámetros para autorizar y anular una venta
export interface DatosAnulacionVenta {
  idVenta: number;
  motivo: string;
  // Credenciales gerenciales
  credenciales: {
    correo: string;
    password: string;
  };
}

// Resultado de una anulación
export interface ResultadoAnulacion {
  idVenta: number;
  fechaAnulacion: string;
  autorizadoPor: {
    id: number;
    nombre: string;
    rol: string;
  };
  mensaje: string;
}
