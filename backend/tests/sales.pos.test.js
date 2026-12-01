const request = require('supertest');
const jwt = require('jsonwebtoken');
const JWT = require('../src/config/jwt');

// (Camilo, 2026-11-29) — La venta y la anulación las ejecutan fn_registrar_venta
// y fn_anular_venta en PostgreSQL (migración 020). Acá se simula src/config/db,
// la conexión que usa TODA la API (db/index.js la reutiliza), y se prueba lo que
// hace la API: qué le pide a la base y cómo responde. Antes se simulaba solo
// ../db y las ventas intentaban usar una base real. El stock, la cascada, la
// concurrencia y la devolución se prueban con una base de verdad en
// tests/integracion/ventas.test.js.
jest.mock('../src/config/db', () => ({
    query: jest.fn(),
    connect: jest.fn(() => Promise.reject(new Error('Conexión no simulada'))),
    on: jest.fn(),
    end: jest.fn(async () => {})
}));

const pool = require('../src/config/db');
const app = require('../index');

const VENTA = { id_venta: 101, estado: 'COMPLETADA', total: '30000.00' };
let registrar;

function simularBase() {
    pool.query.mockReset();
    registrar = jest.fn(async () => ({ rows: [{ id_venta: VENTA.id_venta }] }));
    pool.query.mockImplementation(async (sql, params) => {
        if (/jwt_blacklist/.test(sql)) return { rows: [{ cerrada: false, activo: true }] };
        if (/fn_registrar_venta/.test(sql)) return registrar(params);
        if (/fn_anular_venta/.test(sql)) return { rows: [{ id_venta: params[0], anulada_en: '2026-11-29T15:00:00.000Z' }] };
        if (/FROM detalles_ventas/.test(sql)) return { rows: [] };
        if (/FROM ventas v/.test(sql)) return { rows: [{ ...VENTA }] };
        if (/FROM usuarios u/.test(sql)) return { rows: [{ id_usuario: 1, nombre_completo: 'Administrador SIMO', rol: 'ADMIN' }] };
        if (/metodos_pago/.test(sql)) return { rows: [{ id_metodo_pago: 1, codigo: 'EFECTIVO' }] };
        throw new Error(`Consulta no simulada: ${sql}`);
    });
}

const llamadasA = (funcion) => pool.query.mock.calls.filter(([sql]) => sql.includes(funcion));

// Igual que responde PostgreSQL cuando no alcanza el stock (RN-01)
const sinStock = () => Object.assign(new Error('Stock insuficiente'), { code: 'SM019' });

function calcularTotalesCarrito(items, tasaImpuesto = 0.19) {
    return items.reduce(
        (acc, item) => {
            const subtotal = item.precio * item.cantidad;
            const impuesto = Number((subtotal * tasaImpuesto).toFixed(2));
            const total = Number((subtotal + impuesto).toFixed(2));
            return {
                subtotal: Number((acc.subtotal + subtotal).toFixed(2)),
                impuestos: Number((acc.impuestos + impuesto).toFixed(2)),
                total: Number((acc.total + total).toFixed(2))
            };
        },
        { subtotal: 0, impuestos: 0, total: 0 }
    );
}

describe('Pruebas Unitarias: Cálculos Financieros POS', () => {
    test('Calcula correctamente subtotal, IVA (19%) y total para múltiples ítems', () => {
        const carrito = [
            { precio: 10000, cantidad: 2 },
            { precio: 5000, cantidad: 1 }
        ];

        const resultado = calcularTotalesCarrito(carrito);

        expect(resultado.subtotal).toBe(25000);
        expect(resultado.impuestos).toBe(4750);
        expect(resultado.total).toBe(29750);
    });
});

describe('API del POS (/api/sales)', () => {
    let authCookie;

    beforeAll(() => {
        const token = jwt.sign(
            { id_usuario: 1, id_rol: 1, correo: 'admin@simo.local', rol: 'ADMIN' },
            JWT.SECRETO,
            { expiresIn: '1h' }
        );
        authCookie = `token=${token}`;
    });

    beforeEach(simularBase);

    const vender = (cuerpo) => request(app).post('/api/sales').set('Cookie', authCookie).send(cuerpo);

    test('Rechaza peticiones sin autenticación con 401 y no toca la base', async () => {
        const res = await request(app)
            .post('/api/sales')
            .send({ productos: [{ id_producto: 1, cantidad: 1 }] });

        expect(res.statusCode).toBe(401);
        expect(pool.query).not.toHaveBeenCalled();
    });

    test('Envía todas las líneas en una sola operación e ignora los precios del navegador', async () => {
        const res = await vender({
            total: 1,
            productos: [
                { id_producto: 1, cantidad: 2, precio_unitario: 1 },
                { id_producto: 2, cantidad: 3, precio_unitario: 1 }
            ]
        });

        expect(res.statusCode).toBe(201);
        expect(res.body.venta.id_venta).toBe(VENTA.id_venta);
        const llamadas = llamadasA('fn_registrar_venta');
        expect(llamadas).toHaveLength(1);
        expect(JSON.parse(llamadas[0][1][2])).toEqual([
            { id_producto: 1, cantidad: 2 },
            { id_producto: 2, cantidad: 3 }
        ]);
    });

    test('Stock insuficiente: responde 409 con el mensaje de la base (RN-01)', async () => {
        registrar.mockRejectedValueOnce(sinStock());

        const res = await vender({ productos: [{ id_producto: 1, cantidad: 2 }, { id_producto: 2, cantidad: 3 }] });

        expect(res.statusCode).toBe(409);
        expect(res.body.message).toMatch(/Stock insuficiente/);
        expect(llamadasA('FROM ventas v')).toHaveLength(0);
    });

    test('Dos ventas a la vez: si la base rechaza una, la API responde 201 y 409', async () => {
        registrar.mockResolvedValueOnce({ rows: [{ id_venta: VENTA.id_venta }] }).mockRejectedValueOnce(sinStock());
        const cuerpo = { productos: [{ id_producto: 1, cantidad: 4 }] };

        const respuestas = await Promise.all([vender(cuerpo), vender(cuerpo)]);

        expect(respuestas.map((r) => r.statusCode).sort()).toEqual([201, 409]);
        expect(llamadasA('fn_registrar_venta')).toHaveLength(2);
    });

    test('Anulación: exige el motivo y la ejecuta con quien la autoriza', async () => {
        const anular = (cuerpo) => request(app).post(`/api/sales/${VENTA.id_venta}/annul`).set('Cookie', authCookie).send(cuerpo);

        expect((await anular({})).statusCode).toBe(400);
        expect(llamadasA('fn_anular_venta')).toHaveLength(0);

        const res = await anular({ motivo: 'Devolución del cliente' });

        expect(res.statusCode).toBe(200);
        expect(res.body.autorizado_por).toEqual({ id: 1, nombre: 'Administrador SIMO', rol: 'ADMIN' });
        expect(llamadasA('fn_anular_venta')[0][1]).toEqual([VENTA.id_venta, 1, 1, 'Devolución del cliente']);
    });
});
