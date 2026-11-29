"use client";

// SCRUM-107 (Camilo) — Sidebar lateral del Shell, con navegación entre
// módulos. Dos comportamientos distintos según el tamaño de pantalla:
//  - Escritorio (lg hacia arriba): siempre visible, se puede "colapsar" a
//    solo íconos con el botón de la flecha (más espacio para el contenido).
//  - Celular y tablet: oculto por defecto, aparece como un cajón (drawer)
//    encima del contenido cuando se abre desde el botón de hamburguesa del
//    Navbar, con un fondo oscuro detrás para cerrarlo tocando afuera.
// SCRUM-160 (Camilo) — El corte pasó de md (768 px) a lg (1024 px). Con el
// menú fijo, una tablet en vertical (768 px) quedaba con ~500 px de contenido
// y los títulos y el aviso de stock se partían palabra por palabra.
// El módulo activo se resalta comparando la ruta actual (usePathname) contra
// el href de cada ítem.
//
// El menú se arma con la matriz de lib/auth/permisos.ts: cada rol ve solo los
// módulos a los que puede entrar, así no se le ofrece una puerta que
// middleware.ts le va a cerrar. El rol sale de la cookie con useRolSesion()
// (null hasta hidratar, para no romper la hidratación).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { puedeVerRuta } from "@/lib/auth/permisos";
import { useRolSesion } from "@/lib/auth/useRolSesion";
import { modulos } from "./modulos";

interface SidebarProps {
  abiertoEnMobile: boolean;
  colapsado: boolean;
  onCerrarEnMobile: () => void;
  onAlternarColapsado: () => void;
}

export default function Sidebar({
  abiertoEnMobile,
  colapsado,
  onCerrarEnMobile,
  onAlternarColapsado,
}: SidebarProps) {
  const pathname = usePathname();
  const rol = useRolSesion();

  const visibles = rol
    ? modulos.filter((modulo) => puedeVerRuta(rol, modulo.href))
    : [];

  return (
    <>
      {abiertoEnMobile && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCerrarEnMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-zinc-200 bg-white pt-14 transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-950 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:translate-x-0 lg:pt-0 ${
          abiertoEnMobile ? "translate-x-0" : "-translate-x-full"
        } ${colapsado ? "lg:w-16" : "lg:w-60"}`}
      >
        <button
          type="button"
          onClick={onAlternarColapsado}
          aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
          className="hidden shrink-0 items-center justify-center border-b border-zinc-200 py-2 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 lg:flex"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-4 w-4 transition-transform ${colapsado ? "rotate-180" : ""}`}
          >
            <path d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
          {visibles.map((modulo) => {
            const activo =
              modulo.href === "/"
                ? pathname === "/"
                : pathname === modulo.href || pathname.startsWith(`${modulo.href}/`);

            return (
              <Link
                key={modulo.href}
                href={modulo.href}
                onClick={onCerrarEnMobile}
                title={colapsado ? modulo.nombre : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  colapsado ? "lg:justify-center" : ""
                } ${
                  activo
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {modulo.icono}
                <span className={colapsado ? "lg:hidden" : ""}>
                  {modulo.nombre}
                </span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
