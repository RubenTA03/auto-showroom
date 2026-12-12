// Store that talks to the real Express API. The session cookie is httpOnly, so this code never sees it:
// the browser attaches it automatically to same-origin requests.
import { ApiError } from './errors.js';

function query(params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
}

export function createRemoteStore({ base = 'api/' } = {}) {
  async function request(method, path, body) {
    let res;
    try {
      res = await fetch(base + path, {
        method,
        credentials: 'same-origin',
        headers: body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'NETWORK', 'Network error');
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const e = data?.error ?? {};
      throw new ApiError(res.status, e.code ?? 'INTERNAL', e.message ?? res.statusText, e.details);
    }
    return data;
  }
  const get = (p, params) => request('GET', p + query(params));

  return {
    mode: 'remote',
    me: async () => (await get('auth/session')).user ?? null,
    login: async (input) => (await request('POST', 'auth/login', input)).user,
    register: async (input) => (await request('POST', 'auth/register', input)).user,
    logout: () => request('POST', 'auth/logout', {}),
    changePassword: (input) => request('POST', 'auth/me/password', input),

    quote: (config) => request('POST', 'quote', config),
    myOrders: async (params) => (await get('orders', params)).items,
    getOrder: async (id) => (await get(`orders/${encodeURIComponent(id)}`)).order,
    tracking: (id) => get(`orders/${encodeURIComponent(id)}/tracking`),
    createOrder: async (input) => (await request('POST', 'orders', input)).order,
    cancelOrder: async (id) => (await request('POST', `orders/${encodeURIComponent(id)}/cancel`, {})).order,

    adminOrders: async (params) => (await get('admin/orders', params)).items,
    adminAction: async (id, action) => (await request('POST', `admin/orders/${encodeURIComponent(id)}/${encodeURIComponent(action)}`, {})).order,
  };
}
