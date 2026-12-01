// SCRUM-124 (Camilo) — Validaciones del formulario de traslado Bodega →
// Almacén. Se revisan en el navegador para avisar de inmediato; el backend
// las debe repetir, porque el stock pudo cambiar mientras tanto (RNF-04).

import type { Errores } from "@/lib/auth/validaciones";
import type { TipoAjuste, Ubicacion } from "./tipos";

export const JUSTIFICACION_MINIMA = 10;
export const JUSTIFICACION_MAXIMA = 500;

// Las unidades que en la tabla unidades_medida tienen permite_decimales
// (003_catalogo.sql). Las demás (Unidad, Caja, Resma...) van en enteros.
const UNIDADES_CON_DECIMALES = ["kilogramo", "gramo", "litro"];

export function permiteDecimales(unidadMedida: string): boolean {
  return UNIDADES_CON_DECIMALES.includes(unidadMedida.trim().toLowerCase());
}

// SCRUM-156 (Camilo) — La firma ya no es una casilla del mismo formulario:
// se pide en el paso de confirmación (ver FormularioTraslado). Por eso los
// datos (paso 1) y la firma (paso 2) se validan por separado.
export interface CamposTraslado {
  cantidadTexto: string;
  idResponsable: number | null;
  justificacion: string;
}

export type CampoTraslado = "cantidad" | "responsable" | "justificacion" | "firma";

/** Paso 1: cantidad, responsable y justificación. */
export function validarTraslado(
  campos: CamposTraslado,
  stockBodega: number,
  unidadMedida: string,
): Errores<CampoTraslado> {
  const errores: Errores<CampoTraslado> = {};

  const errorDeCantidad = errorCantidad(campos.cantidadTexto, unidadMedida, "trasladar", {
    valor: stockBodega,
    lugar: "Bodega",
  });
  if (errorDeCantidad) errores.cantidad = errorDeCantidad;

  if (campos.idResponsable === null) {
    errores.responsable = "Elige quién entrega la mercancía.";
  }

  const errorDeJustificacion = errorJustificacion(campos.justificacion, "traslado");
  if (errorDeJustificacion) errores.justificacion = errorDeJustificacion;

  return errores;
}

// SCRUM-156 (Camilo) — Para comparar la firma con el nombre del responsable
// sin que importen mayúsculas, tildes ni espacios de más: "  maría  GÓMEZ"
// firma igual que "María Gómez". NFD separa la tilde de la letra y el
// reemplazo borra las tildes sueltas.
function normalizarNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function firmaCoincide(firma: string, nombreResponsable: string): boolean {
  const esperado = normalizarNombre(nombreResponsable);
  return esperado !== "" && normalizarNombre(firma) === esperado;
}

/** Paso 2: el responsable firma escribiendo su nombre completo. */
export function errorFirmaTraslado(firma: string, nombreResponsable: string): string | undefined {
  if (firma.trim() === "") return "El responsable debe escribir su nombre completo para firmar.";
  if (!firmaCoincide(firma, nombreResponsable)) {
    return `La firma no coincide con el nombre del responsable (${nombreResponsable}).`;
  }
  return undefined;
}

// SCRUM-38 (Camilo) — Revisión de cantidad que antes estaba dentro de
// validarTraslado; ahora la comparten el traslado y el ajuste. `maximo` es
// lo que hay en la ubicación de donde sale la mercancía (si sale de algún lado).
// SCRUM-57 (Camilo) — Exportada: también la usan las líneas de un pedido nuevo.
export function errorCantidad(
  texto: string,
  unidadMedida: string,
  verbo: string,
  maximo?: { valor: number; lugar: string },
): string | undefined {
  const cantidad = Number(texto);
  if (texto.trim() === "") return `Escribe cuántas unidades vas a ${verbo}.`;
  if (!Number.isFinite(cantidad) || cantidad <= 0) return "La cantidad debe ser mayor que 0.";
  if (!permiteDecimales(unidadMedida) && !Number.isInteger(cantidad)) {
    return `Este producto se maneja por ${unidadMedida.toLowerCase()}: usa un número entero.`;
  }
  // Por texto y no con cantidad * 1000: 1.005 * 1000 da 1004.9999999.
  if (!/^\d+(\.\d{1,3})?$/.test(texto.trim())) return "Máximo 3 decimales.";
  if (maximo && cantidad > maximo.valor) return `Solo hay ${maximo.valor} en ${maximo.lugar}.`;
  return undefined;
}

