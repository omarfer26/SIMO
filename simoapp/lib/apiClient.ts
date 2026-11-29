import axios, { type InternalAxiosRequestConfig } from 'axios';
import { API_URL } from './apiUrl';
import { cerrarSesion, haySesion, leerToken } from './auth/sesion';
import { notificarSesionExpirada, suscribirSesionRecuperada } from './auth/gestorExpiracion';

// Cola de peticiones pendientes mientras el usuario se re-autentica en el modal
let reintentosPendientes: Array<() => void> = [];

if (typeof window !== 'undefined') {
  suscribirSesionRecuperada(() => {
    if (haySesion()) {
      reintentosPendientes.forEach((cb) => cb());
    }
    reintentosPendientes = [];
  });
}

// (Camilo, 2026-11-29) — API_URL decide si se llama directo a la API o por
// /api (ver lib/apiUrl.ts). withCredentials hace falta en la llamada directa:
// otro puerto es otro origen, y sin esto no se guarda ni se envía la cookie.
const apiClient = axios.create({
  withCredentials: true,
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor de solicitudes: adjunta el token si lo hay (solo con el mock;
// con la API real viaja en la cookie HttpOnly)
apiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = leerToken();
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor de respuestas para manejar expiración pasiva de sesión (401)
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const configOriginal = error.config as InternalAxiosRequestConfig & { _reintentado?: boolean };
    const esLogin = configOriginal?.url?.includes('/auth/login');

    // 401 indica token expirado o inválido (excluyendo el propio endpoint de login)
    if (!esLogin && error.response && error.response.status === 401) {
      if (typeof window !== 'undefined') {
        // Notificar al modal de expiración pasiva sin destruir la pantalla actual
        notificarSesionExpirada();

        // Encolar la petición fallida para reintentarla apenas el usuario reingrese contraseña
        if (!configOriginal._reintentado) {
          configOriginal._reintentado = true;
          return new Promise((resolve, reject) => {
            // La cookie nueva viaja sola: basta con repetir la petición
            reintentosPendientes.push(() => {
              resolve(apiClient(configOriginal));
            });
          });
        }
      }
    }

    // 403: Prohibido por rol insuficiente
    if (!esLogin && error.response && error.response.status === 403) {
      if (typeof window !== 'undefined') {
        cerrarSesion();
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
