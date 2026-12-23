/** Tinggi header yang menempel di atas, ditambah sedikit jarak. */
const EDGE = 56;

const paragraphs = () => [...document.querySelectorAll<HTMLElement>('[data-p]')];

export interface Place {
  index: number;
  /** Jarak paragraf dari batas bawah header. */
  offset: number;
}

/** Paragraf paling atas yang masih terlihat. */
export function currentPlace(): Place | null {
  for (const el of paragraphs()) {
    const { top, bottom } = el.getBoundingClientRect();
    if (bottom > EDGE) return { index: Number(el.dataset.p), offset: top - EDGE };
  }
  return null;
}

export function goTo({ index, offset }: Place): void {
  const el = document.querySelector<HTMLElement>(`[data-p="${index}"]`);
  if (el) window.scrollBy(0, el.getBoundingClientRect().top - EDGE - offset);
}
