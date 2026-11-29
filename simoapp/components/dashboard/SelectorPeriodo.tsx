"use client";

// Dashboard Operacional — Selector de período con soporte para rangos personalizados
// y comparativa intermensual / período anterior.

import { useState } from "react";
import { PERIODOS_DASHBOARD } from "@/lib/dashboard/metricas";
import type { PeriodoDashboard } from "@/lib/dashboard/tipos";

interface SelectorPeriodoProps {
  periodo: PeriodoDashboard;
  onCambiar: (periodo: PeriodoDashboard) => void;
  fechaDesde?: string;
  fechaHasta?: string;
  onCambiarRangoPersonalizado?: (desde: string, hasta: string) => void;
  compararPeriodoAnterior?: boolean;
  onToggleComparar?: (comparar: boolean) => void;
}

export default function SelectorPeriodo({
  periodo,
  onCambiar,
  fechaDesde = "",
  fechaHasta = "",
  onCambiarRangoPersonalizado,
  compararPeriodoAnterior = false,
  onToggleComparar,
}: SelectorPeriodoProps) {
  const [desdeLocal, setDesdeLocal] = useState(fechaDesde);
  const [hastaLocal, setHastaLocal] = useState(fechaHasta);
  const [mostrarModalPersonalizado, setMostrarModalPersonalizado] = useState(false);

  const aplicarRango = (e: React.FormEvent) => {
    e.preventDefault();
    if (desdeLocal && hastaLocal && onCambiarRangoPersonalizado) {
      onCambiarRangoPersonalizado(desdeLocal, hastaLocal);
      onCambiar("personalizado");
      setMostrarModalPersonalizado(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {/* Botones de selección de período */}
      <div
        role="group"
        aria-label="Período del tablero"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
      >
        {PERIODOS_DASHBOARD.map((opcion) => {
          const activo = opcion.id === periodo;
          return (
            <button
              key={opcion.id}
              type="button"
              onClick={() => {
                if (opcion.id === "personalizado") {
                  setMostrarModalPersonalizado(true);
                } else {
                  onCambiar(opcion.id);
                }
              }}
              aria-pressed={activo}
              title={opcion.descripcion}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                activo
                  ? "bg-white text-emerald-700 shadow-xs dark:bg-zinc-700 dark:text-emerald-400"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {opcion.id === "personalizado" && activo && fechaDesde && fechaHasta
                ? "Personalizado ✓"
                : opcion.etiqueta}
            </button>
          );
        })}
      </div>

      {/* Switch / Botón para comparar con período anterior (intermensual) */}
      {onToggleComparar && (
        <button
          type="button"
          onClick={() => onToggleComparar(!compararPeriodoAnterior)}
          aria-pressed={compararPeriodoAnterior}
          title="Comparar métricas de rotación con el mes o período inmediatamente anterior"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
            compararPeriodoAnterior
              ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          }`}
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform ${compararPeriodoAnterior ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400"}`}
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.75a.75.75 0 0 0-.75.75v4.483a.75.75 0 0 0 1.5 0v-2.188l.423.424a7 7 0 0 0 11.713-3.14.75.75 0 0 0-1.324-.484ZM4.688 8.576a5.5 5.5 0 0 1 9.201-2.466l.312.311h-2.433a.75.75 0 0 0 0 1.5h4.482a.75.75 0 0 0 .75-.75V2.688a.75.75 0 0 0-1.5 0v2.188l-.423-.424a7 7 0 0 0-11.713 3.14.75.75 0 0 0 1.324.484Z"
              clipRule="evenodd"
            />
          </svg>
          Comparar anterior
        </button>
      )}

      {/* Popover / Formulario para Rango Personalizado */}
      {mostrarModalPersonalizado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Seleccionar Rango de Fechas
              </h3>
              <button
                type="button"
                onClick={() => setMostrarModalPersonalizado(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={aplicarRango} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Fecha inicial (Desde):
                </label>
                <input
                  type="date"
                  required
                  value={desdeLocal}
                  onChange={(e) => setDesdeLocal(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Fecha final (Hasta):
                </label>
                <input
                  type="date"
                  required
                  value={hastaLocal}
                  onChange={(e) => setHastaLocal(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMostrarModalPersonalizado(false)}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-1"
                >
                  Aplicar filtro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}