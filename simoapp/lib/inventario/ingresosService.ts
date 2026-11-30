// SCRUM-94 (Camilo, 2026-11-29) — Puerta única hacia el backend para registrar
// un ingreso de mercancía a Bodega (HU-05): POST /api/inventory/entries.
// El backend suma el stock y escribe el Kardex en una sola operación.

import { isAxiosError } from "axios";
import apiClient from "@/lib/apiClient";
import type { DatosIngreso, IngresoRegistrado } from "./tipos";

export async function registrarIngreso(datos: DatosIngreso): Promise<IngresoRegistrado> {
  const { data } = await apiClient.post("/inventory/entries", {
    id_producto: datos.idProducto,
    cantidad: datos.cantidad,
    costo_unitario: datos.costoUnitario ?? undefined,
    documento_referencia: datos.documento.trim() || undefined,
    observacion: datos.observacion.trim() || undefined,
  });
  const m = data.movimiento;
  // NUMERIC de PostgreSQL llega como texto ("12.000").
  return {
    idMovimiento: Number(m.id_movimiento),
    cantidad: Number(m.cantidad),
    saldoBodega: Number(m.saldo_bodega),
    saldoAlmacen: Number(m.saldo_almacen),
  };
}

// Sin una respuesta clara no se sabe si el ingreso alcanzó a guardarse. Como
// no se puede borrar, repetirlo a ciegas duplicaría el stock.
const REVISAR_KARDEX =
  "No sabemos si el ingreso quedó guardado. Revisa el Kardex del producto antes de repetirlo.";

export function mensajeErrorIngreso(error: unknown): string {
  if (!isAxiosError(error) || !error.response) return REVISAR_KARDEX;
  const { status, data } = error.response;
  if (status >= 500) return REVISAR_KARDEX;
  return typeof data?.message === "string"
    ? data.message
    : "El ingreso no se registró. Revisa los datos e inténtalo de nuevo.";
}
