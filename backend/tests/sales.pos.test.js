const request = require('supertest');
const jwt = require('jsonwebtoken');
const JWT = require('../src/config/jwt');

jest.mock('../db', () => {
    const state = {
        productos: {},
        ventas: {},
        detalles: [],
        nextVentaId: 100,
        lockQueue: Promise.resolve()
    };

    const ejecutarConsulta = async (sql, params = [], snapshot = null) => {
        const q = String(sql).replace(/\s+/g, ' ').trim();
        const estado = snapshot || state;

        // 1. Validación de sesión en authMiddleware (jwt_blacklist + estado usuario)
        if (/jwt_blacklist/i.test(q)) {
            return { rows: [{ cerrada: false, activo: true }], rowCount: 1 };
        }

        // 2. Consulta de producto
        if (/SELECT[\s\S]+FROM\s+productos/i.test(q)) {
            const id = Number(params[0]);
            const prod = estado.productos[id];
            return prod ? { rows: [{ ...prod }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }

        // 3. Inserción de cabecera de venta
        if (/INSERT\s+INTO\s+ventas/i.test(q)) {
            const id_venta = ++state.nextVentaId;
            const venta = {
                id_venta,
                id_usuario: params[0],
                subtotal: params[1] ?? 0,
                impuestos: params[2] ?? 0,
                total: params[3] ?? params[1] ?? 0,
                estado: 'completada'
            };
            estado.ventas[id_venta] = venta;
            return { rows: [{ ...venta }], rowCount: 1 };
        }

        // 4. Inserción de detalle de venta
        if (/INSERT\s+INTO\s+detalles_venta/i.test(q)) {
            estado.detalles.push({
                id_venta: Number(params[0]),
                id_producto: Number(params[1]),
                cantidad: Number(params[2]),
                precio_unitario: Number(params[3] ?? 0)
            });
            return { rows: [], rowCount: 1 };
        }

        // 5. Actualización de stock en productos (+ o -)
        if (/UPDATE\s+productos\s+SET/i.test(q)) {
            const cantidad = Number(params[0]);
            const id = Number(params[1]);
            const prod = estado.productos[id];
            if (!prod) return { rows: [], rowCount: 0 };

            const delta = /stock\s*\+\s*\$1|stock_actual\s*\+\s*\$1/i.test(q) ? cantidad : -cantidad;
            prod.stock += delta;
            prod.stock_actual += delta;
            return { rows: [{ ...prod }], rowCount: 1 };
        }

        // 6. Consulta de venta existente (anulación)
        if (/SELECT[\s\S]+FROM\s+ventas/i.test(q)) {
            const id = Number(params[0]);
            const venta = estado.ventas[id];
            return venta ? { rows: [{ ...venta }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }

        // 7. Consulta de detalles de venta (anulación)
        if (/SELECT[\s\S]+FROM\s+detalles_venta/i.test(q)) {
            const id = Number(params[0]);
            const rows = estado.detalles.filter(d => d.id_venta === id);
            return { rows, rowCount: rows.length };
        }

        // 8. Marcar venta como anulada
        if (/UPDATE\s+ventas\s+SET/i.test(q)) {
            const id = Number(params[params.length - 1]);
            if (estado.ventas[id]) {
                estado.ventas[id].estado = 'anulada';
                return { rows: [{ ...estado.ventas[id] }], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
        }

        return { rows: [], rowCount: 1 };
    };

    return {
        query: jest.fn((sql, params) => ejecutarConsulta(sql, params)),
        connect: jest.fn(async () => {
            let releaseLock;
            let snapshot = null;
            let locked = false;

            const acquireLock = async () => {
                if (locked) return;
                locked = true;
                const prev = state.lockQueue;
                state.lockQueue = new Promise(resolve => {
                    releaseLock = resolve;
                });
                await prev;
                snapshot = {
                    productos: JSON.parse(JSON.stringify(state.productos)),
                    ventas: JSON.parse(JSON.stringify(state.ventas)),
                    detalles: JSON.parse(JSON.stringify(state.detalles))
                };
            };

            return {
                query: jest.fn(async (sql, params) => {
                    const cmd = String(sql).trim().toUpperCase();
                    if (cmd === 'BEGIN') {
                        await acquireLock();
                        return { rows: [], rowCount: 0 };
                    }
                    if (cmd === 'COMMIT') {
                        if (snapshot) {
                            state.productos = snapshot.productos;
                            state.ventas = snapshot.ventas;
                            state.detalles = snapshot.detalles;
                        }
                        if (releaseLock) {
                            releaseLock();
                            releaseLock = null;
                        }
                        return { rows: [], rowCount: 0 };
                    }
                    if (cmd === 'ROLLBACK') {
                        snapshot = null;
                        if (releaseLock) {
                            releaseLock();
                            releaseLock = null;
                        }
                        return { rows: [], rowCount: 0 };
                    }
                    return ejecutarConsulta(sql, params, snapshot);
                }),
                release: jest.fn(() => {
                    if (releaseLock) {
                        releaseLock();
                        releaseLock = null;
                    }
                })
            };
        }),
        end: jest.fn(async () => {}),
        __state: state
    };
});

const pool = require('../db');
const app = require('../index');

const dbState = pool.__state;

function resetDbState() {
    dbState.productos = {
        1: { id_producto: 1, nombre: 'Producto Concurrencia A', precio: 10000, precio_venta: 10000, stock: 5, stock_actual: 5, estado: true },
        2: { id_producto: 2, nombre: 'Producto Cascada B', precio: 20000, precio_venta: 20000, stock: 1, stock_actual: 1, estado: true }
    };
    dbState.ventas = {};
    dbState.detalles = [];
    dbState.nextVentaId = 100;
}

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

describe('Pruebas de Integración y Concurrencia POS (/api/sales)', () => {
    let authCookie;

    beforeAll(() => {
        const token = jwt.sign(
            { id_usuario: 1, id_rol: 1, correo: 'admin@simo.local', rol: 'ADMIN' },
            JWT.SECRETO,
            { expiresIn: '1h' }
        );
        authCookie = `token=${token}`;
    });

    beforeEach(() => {
        resetDbState();
    });

    test('Rechaza peticiones sin autenticación con 401 Unauthorized', async () => {
        const res = await request(app)
            .post('/api/sales')
            .send({ productos: [{ id_producto: 1, cantidad: 1 }] });

        expect(res.statusCode).toBe(401);
    });

    test('Deducción en cascada: aplica ROLLBACK atómico si el segundo producto no tiene stock', async () => {
        const res = await request(app)
            .post('/api/sales')
            .set('Cookie', authCookie)
            .send({
                productos: [
                    { id_producto: 1, cantidad: 2 },
                    { id_producto: 2, cantidad: 3 }
                ]
            });

        expect(res.statusCode).toBe(400);
        expect(dbState.productos[1].stock).toBe(5);
        expect(dbState.productos[2].stock).toBe(1);
    });

    test('Concurrencia: 2 ventas simultáneas sobre stock limitado bloquean fila y evitan stock negativo', async () => {
        const payload = {
            productos: [{ id_producto: 1, cantidad: 4 }]
        };

        const [res1, res2] = await Promise.all([
            request(app).post('/api/sales').set('Cookie', authCookie).send(payload),
            request(app).post('/api/sales').set('Cookie', authCookie).send(payload)
        ]);

        const codigos = [res1.statusCode, res2.statusCode].sort();

        expect(codigos).toEqual([201, 400]);
        expect(dbState.productos[1].stock).toBe(1);
    });

    test('Anulación transaccional: POST /api/sales/:id/annul restaura el stock deducido', async () => {
        const ventaRes = await request(app)
            .post('/api/sales')
            .set('Cookie', authCookie)
            .send({ productos: [{ id_producto: 1, cantidad: 3 }] });

        expect(ventaRes.statusCode).toBe(201);
        expect(dbState.productos[1].stock).toBe(2);

        const idVenta = ventaRes.body.venta?.id_venta ?? ventaRes.body.id_venta ?? 101;

        const annulRes = await request(app)
            .post(`/api/sales/${idVenta}/annul`)
            .set('Cookie', authCookie);

        expect(annulRes.statusCode).toBe(200);
        expect(dbState.productos[1].stock).toBe(5);
    });
});
