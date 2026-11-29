// middleware/rateLimiter.js
const rateLimit = require('express-rate-limit');

// Manejador unificado para delegar el error 429 al errorHandler global (SCRUM-129)
const rateLimitHandler = (req, res, next, options) => {
    const error = new Error(options.message);
    error.statusCode = 429;
    next(error);
};

// 1. Limitador general para toda la API (100 peticiones / minuto por IP)
const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minuto
    max: Number(process.env.RATE_LIMIT_MAX) || 100, // Configurable para pruebas de integración
    standardHeaders: true, // Devuelve cabeceras RateLimit-* estándar
    legacyHeaders: false,
    message: 'Has superado el límite de peticiones permitidas. Por favor, intenta de nuevo en un minuto.',
    handler: rateLimitHandler
});

// 2. Limitador estricto para Login (previene fuerza bruta: 5 intentos fallidos / 15 min por IP)
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 5,
    skipSuccessfulRequests: true, // No penaliza inicios de sesión exitosos
    standardHeaders: true,
    legacyHeaders: false,
    message: 'Demasiados intentos fallidos de inicio de sesión. Por seguridad, intenta nuevamente en 15 minutos.',
    handler: rateLimitHandler
});

module.exports = {
    apiLimiter,
    loginLimiter
};