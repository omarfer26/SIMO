const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const pool = require('../../db');
const JWT = require('../config/jwt');

const router = express.Router();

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
    httpOnly: true, // Bloquea el acceso desde document.cookie (mitiga ataques XSS)
    secure: isProduction, // Exige HTTPS en producción; permite HTTP en localhost
    sameSite: isProduction ? 'none' : 'lax', // 'none' permite envío cross-domain (ej. Vercel -> Render)
    path: '/'
};

// =====================================================================
// POST /api/auth/login - Iniciar sesión y emitir cookie HttpOnly
// =====================================================================
router.post('/login', async (req, res, next) => {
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
            WHERE u.correo = $1
        `;
        const { rows } = await pool.query(userQuery, [correo]);

        // CU-01 E-03: mismo mensaje si falla el correo o la contraseña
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

        // jwtid único para evitar colisiones si el mismo usuario inicia sesión en el mismo segundo
        const token = jwt.sign(tokenPayload, JWT.SECRETO, {
            expiresIn: JWT.EXPIRACION,
            jwtid: randomUUID()
        });

        await pool.query(
            'UPDATE usuarios SET ultimo_acceso = now() WHERE id_usuario = $1',
            [usuario.id_usuario]
        );

        // Enviar el JWT en una cookie HttpOnly en lugar de exponerlo en el JSON
        res.cookie('token', token, {
            ...baseCookieOptions,
            maxAge: calcularMaxAgeMs(JWT.EXPIRACION)
        });

        res.status(200).json({
            message: "Autenticación exitosa",
            token: token,
            user: {
                id: usuario.id_usuario,
                email: usuario.correo,
                nombre_completo: usuario.nombre_completo,
                rol: usuario.rol
            }
        });
    } catch (error) {
        next(error);
    }
});

// =====================================================================
// POST /api/auth/logout - Cerrar sesión, limpiar cookie e invalidar token
// =====================================================================
router.post('/logout', async (req, res, next) => {
    try {
        // Priorizar la cookie HttpOnly; mantener respaldo por cabecera Authorization si existiera
        const authHeader = req.headers['authorization'];
        const headerToken = authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.split(' ')[1]
            : null;
        const token = req.cookies?.token || headerToken;

        // Limpiar siempre la cookie en el navegador del cliente
        res.clearCookie('token', baseCookieOptions);

        if (!token) {
            return res.status(400).json({
                error: "Bad Request",
                message: "No se proporcionó un token de sesión activo."
            });
        }

        try {
            await pool.query('INSERT INTO jwt_blacklist (token) VALUES ($1)', [token]);
        } catch (dbError) {
            // Ignorar error 23505 si el token ya estaba registrado en la lista negra
            if (dbError.code !== '23505') {
                throw dbError;
            }
        }

        res.status(200).json({
            message: "Cierre de sesión exitoso. El token ha sido invalidado."
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;