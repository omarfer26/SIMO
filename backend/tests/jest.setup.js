require('dotenv').config();

process.env.NODE_ENV = 'test';
process.env.REPORTES_PRECALENTAR = 'false';
process.env.RATE_LIMIT_MAX = process.env.RATE_LIMIT_MAX || '1000';
process.env.LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX || '100';
