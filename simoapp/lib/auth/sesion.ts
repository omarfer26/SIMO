// SCRUM-loginMejora (Camilo) — Único lugar donde se guarda, se lee y se borra la
// sesión. Antes cada archivo lo hacía a su manera (el login escribía
// cookies, pero el Navbar y apiClient usaban localStorage), y por eso
// "Cerrar sesión" no cerraba nada. middleware.ts protege las rutas con dos
// cookies:
//   - sesion: cuándo vence la sesión (en milisegundos). No es una credencial.
//   - role:   el código del rol (ADMIN, GERENTE, INVENTARIO, VENDEDOR).
//
// (Camilo, 2026-11-29) — El JWT ya no pasa por acá: desde SCRUM-161 el backend
// lo guarda en su propia cookie HttpOnly y no lo devuelve en el JSON. El
// navegador la envía solo (ver lib/apiUrl.ts). Antes se guardaba
// "token=undefined" y la API respondía 403 a todo. La cookie `token` de este
// archivo solo se usa con el mock.
//
// SCRUM-21 (Camilo) — Se agregó una tercera cookie, `userId` (el id del
// usuario que inició sesión). La usa /usuarios para que el Administrador no
// pueda desactivarse ni quitarse el rol a sí mismo. No da ningún permiso:
// quien decide qué puede hacer cada uno es el token, en el backend.

import { API_URL } from "@/lib/apiUrl";
import { borrarCanastaGuardada } from "@/lib/ventas/canastaGuardada";
import { esRolValido } from "./permisos";
import type { CodigoRol, SesionIniciada } from "./tipos";

// El backend firma el JWT con 30 minutos de vida (RNF-05); la cookie dura lo mismo.
const DURACION_SEGUNDOS = 30 * 60;

// SCRUM-147 (Camilo, 2026-11-29) — El rol, el id y el correo duran más que la
// sesión: al vencer, la pantalla debe seguir igual y la ventana para volver a
// entrar debe saber quién era. No dan ningún permiso: sin la cookie `sesion`
// el middleware lleva a /login, y los datos los protege el backend.
const DURACION_USUARIO_SEGUNDOS = 8 * 60 * 60;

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
  if (sesion.token) {
    escribirCookie("token", sesion.token, DURACION_SEGUNDOS);
  } else {
    escribirCookie("token", "", 0); // borra el "undefined" de la versión anterior
  }
  escribirCookie("sesion", String(Date.now() + DURACION_SEGUNDOS * 1000), DURACION_SEGUNDOS);
  escribirCookie("role", sesion.usuario.rol, DURACION_USUARIO_SEGUNDOS);
  escribirCookie("userId", String(sesion.usuario.id), DURACION_USUARIO_SEGUNDOS);
  if (sesion.usuario.correo) {
    escribirCookie("userEmail", sesion.usuario.correo, DURACION_USUARIO_SEGUNDOS);
  }
}

// (Camilo, 2026-11-29) — JavaScript no puede borrar la cookie HttpOnly: hay
// que pedírselo al backend, que además invalida el JWT. `keepalive` deja que
// la petición termine aunque la página cambie a /login enseguida.
function cerrarSesionEnServidor() {
  if (process.env.NEXT_PUBLIC_AUTH_MOCK === "true") return;
  fetch(`${API_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
    keepalive: true,
  }).catch(() => {
    // Sin conexión: la sesión del servidor vence sola a los 30 minutos.
  });
}

export function cerrarSesion() {
  cerrarSesionEnServidor();
  escribirCookie("token", "", 0);
  escribirCookie("sesion", "", 0);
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

// (Camilo, 2026-11-29) — ¿Hay una sesión abierta? No dice si el JWT sigue
// siendo válido: eso solo lo sabe el backend.
export function haySesion(): boolean {
  return leerCookie("sesion") !== null;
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
 * Momento en que vence la sesión (en milisegundos), o null si no hay sesión.
 * (Camilo, 2026-11-29) — Sale de la cookie `sesion`: el JWT ya no se puede leer.
 */
export function obtenerExpiracionToken(): number | null {
  const expiracion = Number(leerCookie("sesion"));
  return Number.isFinite(expiracion) && expiracion > 0 ? expiracion : null;
}
