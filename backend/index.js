const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./src/config/swagger'); // SCRUM-167
const JWT = require('./src/config/jwt'); // clave y expiración compartidas con el middleware
const pool = require('./db');
const errorHandler = require('./middleware/errorHandler');
const iniciarAuditoriaPedidos = require('./cron/auditarPedidos'); // SCRUM-69
const iniciarAuditoriaKardex = require('./cron/auditarKardex');   // SCRUM-169
const { refrescarEnSegundoPlano: precalentarReportes } = require('./src/services/reportes.service');

const helmet = require('helmet');
const compression = require('compression');
const { apiLimiter, loginLimiter } = require('./middleware/rateLimiter'); // SCRUM-162
// Reemplaza xss-clean (incompatible con Express 5). Se usa la versión de
// middleware/: escapa solo < y >. La de src/middleware escapaba también / ' " &,
// lo que alteraba contraseñas, direcciones y URLs antes de guardarlas.
const { sanitizarXss } = require('./middleware/sanitizarXss');

const usuariosRoutes = require('./src/routes/usuarios.routes');     // SCRUM-22/23/24/25
const productosRoutes = require('./src/routes/productos.routes');   // SCRUM-33/34/35 / HU-04
const inventarioRoutes = require('./src/routes/inventario.routes'); // HU-05, HU-06, SCRUM-42/43/45
const clientesRoutes = require('./src/routes/clientes.routes');     // SCRUM-98 / HU-09
const pedidosRoutes = require('./src/routes/pedidos.routes');       // HU-10, HU-11, HU-12
const ventasRoutes = require('./src/routes/ventas.routes');         // HU-07, CU-11 (SCRUM-53/54)
const pagosRoutes = require('./src/routes/pagos.routes');           // SCRUM-78
const dashboardRoutes = require('./src/routes/dashboard.routes');   // SCRUM-67/68
const reportesRoutes = require('./src/routes/reportes.routes');     // SCRUM-76
const auditoriaRoutes = require('./src/routes/auditoria.routes');   // HU-15 / SCRUM-77
const empresaRoutes = require('./src/routes/empresa.routes');       // RF-04 (Camilo)

// Reservas (routes/reservasRoutes.js y limpiarReservas.js) siguen desactivadas:
// usan productos.stock y las tablas reservas_stock/detalles_reserva, que no
// existen. La reserva de stock la hace el pedido al pasar a EN_PREPARACION
// (fn_cambiar_estado_pedido, migraciones 016 y 018).

const app = express();
// Detrás del proxy de Railway/Render/Cloudflare la IP real del cliente llega en
// X-Forwarded-For. Sin esto el límite de peticiones contaría a todos los
// usuarios como una sola IP (la del proxy).
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
const port = process.env.PORT || 3001;

// =====================================================================
// CONFIGURACIÓN DE COOKIES SEGURAS HTTPONLY (SCRUM-161)
// =====================================================================
const isProduction = process.env.NODE_ENV === 'production';

// Convierte JWT.EXPIRACION (ej. '8h', '24h', '1d') a milisegundos para maxAge
function calcularMaxAgeMs(expiracion) {
    if (typeof expiracion === 'number') return expiracion * 1000;
    const match = String(expiracion || '8h').trim().match(/^(\d+)([smhd])$/i);
    if (!match) return 8 * 60 * 60 * 1000;
    const valor = Number(match[1]);
    const unidad = match[2].toLowerCase();
    const factores = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 86400 * 1000 };
    return valor * factores[unidad];
}

const baseCookieOptions = {
    httpOnly: true, // Impide acceso vía document.cookie (mitiga ataques XSS)
    secure: isProduction, // Exige HTTPS en producción; permite HTTP en localhost
    sameSite: isProduction ? 'none' : 'lax', // 'none' habilita cookies cross-domain en producción (ej. Vercel -> Render)
    path: '/'
};

// =====================================================================
// MIDDLEWARES DE SEGURIDAD Y CONFIGURACIÓN BASE
// =====================================================================

