import { AiModelError, AiOutputError, chat, type AiConfig } from './client';
import { buildMessages } from './prompt';
import { checkAgainstSource, chunk, parseResponse, type TermDraft } from './response';

export interface TranslateInput {
  title: string;
  paragraphs: string[];
  terms: TermDraft[];
  previousTail: string[];
  style: string;
}
export interface Translation {
  title: string;
  paragraphs: string[];
  terms: TermDraft[];
  model: string;
}

/** Percobaan per model untuk satu bagian bab. */
const ATTEMPTS = 3;
export const TAIL = 3;

/**
 * Menerjemahkan satu bab. Hasil yang tidak lengkap diulang, lalu pindah ke model berikutnya.
 * Gangguan sementara dan penolakan API key diteruskan ke pemanggil.
 */
export async function translateChapter(
  cfg: AiConfig,
  models: string[],
  input: TranslateInput,
  signal?: AbortSignal,
): Promise<Translation> {
  const result: Translation = { title: '', paragraphs: [], terms: [], model: models[0] ?? '' };
  let remaining = models;

  for (const part of chunk(input.paragraphs)) {
    const items = part.items.map((text, i): [number, string] => [part.from + i, text]);
    if (part.from === 1) items.unshift([0, input.title]);
    const text = items.map(([, t]) => t).join('\n').toLowerCase();
    const known = [...input.terms, ...result.terms];
    const messages = buildMessages({
      items,
      style: input.style,
      terms: known.filter((t) => text.includes(t.source.toLowerCase())),
      previousTail: part.from === 1 ? input.previousTail : result.paragraphs.slice(-TAIL),
    });

    const done = await firstGood(remaining, async (model) => {
      const { byNumber, terms } = parseResponse(await chat(cfg, { model, messages, signal }), items.map(([n]) => n));
      const out = part.items.map((_, i) => byNumber.get(part.from + i)!);
      checkAgainstSource(part.items, out);
      return { title: byNumber.get(0), out, terms };
    });
    remaining = remaining.slice(remaining.indexOf(done.model));
    result.model = done.model;
    result.title ||= done.value.title ?? '';
    result.paragraphs.push(...done.value.out);
    const seen = new Set(known.map((t) => t.source.toLowerCase()));
    for (const term of done.value.terms) {
      const key = term.source.toLowerCase();
      if (seen.has(key) || !text.includes(key)) continue;
      seen.add(key);
      result.terms.push(term);
    }
  }
  return result;
}

async function firstGood<T>(
  models: string[],
  attempt: (model: string) => Promise<T>,
): Promise<{ model: string; value: T }> {
  let last: Error = new AiOutputError('Belum ada model yang dipilih.');
  for (const model of models)
    for (let i = 0; i < ATTEMPTS; i++) {
      try {
        return { model, value: await attempt(model) };
      } catch (error) {
        if (error instanceof AiModelError) {
          // Galat isi dari model lain lebih berguna daripada "model tidak dikenal".
          if (!(last instanceof AiOutputError) || models[0] === model) last = error;
          break;
        }
        if (!(error instanceof AiOutputError)) throw error;
        last = error;
      }
    }
  throw last;
}
