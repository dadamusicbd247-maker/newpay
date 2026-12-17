export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export function getToken(role: 'merchant' | 'admin' = 'merchant'): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(role === 'admin' ? 'sp_admin_token' : 'sp_merchant_token');
}

export function setToken(token: string, role: 'merchant' | 'admin' = 'merchant') {
  if (typeof window === 'undefined') return;
  localStorage.setItem(role === 'admin' ? 'sp_admin_token' : 'sp_merchant_token', token);
}

export function clearToken(role: 'merchant' | 'admin' = 'merchant') {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(role === 'admin' ? 'sp_admin_token' : 'sp_merchant_token');
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { authRole?: 'merchant' | 'admin' } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (options.authRole) {
    const token = getToken(options.authRole);
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}