// 1. Compresión HTTP Gzip / Brotli (SCRUM-164)
app.use(compression({
    // Solo comprimir respuestas mayores a 1 KB (evita sobrecarga en payloads pequeños como /api/health)
    threshold: 1024,
    // Nivel balanceado entre velocidad de CPU y tasa de compresión (6 es el estándar óptimo)
    level: 6,
    filter: (req, res) => {
        // Permitir desactivar compresión manualmente en pruebas si se envía esta cabecera
        if (req.headers['x-no-compression']) {
            return false;
        }

        // No recomprimir archivos binarios ya comprimidos (PDF / XLSX de reportes)
        const contentType = String(res.getHeader('Content-Type') || '');
        if (
            contentType.includes('application/pdf') ||
            contentType.includes('spreadsheetml.sheet')
        ) {
            return false;
        }

        // Filtro estándar de compression (comprime application/json, text/*, etc.)
        return compression.filter(req, res);
    }
}));

// 2. Helmet: Protege la aplicación configurando cabeceras HTTP seguras (SCRUM-162)
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// 3. CORS estricto restringido al dominio de producción en Vercel (SCRUM-166)
const defaultOrigins = isProduction
    ? ['https://simo-henna.vercel.app']
    : ['https://simo-henna.vercel.app', 'http://localhost:5173', 'http://localhost:3000'];

const configuredOrigins = (process.env.FRONTEND_URL || process.env.CORS_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : defaultOrigins;

app.use(cors({
    origin: (origin, callback) => {
        // Permitir peticiones sin cabecera Origin (healthchecks de Render, curl, Supertest)
        if (!origin) {
            return callback(null, true);
        }

        const normalizedOrigin = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin)) {
            return callback(null, true);
        }

        const corsError = new Error(`Origen no permitido por la política CORS: ${origin}`);
        corsError.statusCode = 403;
        corsError.status = 403;
        return callback(corsError);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json());
app.use(cookieParser()); // Habilita la lectura de cookies en req.cookies

// 4. Sanitización contra XSS (Cross-Site Scripting)
app.use(sanitizarXss);

// 5. Rate Limiting (SCRUM-162): limitador estricto en login y general en /api
app.use('/api/auth/login', loginLimiter);
app.use('/api', apiLimiter);

// =====================================================================
// ENRUTADORES
// =====================================================================
app.use('/api/users', usuariosRoutes);
app.use('/api/products', productosRoutes);
app.use('/api/inventory', inventarioRoutes);
app.use('/api/customers', clientesRoutes);
app.use('/api/orders', pedidosRoutes);
app.use('/api/sales', ventasRoutes);
app.use('/api/payments', pagosRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportesRoutes);
app.use('/api/audit', auditoriaRoutes);
app.use('/api/company', empresaRoutes);

// =====================================================================
// ENDPOINTS PRINCIPALES
// =====================================================================

// Estado del servicio (Healthcheck - SCRUM-163). "version" es el commit desplegado:
// Render lo publica en RENDER_GIT_COMMIT y otros despliegues pueden definir
// APP_VERSION. La integración continua lo usa para confirmar que la versión
// nueva ya está en línea (SCRUM-172).
//
// Por defecto NO consulta la base. Docker, Render y los monitores llaman este
// endpoint cada pocos segundos: con un SELECT 1 en cada llamada Neon nunca
// llegaba a los 5 minutos sin actividad que necesita para suspenderse, quedó
// encendida ~22 h al día y agotó la cuota mensual del plan gratuito (100 CU-h)
// el 20/11/2026, dejando la base inaccesible. Para verificar también la base:
// GET /api/health?db=1 (lo usan el plan DRP y las pruebas, no los monitores).
const VERSION = (process.env.APP_VERSION || process.env.RENDER_GIT_COMMIT || '').slice(0, 40) || null;

app.get('/api/health', async (req, res) => {
    const baseHealth = {
        status: 'ok',
        server: 'up',
        uptime_seconds: Number(process.uptime().toFixed(2)),
        timestamp: new Date().toISOString(),
        version: VERSION
    };

    if (req.query.db === undefined) {
        return res.status(200).json(baseHealth);
    }

    const inicio = performance.now();
    try {
        await pool.query('SELECT 1');
        const dbLatencyMs = Number((performance.now() - inicio).toFixed(2));

        return res.status(200).json({
            ...baseHealth,
            database: 'ok',
            db_latency_ms: dbLatencyMs
        });
    } catch (error) {
        const dbLatencyMs = Number((performance.now() - inicio).toFixed(2));

        return res.status(503).json({
            ...baseHealth,
            status: 'error',
            database: 'unavailable',
            db_latency_ms: dbLatencyMs
        });
    }
});

// =====================================================================
// DOCUMENTACIÓN INTERACTIVA OPENAPI / SWAGGER V3 (SCRUM-167)
// =====================================================================
app.get('/api/docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.status(200).send(swaggerSpec);
});

app.use(
    '/api/docs',
    (req, res, next) => {
        // Evita que Helmet bloquee los scripts y estilos propios de Swagger UI
        res.removeHeader('Content-Security-Policy');
        next();
    },
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
        explorer: true,
        customSiteTitle: 'SIMO API - Documentación OpenAPI v3',
        swaggerOptions: {
            persistAuthorization: true,
            withCredentials: true // Envía automáticamente la cookie HttpOnly al usar "Try it out"
        }
    })
);

