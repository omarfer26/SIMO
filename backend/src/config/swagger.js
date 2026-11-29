// src/config/swagger.js
const swaggerSpec = {
    openapi: '3.0.3',
    info: {
        title: 'API REST - Sistema de Inventario y Ventas (SIMO)',
        version: '1.0.0',
        description:
            'Documentación interactiva OpenAPI v3 del backend de SIMO. Incluye autenticación mediante cookies HttpOnly, gestión de catálogo, inventario/Kardex, pedidos, punto de venta POS, pagos, auditoría y reportes.'
    },
    servers: [
        {
            url: 'http://localhost:3001',
            description: 'Servidor Local de Desarrollo'
        },
        {
            url: 'https://simo-backend.onrender.com',
            description: 'Servidor de Producción'
        }
    ],
    tags: [
        { name: 'Sistema', description: 'Monitoreo de salud y latencia' },
        { name: 'Autenticación', description: 'Inicio y cierre de sesión con cookies HttpOnly' },
        { name: 'Usuarios', description: 'Administración de usuarios y roles' },
        { name: 'Productos', description: 'Catálogo de productos y precios' },
        { name: 'Inventario', description: 'Movimientos de Kardex y ajustes de stock' },
        { name: 'Clientes', description: 'Gestión de clientes' },
        { name: 'Pedidos', description: 'Ciclo de vida y reserva de stock de pedidos' },
        { name: 'Ventas POS', description: 'Facturación transaccional y anulaciones' },
        { name: 'Pagos', description: 'Registro de recaudos y métodos de pago' },
        { name: 'Dashboard', description: 'Indicadores clave y métricas en tiempo real' },
        { name: 'Reportes', description: 'Exportación de informes en PDF y Excel' },
        { name: 'Auditoría y Empresa', description: 'Trazabilidad del sistema y parámetros de empresa' }
    ],
    components: {
        securitySchemes: {
            cookieAuth: {
                type: 'apiKey',
                in: 'cookie',
                name: 'token',
                description: 'Cookie HttpOnly emitida automáticamente por POST /api/auth/login'
            },
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
                description: 'Respaldo mediante cabecera Authorization: Bearer <token>'
            }
        },
        schemas: {
            ErrorResponse: {
                type: 'object',
                properties: {
                    error: { type: 'string', example: 'Bad Request' },
                    message: { type: 'string', example: 'Descripción detallada del error ocurrido.' }
                }
            },
            HealthResponse: {
                type: 'object',
                properties: {
                    status: { type: 'string', example: 'ok' },
                    server: { type: 'string', example: 'up' },
                    uptime_seconds: { type: 'number', example: 142.85 },
                    timestamp: { type: 'string', format: 'date-time' },
                    version: { type: 'string', nullable: true, example: 'a1b2c3d4' },
                    database: { type: 'string', example: 'ok' },
                    db_latency_ms: { type: 'number', example: 12.4 }
                }
            },
            LoginRequest: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                    email: { type: 'string', format: 'email', example: 'admin@simo.local' },
                    password: { type: 'string', format: 'password', example: 'Admin123*' }
                }
            },
            LoginResponse: {
                type: 'object',
                properties: {
                    message: { type: 'string', example: 'Autenticación exitosa' },
                    user: {
                        type: 'object',
                        properties: {
                            id: { type: 'integer', example: 1 },
                            email: { type: 'string', example: 'admin@simo.local' },
                            nombre_completo: { type: 'string', example: 'Administrador SIMO' },
                            rol: { type: 'string', example: 'ADMIN' }
                        }
                    }
                }
            },
            UsuarioInput: {
                type: 'object',
                required: ['nombre_completo', 'correo', 'password', 'id_rol'],
                properties: {
                    nombre_completo: { type: 'string', example: 'Carlos Pérez' },
                    correo: { type: 'string', format: 'email', example: 'vendedor@simo.local' },
                    password: { type: 'string', example: 'ClaveSegura2026*' },
                    id_rol: { type: 'integer', example: 2 },
                    estado: { type: 'boolean', default: true }
                }
            },
            ProductoInput: {
                type: 'object',
                required: ['nombre', 'precio_venta'],
                properties: {
                    codigo: { type: 'string', example: 'PRD-001' },
                    nombre: { type: 'string', example: 'Teclado Mecánico RGB' },
                    descripcion: { type: 'string', example: 'Switches red, layout español' },
                    precio_compra: { type: 'number', example: 120000 },
                    precio_venta: { type: 'number', example: 185000 },
                    stock_minimo: { type: 'integer', example: 5 },
                    id_categoria: { type: 'integer', example: 1 }
                }
            },
            AjusteInventarioInput: {
                type: 'object',
                required: ['id_producto', 'tipo_movimiento', 'cantidad', 'motivo'],
                properties: {
                    id_producto: { type: 'integer', example: 1 },
                    tipo_movimiento: { type: 'string', enum: ['ENTRADA', 'SALIDA', 'AJUSTE'], example: 'ENTRADA' },
                    cantidad: { type: 'integer', example: 20 },
                    motivo: { type: 'string', example: 'Ingreso de mercancía proveedor principal' }
                }
            },
            ClienteInput: {
                type: 'object',
                required: ['nombre', 'documento'],
                properties: {
                    nombre: { type: 'string', example: 'Inversiones Norte S.A.S.' },
                    documento: { type: 'string', example: '901234567-8' },
                    telefono: { type: 'string', example: '3101234567' },
                    correo: { type: 'string', format: 'email', example: 'compras@inversiones.co' },
                    direccion: { type: 'string', example: 'Av. Principal #10-20' }
                }
            },
            PedidoInput: {
                type: 'object',
                required: ['id_cliente', 'items'],
                properties: {
                    id_cliente: { type: 'integer', example: 1 },
                    observaciones: { type: 'string', example: 'Entregar en horario de mañana' },
                    items: {
                        type: 'array',
                        items: {
                            type: 'object',
                            required: ['id_producto', 'cantidad'],
                            properties: {
                                id_producto: { type: 'integer', example: 1 },
                                cantidad: { type: 'integer', example: 3 }
                            }
                        }
                    }
                }
            },
            VentaPOSInput: {
                type: 'object',
                required: ['productos', 'id_metodo_pago'],
                properties: {
                    id_cliente: { type: 'integer', nullable: true, example: 1 },
                    id_metodo_pago: { type: 'integer', example: 1 },
                    productos: {
                        type: 'array',
                        items: {
                            type: 'object',
                            required: ['id_producto', 'cantidad'],
                            properties: {
                                id_producto: { type: 'integer', example: 1 },
                                cantidad: { type: 'integer', example: 2 }
                            }
                        }
                    }
                }
            },
            PagoInput: {
                type: 'object',
                required: ['id_venta', 'id_metodo_pago', 'monto'],
                properties: {
                    id_venta: { type: 'integer', example: 105 },
                    id_metodo_pago: { type: 'integer', example: 1 },
                    monto: { type: 'number', example: 370000 },
                    referencia: { type: 'string', example: 'TRX-998812' }
                }
            }
        },
        responses: {
            BadRequest: {
                description: 'Petición inválida o stock insuficiente (400)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            },
            Unauthorized: {
                description: 'No autenticado o token revocado/expirado (401)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            },
            Forbidden: {
                description: 'Sin permisos de rol o bloqueado por CORS (403)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            },
            NotFound: {
                description: 'Recurso no encontrado (404)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            },
            TooManyRequests: {
                description: 'Límite de peticiones por IP superado (429)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            },
            InternalError: {
                description: 'Error interno del servidor (500)',
                content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } }
            }
        }
    },
    security: [{ cookieAuth: [] }, { bearerAuth: [] }],
    paths: {
        // 1. Sistema
        '/api/health': {
            get: {
                tags: ['Sistema'],
                summary: 'Verificar estado del servidor y latencia de PostgreSQL',
                security: [],
                parameters: [
                    {
                        name: 'db',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['1'] },
                        description: 'Si se envía ?db=1 ejecuta SELECT 1 y reporta db_latency_ms'
                    }
                ],
                responses: {
                    200: {
                        description: 'Servidor operativo',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } }
                    },
                    503: {
                        description: 'Base de datos no disponible',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } }
                    }
                }
            }
        },
        // 2-3. Autenticación
        '/api/auth/login': {
            post: {
                tags: ['Autenticación'],
                summary: 'Iniciar sesión y emitir cookie HttpOnly con JWT',
                security: [],
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } }
                },
                responses: {
                    200: {
                        description: 'Autenticación exitosa (establece Set-Cookie: token)',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginResponse' } } }
                    },
                    400: { $ref: '#/components/responses/BadRequest' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    403: { $ref: '#/components/responses/Forbidden' },
                    429: { $ref: '#/components/responses/TooManyRequests' },
                    500: { $ref: '#/components/responses/InternalError' }
                }
            }
        },
        '/api/auth/logout': {
            post: {
                tags: ['Autenticación'],
                summary: 'Cerrar sesión, limpiar cookie e invalidar token en blacklist',
                responses: {
                    200: { description: 'Sesión cerrada e invalidada correctamente' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    500: { $ref: '#/components/responses/InternalError' }
                }
            }
        },
        // 4-6. Usuarios
        '/api/users': {
            get: {
                tags: ['Usuarios'],
                summary: 'Listar todos los usuarios registrados',
                responses: {
                    200: { description: 'Lista de usuarios obtenida' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    403: { $ref: '#/components/responses/Forbidden' }
                }
            },
            post: {
                tags: ['Usuarios'],
                summary: 'Crear un nuevo usuario en el sistema',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/UsuarioInput' } } }
                },
                responses: {
                    201: { description: 'Usuario creado exitosamente' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    403: { $ref: '#/components/responses/Forbidden' }
                }
            }
        },
        '/api/users/{id}': {
            put: {
                tags: ['Usuarios'],
                summary: 'Actualizar datos o estado de un usuario por ID',
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/UsuarioInput' } } }
                },
                responses: {
                    200: { description: 'Usuario actualizado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    404: { $ref: '#/components/responses/NotFound' }
                }
            }
        },
        // 7-9. Productos
        '/api/products': {
            get: {
                tags: ['Productos'],
                summary: 'Obtener catálogo completo de productos (comprimido con Gzip/Brotli)',
                responses: {
                    200: { description: 'Catálogo de productos con existencias' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            },
            post: {
                tags: ['Productos'],
                summary: 'Registrar un nuevo producto en el catálogo',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/ProductoInput' } } }
                },
                responses: {
                    201: { description: 'Producto creado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    403: { $ref: '#/components/responses/Forbidden' }
                }
            }
        },
        '/api/products/{id}': {
            put: {
                tags: ['Productos'],
                summary: 'Actualizar información o precios de un producto',
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/ProductoInput' } } }
                },
                responses: {
                    200: { description: 'Producto actualizado' },
                    404: { $ref: '#/components/responses/NotFound' }
                }
            }
        },
        // 10-11. Inventario
        '/api/inventory/kardex': {
            get: {
                tags: ['Inventario'],
                summary: 'Consultar historial de movimientos del Kardex',
                parameters: [
                    { name: 'id_producto', in: 'query', required: false, schema: { type: 'integer' } }
                ],
                responses: {
                    200: { description: 'Movimientos de Kardex ordenados cronológicamente' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            }
        },
        '/api/inventory/ajuste': {
            post: {
                tags: ['Inventario'],
                summary: 'Registrar entrada, salida o ajuste manual de inventario',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/AjusteInventarioInput' } } }
                },
                responses: {
                    201: { description: 'Movimiento registrado y stock actualizado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    403: { $ref: '#/components/responses/Forbidden' }
                }
            }
        },
        // 12-13. Clientes
        '/api/customers': {
            get: {
                tags: ['Clientes'],
                summary: 'Listar clientes activos',
                responses: {
                    200: { description: 'Listado de clientes' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            },
            post: {
                tags: ['Clientes'],
                summary: 'Crear un nuevo cliente',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/ClienteInput' } } }
                },
                responses: {
                    201: { description: 'Cliente creado' },
                    400: { $ref: '#/components/responses/BadRequest' }
                }
            }
        },
        // 14-16. Pedidos
        '/api/orders': {
            get: {
                tags: ['Pedidos'],
                summary: 'Listar pedidos con su estado de preparación y entrega',
                responses: {
                    200: { description: 'Listado de pedidos' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            },
            post: {
                tags: ['Pedidos'],
                summary: 'Registrar un nuevo pedido de cliente',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/PedidoInput' } } }
                },
                responses: {
                    201: { description: 'Pedido registrado' },
                    400: { $ref: '#/components/responses/BadRequest' }
                }
            }
        },
        '/api/orders/{id}/estado': {
            patch: {
                tags: ['Pedidos'],
                summary: 'Transicionar estado del pedido y gestionar reserva de stock',
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['estado'],
                                properties: {
                                    estado: {
                                        type: 'string',
                                        enum: ['PENDIENTE', 'EN_PREPARACION', 'DESPACHADO', 'ENTREGADO', 'CANCELADO']
                                    }
                                }
                            }
                        }
                    }
                },
                responses: {
                    200: { description: 'Estado actualizado correctamente' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    404: { $ref: '#/components/responses/NotFound' }
                }
            }
        },
        // 17-19. Ventas POS
        '/api/sales': {
            get: {
                tags: ['Ventas POS'],
                summary: 'Listar historial de ventas POS realizadas',
                responses: {
                    200: { description: 'Listado de ventas' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            },
            post: {
                tags: ['Ventas POS'],
                summary: 'Registrar venta POS con deducción atómica en cascada y bloqueo transaccional',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/VentaPOSInput' } } }
                },
                responses: {
                    201: { description: 'Venta POS registrada y stock descontado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    500: { $ref: '#/components/responses/InternalError' }
                }
            }
        },
        '/api/sales/{id}/annul': {
            post: {
                tags: ['Ventas POS'],
                summary: 'Anular una venta POS y restaurar el inventario descontado',
                parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
                responses: {
                    200: { description: 'Venta anulada e inventario restaurado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    403: { $ref: '#/components/responses/Forbidden' },
                    404: { $ref: '#/components/responses/NotFound' }
                }
            }
        },
        // 20. Pagos
        '/api/payments': {
            post: {
                tags: ['Pagos'],
                summary: 'Registrar pago asociado a una venta o pedido',
                requestBody: {
                    required: true,
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/PagoInput' } } }
                },
                responses: {
                    201: { description: 'Pago registrado' },
                    400: { $ref: '#/components/responses/BadRequest' }
                }
            }
        },
        // 21. Dashboard
        '/api/dashboard/resumen': {
            get: {
                tags: ['Dashboard'],
                summary: 'Obtener métricas consolidadas de ventas, alertas de stock bajo y pedidos activos',
                responses: {
                    200: { description: 'KPIs del panel administrativo' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            }
        },
        // 22. Reportes
        '/api/reports/exportar': {
            get: {
                tags: ['Reportes'],
                summary: 'Exportar reportes operativos de ventas o inventario en PDF o Excel (.xlsx)',
                parameters: [
                    {
                        name: 'formato',
                        in: 'query',
                        required: true,
                        schema: { type: 'string', enum: ['pdf', 'excel'] }
                    },
                    {
                        name: 'tipo',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['ventas', 'inventario', 'kardex'] }
                    }
                ],
                responses: {
                    200: { description: 'Archivo binario PDF o XLSX generado' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            }
        },
        // 23-24. Auditoría y Empresa
        '/api/audit': {
            get: {
                tags: ['Auditoría y Empresa'],
                summary: 'Consultar bitácora de auditoría de acciones críticas del sistema',
                responses: {
                    200: { description: 'Registros de auditoría' },
                    403: { $ref: '#/components/responses/Forbidden' }
                }
            }
        },
        '/api/company': {
            get: {
                tags: ['Auditoría y Empresa'],
                summary: 'Obtener configuración fiscal y datos generales de la empresa',
                responses: {
                    200: { description: 'Datos de la empresa' },
                    401: { $ref: '#/components/responses/Unauthorized' }
                }
            }
        }
    }
};

module.exports = swaggerSpec;