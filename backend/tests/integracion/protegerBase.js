// tests/integracion/protegerBase.js
// (Camilo, 2026-11-29) — Estas pruebas crean ventas, pedidos y movimientos que
// después no se pueden borrar. backend/.env apunta a Neon, así que se niegan a
// correr si la base no es local: localhost, 127.0.0.1, ::1 o el nombre de un
// servicio de Docker (sin puntos). No abre ninguna conexión: solo calcula el
// host igual que pg, con la misma configuración que usa la API.
const { Client } = require('pg');
const pool = require('../../src/config/db');

function esHostLocal(host) {
    return ['localhost', '127.0.0.1', '::1'].includes(host) || /^[a-z0-9_-]+$/i.test(host);
}

const { host } = new Client(pool.options);
if (!esHostLocal(String(host))) {
    throw new Error('Pruebas detenidas: la base configurada no es local. '
        + 'Use una base de pruebas (ver scripts/verificar_base.sh), nunca la de producción.');
}

module.exports = { esHostLocal };