// =====================================================================
// ENDPOINT 4: POST /api/auth/login (Tareas SCRUM-16 y SCRUM-161)
// =====================================================================
app.post('/api/auth/login', async (req, res) => {
    try {
        // El frontend envía "email"; se acepta también "correo" (nombre de la columna)
        const correo = String(req.body?.email ?? req.body?.correo ?? '').trim().toLowerCase();
        const { password } = req.body || {};

        if (!correo || !password) {
            return res.status(400).json({
                error: "Bad Request",
                message: "Por favor provea un email y una contraseña."
            });
        }

        const userQuery = `
            SELECT u.id_usuario, u.correo, u.nombre_completo, u.password_hash, u.estado,
                   u.id_rol, r.codigo AS rol
            FROM usuarios u
            JOIN roles r ON r.id_rol = u.id_rol
            WHERE u.correo = $1`;
        const { rows } = await pool.query(userQuery, [correo]);

        // CU-01 E-03: el mismo mensaje si falla el correo o la contraseña
        const credencialesInvalidas = () => res.status(401).json({
            error: "Unauthorized",
            message: "Correo o contraseña incorrectos."
        });

        if (rows.length === 0) {
            return credencialesInvalidas();
        }

        const usuario = rows[0];

        const isPasswordValid = await bcrypt.compare(password, usuario.password_hash);

        if (!isPasswordValid) {
            return credencialesInvalidas();
        }

        // CU-01 E-04: credenciales correctas pero cuenta inactiva
        if (usuario.estado === false) {
            return res.status(403).json({
                error: "Forbidden",
                message: "Su cuenta se encuentra inactiva. Comuníquese con el Administrador."
            });
        }

        const tokenPayload = {
            id_usuario: usuario.id_usuario,
            id_rol: usuario.id_rol,
            correo: usuario.correo,
            rol: usuario.rol
        };

        // jwtid único: sin él, dos inicios de sesión del mismo usuario en el mismo
        // segundo daban el mismo token, y cerrar uno invalidaba también el otro.
        const token = jwt.sign(tokenPayload, JWT.SECRETO, { expiresIn: JWT.EXPIRACION, jwtid: randomUUID() });

        await pool.query('UPDATE usuarios SET ultimo_acceso = now() WHERE id_usuario = $1', [usuario.id_usuario]);

        // Adjuntar el token en una cookie HttpOnly segura en lugar de exponerlo al JS del cliente
        res.cookie('token', token, {
            ...baseCookieOptions,
            maxAge: calcularMaxAgeMs(JWT.EXPIRACION)
        });

        res.status(200).json({
            message: "Autenticación exitosa",
            user: {
                id: usuario.id_usuario,
                email: usuario.correo,
                nombre_completo: usuario.nombre_completo,
                rol: usuario.rol
            }
        });

    } catch (error) {
        console.error('Error en el proceso de login:', error);
        res.status(500).json({
            error: "Internal Server Error",
            message: "Ocurrió un error inesperado durante la autenticación."
        });
    }
});

