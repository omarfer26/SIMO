"use client";

// SCRUM-94 (Camilo, 2026-11-29) — Contenido del modal "Ingresar a Bodega" del
// catálogo (HU-05). La mercancía que llega entra SIEMPRE a Bodega; para
// llevarla al mostrador se usa "Trasladar a Almacén". De arriba a abajo:
//  1. El producto y cómo queda Bodega (se actualiza mientras se escribe).
//  2. Cantidad.
//  3. Costo por unidad (opcional; vacío = precio de compra del producto).
//  4. Factura o documento y observación (opcionales).
// Igual que FormularioAjuste, avisa por `onRegistrado` y `onCancelar`.

import { useId, useState, type SubmitEvent } from "react";
import Button from "@/components/ui/Button";
import Campo, { clasesControl, propsAccesibilidad } from "@/components/ui/Campo";
import InputNumber from "@/components/ui/InputNumber";
import InputText from "@/components/ui/InputText";
import { Spinner } from "@/components/ui/Spinner";
import type { Producto } from "@/components/catalogo/tipos";
import type { Errores } from "@/lib/auth/validaciones";
import { mensajeErrorIngreso, registrarIngreso } from "@/lib/inventario/ingresosService";
import type { IngresoRegistrado } from "@/lib/inventario/tipos";
import {
  DOCUMENTO_MAXIMO,
  OBSERVACION_MAXIMA,
  permiteDecimales,
  validarIngreso,
  type CampoIngreso,
} from "@/lib/inventario/validaciones";

const formatoCantidad = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 3 });
const formatoMoneda = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 2,
});

interface FormularioIngresoProps {
  producto: Producto;
  onRegistrado: (ingreso: IngresoRegistrado) => void;
  onCancelar: () => void;
}

export default function FormularioIngreso({ producto, onRegistrado, onCancelar }: FormularioIngresoProps) {
  const idObservacion = useId();
  const [cantidadTexto, setCantidadTexto] = useState("");
  const [costoTexto, setCostoTexto] = useState("");
  const [documento, setDocumento] = useState("");
  const [observacion, setObservacion] = useState("");
  const [errores, setErrores] = useState<Errores<CampoIngreso>>({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);

  const campos = { cantidadTexto, costoTexto };
  const decimales = permiteDecimales(producto.unidadMedida);
  const cantidad = Number(cantidadTexto);
  const cantidadValida = !validarIngreso(campos, producto.unidadMedida).cantidad;
  const bodegaDespues = Math.round((producto.stockBodega + cantidad) * 1000) / 1000;

  const limpiarError = (campo: CampoIngreso) => {
    setErrores((previo) => ({ ...previo, [campo]: undefined }));
    setErrorGeneral("");
  };

  const handleSubmit = async (evento: SubmitEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (enviando) return;

    const encontrados = validarIngreso(campos, producto.unidadMedida);
    setErrores(encontrados);
    if (Object.keys(encontrados).length > 0) return;

    setEnviando(true);
    setErrorGeneral("");
    try {
      const ingreso = await registrarIngreso({
        idProducto: producto.id,
        cantidad,
        costoUnitario: costoTexto.trim() === "" ? null : Number(costoTexto),
        documento,
        observacion,
      });
      onRegistrado(ingreso);
    } catch (error) {
      setErrorGeneral(mensajeErrorIngreso(error));
      setEnviando(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
      {errorGeneral && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {errorGeneral}
        </p>
      )}

      {/* 1. Producto y cómo queda Bodega */}
      <section>
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{producto.nombre}</p>
        <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          {producto.codigo} · {producto.unidadMedida}
        </p>
        <p
          aria-live="polite"
          className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300"
        >
          En Bodega:{" "}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {formatoCantidad.format(producto.stockBodega)}
          </strong>
          {cantidadValida && (
            <strong className="text-emerald-600 dark:text-emerald-400">
              {" "}→ {formatoCantidad.format(bodegaDespues)}
            </strong>
          )}
        </p>
      </section>

      <fieldset disabled={enviando} className="space-y-4">
        {/* 2 y 3. Cantidad y costo */}
        <div className="grid gap-4 sm:grid-cols-2">
          <InputNumber
            label="Cantidad que ingresa"
            name="cantidad"
            required
            min={decimales ? 0.001 : 1}
            step={decimales ? 0.001 : 1}
            placeholder="0"
            value={cantidadTexto}
            onChange={(e) => {
              setCantidadTexto(e.target.value);
              limpiarError("cantidad");
            }}
            error={errores.cantidad}
            hint={`Unidad: ${producto.unidadMedida.toLowerCase()}.`}
          />
          <InputNumber
            label="Costo por unidad (opcional)"
            name="costo"
            min={0}
            step={0.01}
            placeholder={String(producto.precioCompra)}
            value={costoTexto}
            onChange={(e) => {
              setCostoTexto(e.target.value);
              limpiarError("costo");
            }}
            error={errores.costo}
            hint={`Vacío: se usa el precio de compra (${formatoMoneda.format(producto.precioCompra)}).`}
          />
        </div>

        {/* 4. Documento y observación */}
        <InputText
          label="Factura o documento (opcional)"
          name="documento"
          autoComplete="off"
          maxLength={DOCUMENTO_MAXIMO}
          placeholder="Ej: FAC-1045"
          value={documento}
          onChange={(e) => setDocumento(e.target.value)}
        />
        <Campo
          idCampo={idObservacion}
          label="Observación (opcional)"
          hint={`${observacion.length}/${OBSERVACION_MAXIMA}`}
        >
          <textarea
            id={idObservacion}
            name="observacion"
            rows={2}
            maxLength={OBSERVACION_MAXIMA}
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
            {...propsAccesibilidad(idObservacion, undefined, "hint")}
            className={`${clasesControl(false)} resize-y px-3`}
          />
        </Campo>
      </fieldset>

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        El ingreso queda en el Kardex con tu usuario y la fecha, y no se puede borrar. El costo de este
        ingreso no cambia el precio de compra del producto.
      </p>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancelar} disabled={enviando}>
          Cancelar
        </Button>
        <Button type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <Spinner size="sm" color="white" />
              Registrando ingreso...
            </>
          ) : (
            "Registrar ingreso"
          )}
        </Button>
      </div>
    </form>
  );
}
