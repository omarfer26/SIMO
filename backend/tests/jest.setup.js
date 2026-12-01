// (Camilo, 2026-11-29) — No se carga .env: apunta a la base real y estas
// pruebas no necesitan ninguna base (la conexión se simula).

process.env.NODE_ENV = 'test';
process.env.REPORTES_PRECALENTAR = 'false';
process.env.RATE_LIMIT_MAX = process.env.RATE_LIMIT_MAX || '1000';
process.env.LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX || '100';
