// (Camilo, 2026-11-29) — Dirección de la API que usa el navegador.
//
// El JWT vive en una cookie HttpOnly (SCRUM-161). Si la web y la API están en
// dominios distintos (Vercel y Railway), el navegador puede bloquearla por ser
// de terceros y todo responde 401. Por eso, si la API es remota (https), el
// navegador llama a "/api" en el mismo dominio de la web y next.config.ts lo
// reenvía: así la cookie es del propio sitio y sigue siendo HttpOnly.
//
// En local y en Docker (http) se llama directo a la API: desde el contenedor
// de la web, "localhost" no es la API y el reenvío no llegaría.

/** Dirección real de la API, sin "/" al final. */
export const API_DESTINO = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api"
).replace(/\/+$/, "");

export const USAR_REENVIO = API_DESTINO.startsWith("https://");

export const API_URL = USAR_REENVIO ? "/api" : API_DESTINO;
