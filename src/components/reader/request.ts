/** Permintaan ke API sendiri. Kalau sesi habis, pembaca diarahkan ke halaman login. */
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

const MAX_WAIT = 3000;
let sending: Promise<unknown> = Promise.resolve();

export function sendProgress(chapterId: number, paragraph: number, finished: boolean): void {
  // Posisi berikutnya akan dikirim lagi, jadi kegagalan di sini tidak perlu mengganggu bacaan.
  sending = request('/api/progress', { chapterId, paragraph, finished }).catch(() => undefined);
}

/** Menunggu kiriman posisi terakhir, supaya posisi bab lama tidak menimpa bab yang baru dibuka. */
export const progressSent = (): Promise<unknown> =>
  Promise.race([sending, new Promise((done) => setTimeout(done, MAX_WAIT))]);