// =====================================================================
// ENDPOINT 5: POST /api/auth/logout (Tareas SCRUM-17 y SCRUM-161)
// =====================================================================
app.post('/api/auth/logout', async (req, res) => {
    try {
        // Priorizar la cookie HttpOnly; mantener respaldo por cabecera Authorization si existiera
        const authHeader = req.headers['authorization'];
        const headerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
        const token = req.cookies?.token || headerToken;

        // Limpiar siempre la cookie en el navegador del cliente
        res.clearCookie('token', baseCookieOptions);

        if (!token) {
            return res.status(400).json({
                error: "Bad Request",
                message: "No se proporcionó un token de sesión activo."
            });
        }

        const insertBlacklistQuery = 'INSERT INTO jwt_blacklist (token) VALUES ($1)';

        try {
            await pool.query(insertBlacklistQuery, [token]);
        } catch (dbError) {
            if (dbError.code !== '23505') {
                throw dbError;
            }
        }

        res.status(200).json({
            message: "Cierre de sesión exitoso. El token ha sido invalidado."
        });

    } catch (error) {
        console.error('Error durante el logout:', error);
        res.status(500).json({
            error: "Internal Server Error",
            message: "Ocurrió un error al procesar el cierre de sesión."
        });
    }
});

// 1. Capturador para rutas inexistentes (Error 404)
// (Camilo, 2026-10-20) — Sin '*': en Express 5 app.use('*', ...) tumba la API
// al arrancar ("Missing parameter name"). Sin ruta, app.use ya atrapa todo.
app.use((req, res, next) => {
    const error = new Error(`La ruta solicitada no existe: ${req.originalUrl}`);
    error.statusCode = 404;
    next(error); // Pasa el error al middleware global
});

// 2. Middleware Global de Manejo de Errores (DEBE SER EL ÚLTIMO app.use)
app.use(errorHandler);

// Arranque del servidor y cron jobs solo cuando se ejecuta directamente (no al importar en Jest)
if (require.main === module) {
    // Tareas programadas: pedidos vencidos a medianoche (SCRUM-69) y auditoría
    // del Kardex a las 00:30 (SCRUM-169)
    iniciarAuditoriaPedidos();
    iniciarAuditoriaKardex();

    const servidor = app.listen(port, () => {
        console.log(`Servidor de inventario corriendo en http://localhost:${port}`);
        // Reportes listos antes de la primera visita a la consola (SCRUM-168).
        // REPORTES_PRECALENTAR=false lo desactiva (por ejemplo, en pruebas).
        if (process.env.REPORTES_PRECALENTAR !== 'false') {
            setTimeout(() => precalentarReportes(), 5000).unref();
        }
    });

    // Apagado ordenado (SCRUM-173): Render y Docker envían SIGTERM antes de
    // reemplazar el contenedor. Se dejan de aceptar conexiones, se terminan las
    // peticiones en curso (una venta a medias nunca se corta) y se cierran las
    // conexiones a la base. Si algo se demora más de 10 s, se sale igual.
    function apagar(senal) {
        console.log(`${senal} recibido: cerrando el servidor...`);
        setTimeout(() => process.exit(1), 10000).unref();
        servidor.close(() => {
            pool.end().finally(() => process.exit(0));
        });
    }
    process.once('SIGTERM', () => apagar('SIGTERM'));
    process.once('SIGINT', () => apagar('SIGINT'));
}

// Arranque del servidor y cron jobs solo cuando se ejecuta directamente (no al importar en Jest)
if (require.main === module) {
    // Tareas programadas: pedidos vencidos a medianoche (SCRUM-69) y auditoría
    // del Kardex a las 00:30 (SCRUM-169)
    iniciarAuditoriaPedidos();
    iniciarAuditoriaKardex();

    const servidor = app.listen(port, () => {
        console.log(`Servidor de inventario corriendo en http://localhost:${port}`);
        // Reportes listos antes de la primera visita a la consola (SCRUM-168).
        // REPORTES_PRECALENTAR=false lo desactiva (por ejemplo, en pruebas).
        if (process.env.REPORTES_PRECALENTAR !== 'false') {
            setTimeout(() => precalentarReportes(), 5000).unref();
        }
    });

    // Apagado ordenado (SCRUM-173): Render y Docker envían SIGTERM antes de
    // reemplazar el contenedor. Se dejan de aceptar conexiones, se terminan las
    // peticiones en curso (una venta a medias nunca se corta) y se cierran las
    // conexiones a la base. Si algo se demora más de 10 s, se sale igual.
    function apagar(senal) {
        console.log(`${senal} recibido: cerrando el servidor...`);
        setTimeout(() => process.exit(1), 10000).unref();
        servidor.close(() => {
            pool.end().finally(() => process.exit(0));
        });
    }
    process.once('SIGTERM', () => apagar('SIGTERM'));
    process.once('SIGINT', () => apagar('SIGINT'));
}

module.exports = app;