/** Permintaan ke API sendiri. Kalau sesi habis, pemilik diarahkan ke halaman login. */
export async function request<T>(url: string, body?: unknown, method: 'GET' | 'POST' = 'POST'): Promise<T> {
  const res = await fetch(url, {
    method,
    // Tetap terkirim walau halamannya sedang ditutup.
    keepalive: method === 'POST',
    ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (res.status === 401) window.location.assign('/login');
  if (!res.ok) throw new Error(`Permintaan gagal (${res.status})`);
  return (await res.json()) as T;
}
