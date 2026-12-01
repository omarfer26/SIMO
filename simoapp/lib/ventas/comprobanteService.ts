// SCRUM-73 (Camilo, 2026-11-29) — Sube el comprobante (imagen o PDF) de una
// venta que YA quedó registrada: POST /api/sales/:id/comprobante, con el
// archivo tal cual como cuerpo de la petición.
//
// Nunca lanza un error: si la subida falla, la venta sigue siendo válida y no
// se debe repetir. Devuelve false para que la pantalla avise.
// El nombre del archivo no se manda (puede traer datos del cliente y quedaría
// en la dirección): el backend le pone "comprobante-venta-<id>".

import apiClient from "@/lib/apiClient";

export async function subirComprobante(idVenta: number, archivo: File): Promise<boolean> {
  try {
    await apiClient.post(`/sales/${idVenta}/comprobante`, archivo, {
      headers: { "Content-Type": archivo.type },
      timeout: 30_000,
    });
    return true;
  } catch (error) {
    console.error("No se pudo subir el comprobante de la venta:", error);
    return false;
  }
}
