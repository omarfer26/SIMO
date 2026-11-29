// tests/integracion/sesion.js
// Inicia sesión con un usuario del seed de desarrollo y devuelve el token JWT.
// Contraseña de los usuarios de prueba: Simo2026* (db/seeds/001_datos_desarrollo.sql)
require('./protegerBase'); // lo usan todas las suites: se detienen si la base no es local

// Las suites inician sesión muchas veces desde la misma IP. Solo aplica a las
// API que levantan estas pruebas; el límite de la aplicación no cambia.
process.env.LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX || '1000';

const PASSWORD_SEED = 'Simo2026*';

// SCRUM-161: el login entrega el JWT en la cookie HttpOnly, no en el JSON
function tokenDeCookie(res) {
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('token='));
    return cookie ? decodeURIComponent(cookie.split(';')[0].slice('token='.length)) : undefined;
}

async function iniciarSesion(puerto, correo, password = PASSWORD_SEED) {
    const res = await fetch(`http://localhost:${puerto}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: correo, password }),
    });
    const body = await res.json();
    if (res.status !== 200) {
        throw new Error(`No se pudo iniciar sesión como ${correo}: ${res.status} ${body.message}`);
    }
    const token = tokenDeCookie(res);
    if (!token) throw new Error(`El login de ${correo} no entregó la cookie de sesión`);
    return token;
}

module.exports = { iniciarSesion, tokenDeCookie, PASSWORD_SEED };
