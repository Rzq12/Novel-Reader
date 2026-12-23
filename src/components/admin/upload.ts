/** Mengirim satu berkas apa adanya. Pesan galat dari server diteruskan ke pengguna. */
export async function sendFile<T>(url: string, body: Blob): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body });
  } catch {
    throw new Error('Server tidak menjawab. Periksa koneksi, lalu coba lagi.');
  }
  if (res.status === 401) window.location.assign('/login');
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? `Unggahan gagal (${res.status}).`);
  return data;
}

/** Urutan alami, supaya "2.jpg" tampil sebelum "10.jpg". */
export const byName = new Intl.Collator('id', { numeric: true, sensitivity: 'base' }).compare;
