import type { Db } from './db/client';
import { getLane } from './jobs/lanes';
import { getSettings } from './settings';

export interface Notice {
  text: string;
  /** Tindakan yang bisa dilakukan pemilik. Kosong kalau akan pulih sendiri. */
  action?: 'settings' | 'resume_source';
}

/** Hal yang menahan pengambilan atau terjemahan saat ini. */
export function getNotices(db: Db, now: Date): Notice[] {
  const notices: Notice[] = [];
  const source = getLane(db, 'source');
  const ai = getLane(db, 'ai');
  const { hasApiKey, mainModel } = getSettings(db);
  const waiting = (lane: typeof ai) => lane.notice && lane.pausedUntil > now.getTime();

  if (source.needsAction) notices.push({ text: source.notice ?? 'Pengambilan bab dihentikan.', action: 'resume_source' });
  else if (waiting(source)) notices.push({ text: `${source.notice} Dicoba lagi otomatis.` });

  if (!hasApiKey) notices.push({ text: 'API key belum diisi, jadi bab belum bisa diterjemahkan.', action: 'settings' });
  else if (!mainModel) notices.push({ text: 'Model AI belum dipilih, jadi bab belum bisa diterjemahkan.', action: 'settings' });
  else if (ai.needsAction) notices.push({ text: `${ai.notice} Terjemahan dihentikan dulu.`, action: 'settings' });
  else if (waiting(ai)) notices.push({ text: `${ai.notice} Dicoba lagi otomatis.` });
  return notices;
}