function errorJustificacion(texto: string, operacion: string): string | undefined {
  const justificacion = texto.trim();
  if (justificacion.length < JUSTIFICACION_MINIMA) {
    return `Explica el motivo del ${operacion} (mínimo ${JUSTIFICACION_MINIMA} caracteres).`;
  }
  if (justificacion.length > JUSTIFICACION_MAXIMA) return `Máximo ${JUSTIFICACION_MAXIMA} caracteres.`;
  return undefined;
}

// ---------------------------------------------------------------------
// SCRUM-38 (Camilo) — Validaciones del formulario de ajuste manual de stock.
// La justificación es obligatoria (RF-10): la base también la exige
// (chk_movimiento_motivo_ajuste) y va al log de auditoría.
// ---------------------------------------------------------------------
export interface CamposAjuste {
  tipo: TipoAjuste | null;
  ubicacion: Ubicacion | null;
  cantidadTexto: string;
  justificacion: string;
}

export type CampoAjuste = "tipo" | "ubicacion" | "cantidad" | "justificacion";

export const NOMBRE_UBICACION: Record<Ubicacion, string> = {
  BODEGA: "Bodega",
  ALMACEN: "Almacén",
};

export function validarAjuste(
  campos: CamposAjuste,
  stock: Record<Ubicacion, number>,
  unidadMedida: string,
): Errores<CampoAjuste> {
  const errores: Errores<CampoAjuste> = {};

  if (campos.tipo === null) errores.tipo = "Elige si el ajuste suma o resta stock.";
  if (campos.ubicacion === null) errores.ubicacion = "Elige en qué ubicación se hace el ajuste.";

  // Solo un ajuste negativo tiene tope: no se puede restar más de lo que
  // hay en la ubicación (el saldo no puede quedar negativo en la base).
  const maximo =
    campos.tipo === "AJUSTE_NEGATIVO" && campos.ubicacion !== null
      ? { valor: stock[campos.ubicacion], lugar: NOMBRE_UBICACION[campos.ubicacion] }
      : undefined;
  const errorDeCantidad = errorCantidad(campos.cantidadTexto, unidadMedida, "ajustar", maximo);
  if (errorDeCantidad) errores.cantidad = errorDeCantidad;

  const errorDeJustificacion = errorJustificacion(campos.justificacion, "ajuste");
  if (errorDeJustificacion) errores.justificacion = errorDeJustificacion;

  return errores;
}

// ---------------------------------------------------------------------
// SCRUM-94 (Camilo, 2026-11-29) — Validaciones del ingreso a Bodega. Los
// límites son los de POST /api/inventory/entries, que las repite.
// ---------------------------------------------------------------------
export const DOCUMENTO_MAXIMO = 100;
export const OBSERVACION_MAXIMA = 500;
const CANTIDAD_MAXIMA = 999_999_999;
const COSTO_MAXIMO = 9_999_999_999.99;

export interface CamposIngreso {
  cantidadTexto: string;
  costoTexto: string;
}

export type CampoIngreso = "cantidad" | "costo";

export function validarIngreso(campos: CamposIngreso, unidadMedida: string): Errores<CampoIngreso> {
  const errores: Errores<CampoIngreso> = {};

  const errorDeCantidad = errorCantidad(campos.cantidadTexto, unidadMedida, "ingresar");
  if (errorDeCantidad) errores.cantidad = errorDeCantidad;
  else if (Number(campos.cantidadTexto) > CANTIDAD_MAXIMA) errores.cantidad = "La cantidad es demasiado alta.";

  const costo = campos.costoTexto.trim();
  if (costo !== "") {
    if (!Number.isFinite(Number(costo)) || Number(costo) < 0) errores.costo = "El costo no puede ser negativo.";
    else if (!/^\d+(\.\d{1,2})?$/.test(costo)) errores.costo = "Máximo 2 decimales.";
    else if (Number(costo) > COSTO_MAXIMO) errores.costo = "El costo es demasiado alto.";
  }

  return errores;
}
