import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

let csrfToken = null;
let csrfPromise = null;
let serverDownCallback = null;

export function clearCsrfToken() {
  csrfToken = null;
}

export function setServerDownHandler(handler) {
  serverDownCallback = handler;
}

export async function initCsrfToken(forceRefresh = false) {
  if (csrfToken && !forceRefresh) {
    return csrfToken;
  }
  if (!csrfPromise || forceRefresh) {
    csrfPromise = api
      .get('/csrf-token')
      .then((res) => {
        csrfToken = res?.csrf_token || null;
        return csrfToken;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    if (!csrfToken) {
      await initCsrfToken();
    }
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const status = error.response?.status;
    const data = error.response?.data;
    const isJsonObject = data && typeof data === 'object';
    const msg = String(isJsonObject ? data.message || '' : '');

    // Silent auth check: 401 on /auth/me means logged out, not an application failure
    if (status === 401 && error.config?.silent401) {
      return { ok: false, authenticated: false, user: null };
    }

    // Refetch CSRF token once and retry if Flask rejects a stale/missing CSRF token
    if (status === 403 && msg.includes('Security token') && error.config && !error.config._csrfRetried) {
      error.config._csrfRetried = true;
      csrfToken = null;
      await initCsrfToken(true);
      if (csrfToken) {
        error.config.headers['X-CSRF-Token'] = csrfToken;
      }
      return api.request(error.config);
    }

    // Treat connection failure or proxy/gateway 500/502/503/504 non-JSON errors as server unreachable
    const isServerUnreachable =
      !error.response ||
      (!isJsonObject && [500, 502, 503, 504].includes(status));

    if (isServerUnreachable) {
      if (error.config?.notifyOnServerDown && typeof serverDownCallback === 'function') {
        serverDownCallback('Cannot reach the server. Please try again.');
      }
      return Promise.reject({
        message: 'Cannot reach the server. Please try again.',
        status: status || 0,
        isNetworkError: true,
      });
    }

    const payload = isJsonObject
      ? { ...data, status }
      : { message: error.message || 'Something went wrong. Please try again.', status };
    return Promise.reject(payload);
  }
);

export default api;
