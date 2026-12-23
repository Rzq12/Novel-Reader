/** Jarak antara bilah atas dan paragraf yang dianggap sedang dibaca. */
const GAP = 8;
/** Tinggi bilah sebelum bisa diukur. */
const BAR = 48;

const edge = () => (document.querySelector<HTMLElement>('[data-bar]')?.offsetHeight || BAR) + GAP;
const parts = () => [...document.querySelectorAll<HTMLElement>('[data-p]')];

export interface Place {
  /** Nomor paragraf, atau nomor halaman komik, mulai dari 0. */
  index: number;
  /** Jarak paragraf dari batas bawah bilah atas. */
  offset: number;
}

/** Paragraf paling atas yang masih terlihat. */
export function currentPlace(): Place | null {
  const top = edge();
  for (const el of parts()) {
    const box = el.getBoundingClientRect();
    if (box.bottom > top) return { index: Number(el.dataset.p), offset: box.top - top };
  }
  return null;
}

/** Akhir isi bab sudah masuk layar. */
export function reachedEnd(): boolean {
  const last = parts().at(-1);
  return last !== undefined && last.getBoundingClientRect().bottom <= window.innerHeight;
}

export function goTo({ index, offset }: Place): void {
  const el = document.querySelector<HTMLElement>(`[data-p="${index}"]`);
  if (el) window.scrollBy(0, el.getBoundingClientRect().top - edge() - offset);
}

/** Posisi dari tautan penanda, misalnya `#p12`. */
export function linkedPlace(): number | null {
  const match = /^#p(\d+)$/.exec(window.location.hash);
  return match ? Number(match[1]) : null;
}
