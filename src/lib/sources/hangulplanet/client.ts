import robotsParser from 'robots-parser';
import type { Db } from '../../db/client';
import { getLane, stopLane, updateLane } from '../../jobs/lanes';
import { readSetting, writeSetting } from '../../settings';
import { isAllowedUrl, ORIGIN } from './url';

export const USER_AGENT = 'NovelReader/1.0 (personal reading app)';
const ROBOTS_URL = `${ORIGIN}/robots.txt`;
const ROBOTS_TTL = 24 * 3_600_000;
const GAP = 5000;
const TIMEOUT = 30_000;
const MAX_BYTES = 5_000_000;
const MAX_REDIRECTS = 3;

/** Situs menolak. Jalur sudah dihentikan sampai pemilik bertindak. */
export class SourceBlockedError extends Error {}
/** Gangguan sementara, boleh dicoba lagi nanti. */
export class SourceTransientError extends Error {}
export class SourceNotFoundError extends Error {}

export interface SourceClient {
  get(url: string): Promise<string>;
}

export interface SourceDeps {
  db: Db;
  fetch: typeof fetch;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
}

export function createSourceClient({ db, fetch, now, sleep }: SourceDeps): SourceClient {
  const block = (notice: string): never => {
    stopLane(db, 'source', notice);
    throw new SourceBlockedError(notice);
  };

  /** Satu permintaan, dengan jarak minimal dari permintaan sebelumnya. */
  async function request(url: string, gap: number): Promise<Response> {
    const wait = getLane(db, 'source').lastRequestAt + gap - now().getTime();
    if (wait > 0) await sleep(wait);
    updateLane(db, 'source', { lastRequestAt: now().getTime() });
    try {
      return await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,text/plain' },
      });
    } catch {
      throw new SourceTransientError('HangulPlanet tidak bisa dihubungi.');
    }
  }

  async function load(start: string, gap: number): Promise<{ status: number; body: string }> {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await request(url, gap);
      const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (location) {
        await res.body?.cancel();
        url = new URL(location, url).href;
        if (!isAllowedUrl(url)) throw new SourceNotFoundError('Halaman dialihkan ke alamat lain.');
        continue;
      }
      const body = await readBody(res);
      const challenged = res.headers.get('cf-mitigated') === 'challenge' || /<title>\s*Just a moment|_cf_chl_opt/i.test(body);
      if (challenged || res.status === 403 || res.status === 429)
        block('HangulPlanet menolak permintaan, jadi pengambilan dihentikan.');
      if (res.status >= 500) throw new SourceTransientError(`HangulPlanet sedang bermasalah (${res.status}).`);
      return { status: res.status, body };
    }
    throw new SourceNotFoundError('Halaman terlalu sering dialihkan.');
  }

  async function robots() {
    const age = now().getTime() - Number(readSetting(db, 'robotsFetchedAt') ?? 0);
    if (age >= ROBOTS_TTL) {
      const { status, body } = await load(ROBOTS_URL, GAP);
      writeSetting(db, 'robotsText', status === 200 ? body : '');
      writeSetting(db, 'robotsFetchedAt', String(now().getTime()));
    }
    return robotsParser(ROBOTS_URL, readSetting(db, 'robotsText') ?? '');
  }

  return {
    async get(url) {
      if (!isAllowedUrl(url)) throw new SourceNotFoundError('Alamat ini di luar sumber yang diizinkan.');
      const rules = await robots();
      if (rules.isAllowed(url, USER_AGENT) === false)
        block('HangulPlanet tidak mengizinkan halaman ini diambil otomatis (robots.txt).');
      const gap = Math.max(GAP, (rules.getCrawlDelay(USER_AGENT) ?? 0) * 1000);
      const { status, body } = await load(url, gap);
      if (status !== 200) throw new SourceNotFoundError(`Halaman tidak ditemukan di HangulPlanet (${status}).`);
      return body;
    },
  };
}

async function readBody(res: Response): Promise<string> {
  if (!res.body) return '';
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  const reader = res.body.getReader();
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new SourceNotFoundError('Halaman lebih besar dari 5 MB.');
      }
      text += decoder.decode(part.value, { stream: true });
    }
  } catch (error) {
    if (error instanceof SourceNotFoundError) throw error;
    throw new SourceTransientError('Koneksi ke HangulPlanet terputus.');
  }
  return text + decoder.decode();
}
