// SCRUM-loginMejora (Camilo) — Único lugar donde se guarda, se lee y se borra la
// sesión. Antes cada archivo lo hacía a su manera (el login escribía
// cookies, pero el Navbar y apiClient usaban localStorage), y por eso
// "Cerrar sesión" no cerraba nada. La sesión vive en dos cookies, que es lo
// que lee middleware.ts para proteger las rutas:
//   - token: el JWT que devuelve el backend.
//   - role:  el código del rol (ADMIN, GERENTE, INVENTARIO, VENDEDOR).
//
// SCRUM-21 (Camilo) — Se agregó una tercera cookie, `userId` (el id del
// usuario que inició sesión). La usa /usuarios para que el Administrador no
// pueda desactivarse ni quitarse el rol a sí mismo. No da ningún permiso:
// quien decide qué puede hacer cada uno es el token, en el backend.

import { borrarCanastaGuardada } from "@/lib/ventas/canastaGuardada";
import { esRolValido } from "./permisos";
import type { CodigoRol, SesionIniciada } from "./tipos";

// El backend firma el JWT con 30 minutos de vida (RNF-05); la cookie dura lo mismo.
const DURACION_SEGUNDOS = 30 * 60;

function escribirCookie(nombre: string, valor: string, maxAge: number) {
  document.cookie = `${nombre}=${encodeURIComponent(valor)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function leerCookie(nombre: string): string | null {
  if (typeof document === "undefined") return null;
  const par = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${nombre}=`));
  return par ? decodeURIComponent(par.slice(nombre.length + 1)) : null;
}

export function guardarSesion(sesion: SesionIniciada) {
  escribirCookie("token", sesion.token, DURACION_SEGUNDOS);
  escribirCookie("role", sesion.usuario.rol, DURACION_SEGUNDOS);
  escribirCookie("userId", String(sesion.usuario.id), DURACION_SEGUNDOS);
  if (sesion.usuario.correo) {
    escribirCookie("userEmail", sesion.usuario.correo, DURACION_SEGUNDOS);
  }
}

export function cerrarSesion() {
  escribirCookie("token", "", 0);
  escribirCookie("role", "", 0);
  escribirCookie("userId", "", 0);
  escribirCookie("userEmail", "", 0);
  // Restos de la versión anterior del login, que guardaba en localStorage.
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  // SCRUM-121 (Camilo) — La canasta del POS que haya quedado guardada es de
  // quien está saliendo: se borra para que el siguiente no la vea.
  borrarCanastaGuardada();
}

export function leerCorreoUsuario(): string | null {
  return leerCookie("userEmail");
}

export function leerToken(): string | null {
  return leerCookie("token");
}

// SCRUM-21 (Camilo) — Id del usuario con sesión abierta, o null si no se
// sabe (por ejemplo, una sesión que se abrió antes de este cambio).
export function leerIdUsuario(): number | null {
  const id = Number(leerCookie("userId"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

// (Camilo, 2026-11-10) — Nombre del usuario con sesión abierta, o null si
// no se sabe (sesión abierta antes de este cambio).
export function leerNombreUsuario(): string | null {
  return leerCookie("userName") || null;
}

// SCRUM-57 (Camilo) — Rol de la sesión abierta, o null si no hay. Solo sirve
// para esconder botones que el backend le negaría a ese rol (un 403 cierra
// la sesión, ver apiClient.ts); quien da el permiso sigue siendo el token.
export function leerRol(): CodigoRol | null {
  const rol = leerCookie("role");
  return esRolValido(rol) ? rol : null;
}

/**
 * Lee el timestamp de expiración del JWT (en milisegundos).
 * Retorna null si no hay token o no tiene claim exp.
 */
export function obtenerExpiracionToken(): number | null {
  const token = leerToken();
  if (!token) return null;
  try {
    const partes = token.split(".");
    if (partes.length < 2) return null;
    const base64Url = partes[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const parsed = JSON.parse(jsonPayload);
    if (typeof parsed.exp === "number") {
      return parsed.exp * 1000;
    }
  } catch {
    // Si no se puede decodificar, retorna null
  }
  return null;
}
