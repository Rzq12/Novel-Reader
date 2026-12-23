import { afterEach, expect, test } from 'vitest';
import { AiAuthError, AiModelError, AiOutputError, AiTransientError, chat, listModels } from '@/lib/ai/client';
import { translateChapter, type TranslateInput } from '@/lib/ai/translate';
import { askedNumbers, goodAnswer, startFakeAi, type FakeReply, type FakeRequest } from '../helpers/fake-ai';

const KEY = 'kunci-sangat-rahasia';
let ai: Awaited<ReturnType<typeof startFakeAi>> | undefined;
afterEach(async () => {
  await ai?.close();
  ai = undefined;
});

const input: TranslateInput = {
  title: 'The Gate',
  paragraphs: ['Gyges walked slowly toward the old gate that night.', 'He opened it.'],
  terms: [{ source: 'Gyges', target: 'Gyges', kind: 'tokoh', note: 'laki-laki' }],
  previousTail: ['Kalimat penutup bab lalu.'],
  style: 'GAYA-KHUSUS',
};
const run = async (
  reply: (req: FakeRequest, i: number) => FakeReply,
  models = ['utama', 'cadangan'],
  over: Partial<TranslateInput> = {},
) => {
  ai = await startFakeAi(reply);
  return translateChapter({ baseUrl: ai.baseUrl, apiKey: KEY, retryDelayMs: 1 }, models, { ...input, ...over });
};

test('terjemahan berhasil dengan model utama', async () => {
  const result = await run((req) => ({ text: goodAnswer(req, 'gate | gerbang | tempat |\nMerlin | Merlin | tokoh |') }));
  expect(result.model).toBe('utama');
  expect(result.title).toBe('Judul Terjemahan');
  expect(result.paragraphs).toHaveLength(2);
  expect(result.terms.map((t) => t.source)).toEqual(['gate']);
  const [req] = ai!.requests;
  expect(req).toMatchObject({ stream: true, authorization: `Bearer ${KEY}` });
  const prompt = req!.messages.map((m) => m.content).join('\n');
  for (const part of ['GAYA-KHUSUS', 'Gyges | Gyges | tokoh | laki-laki', 'Kalimat penutup bab lalu.', '[0] The Gate', '[2] He opened it.'])
    expect(prompt).toContain(part);
});

test('model utama gagal 3 kali, lalu model cadangan', async () => {
  const result = await run((req) => (req.model === 'utama' ? { text: 'Maaf.' } : { text: goodAnswer(req) }));
  expect(result.model).toBe('cadangan');
  expect(ai!.requests.map((r) => r.model)).toEqual(['utama', 'utama', 'utama', 'cadangan']);
});

test('tanpa model cadangan berhenti setelah 3 kali', async () => {
  await expect(run(() => ({ text: 'Maaf.' }), ['utama'])).rejects.toThrow(AiOutputError);
  expect(ai!.requests).toHaveLength(3);
});

test('model yang tidak dikenal langsung diganti', async () => {
  const result = await run((req) => (req.model === 'utama' ? { status: 404 } : { text: goodAnswer(req) }));
  expect(result.model).toBe('cadangan');
  expect(ai!.requests).toHaveLength(2);
});

test('semua model tidak dikenal', async () => {
  const error = await run(() => ({ status: 404 })).catch((e) => e);
  expect(error).toBeInstanceOf(AiModelError);
  expect(error.status).toBe(404);
});

test('model utama terus terganggu: diulang, lalu memakai model cadangan', async () => {
  const result = await run((req) => (req.model === 'utama' ? { status: 503 } : { text: goodAnswer(req) }));
  expect(result.model).toBe('cadangan');
  expect(ai!.requests.map((r) => r.model)).toEqual(['utama', 'utama', 'utama', 'cadangan']);
});

test('model utama diminta menunggu lama: langsung memakai model cadangan', async () => {
  await run((req) => (req.model === 'utama' ? { status: 429, headers: { 'retry-after': '3600' } } : { text: goodAnswer(req) }));
  expect(ai!.requests.map((r) => r.model)).toEqual(['utama', 'cadangan']);
});

test('model utama terganggu dan model cadangan tidak dikenal: tetap dianggap gangguan sementara', async () => {
  await expect(run((req) => ({ status: req.model === 'utama' ? 503 : 404 }))).rejects.toThrow(AiTransientError);
});

test('pembatasan server diteruskan ke worker tanpa diulang', async () => {
  const error = await run(() => ({ status: 429, headers: { 'retry-after': '90' } }), ['utama']).catch((e) => e);
  expect(error).toBeInstanceOf(AiTransientError);
  expect(error.retryAfterMs).toBe(90_000);
  expect(ai!.requests).toHaveLength(1);
});

test.each([500, 503, 524])('galat %i dianggap sementara', async (status) => {
  await expect(run(() => ({ status }))).rejects.toThrow(AiTransientError);
});

test('API key ditolak, dan pesannya tidak memuat key', async () => {
  const error = await run(() => ({ status: 401 })).catch((e) => e);
  expect(error).toBeInstanceOf(AiAuthError);
  for (const status of [400, 401, 404, 500]) {
    await ai?.close();
    const e = await run(() => ({ status })).catch((x) => x);
    expect(`${e.message} ${e.stack} ${JSON.stringify(e)}`).not.toContain(KEY);
  }
});

test('server mati dianggap gangguan sementara', async () => {
  await expect(chat({ baseUrl: 'http://127.0.0.1:1/v1', apiKey: KEY }, { model: 'x', messages: [] })).rejects.toThrow(AiTransientError);
});

test('aliran terputus di tengah dianggap gangguan sementara', async () => {
  await expect(run((req) => ({ text: goodAnswer(req), cut: true }))).rejects.toThrow(AiTransientError);
});

test('jawaban yang mencapai batas panjang dihitung gagal', async () => {
  await expect(run((req) => ({ text: goodAnswer(req), finish: 'length' }), ['utama'])).rejects.toThrow(AiOutputError);
});

test('galat di dalam aliran dibedakan menurut kodenya', async () => {
  await expect(run(() => ({ streamError: { code: 429, message: 'sibuk' } }))).rejects.toThrow(AiTransientError);
  await ai?.close();
  await expect(run(() => ({ streamError: { message: 'konten ditolak' } }), ['utama'])).rejects.toThrow(AiOutputError);
});

test('bab panjang dipecah, nomor berlanjut, dan urutannya tetap', async () => {
  const paragraphs = Array.from({ length: 9 }, (_, i) => `Paragraph ${i + 1} ${'word '.repeat(998)}`);
  const result = await run((req) => ({ text: askedNumbers(req).map((n) => `[${n}] Isi ${n} ${'kata '.repeat(900)}`).join('\n') }), ['utama'], { paragraphs });
  expect(ai!.requests.map(askedNumbers)).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8], [9]]);
  expect(result.paragraphs.map((p) => p.split(' ')[1])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  expect(ai!.requests[1]!.messages.at(-1)!.content).toContain('Isi 4 kata');
});

test('daftar model', async () => {
  ai = await startFakeAi(() => ({}), ['b', 'a']);
  expect(await listModels({ baseUrl: ai.baseUrl, apiKey: KEY })).toEqual(['a', 'b']);
});

test('jawaban yang terlalu lama dihitung sebagai percobaan gagal', async () => {
  ai = await startFakeAi(() => ({ hang: true }));
  const cfg = { baseUrl: ai.baseUrl, apiKey: KEY, timeoutMs: 50 };
  await expect(translateChapter(cfg, ['utama'], input)).rejects.toThrow(AiOutputError);
  expect(ai.requests).toHaveLength(3);
});

test('pesan galat dari server tampil sebagai kalimat, bukan JSON, dan tanpa API key', async () => {
  ai = await startFakeAi(() => ({ status: 404 }));
  const send = (apiKey: string) =>
    chat({ baseUrl: ai!.baseUrl, apiKey }, { model: 'x', messages: [] }).catch((e: Error) => e.message);
  expect(await send(KEY)).toBe('Server AI menolak model "x" (404): ditolak Bearer ***');
  expect(await send('')).toBe('Server AI menolak model "x" (404): ditolak Bearer');
});

test('jawaban selesai tanpa finish_reason, atau dengan nama lain, tetap diterima', async () => {
  for (const finish of [null, 'STOP', 'end_turn']) {
    await ai?.close();
    expect((await run((req) => ({ text: goodAnswer(req), finish }), ['utama'])).paragraphs).toHaveLength(2);
  }
});

test('AI yang diam dihentikan cepat, AI yang lambat tetapi terus menulis ditunggu', async () => {
  const text = 'kata '.repeat(1000);
  ai = await startFakeAi((_, i) => (i === 0 ? { hang: true } : { text, slow: 40 }));
  const cfg = { baseUrl: ai.baseUrl, apiKey: KEY, idleMs: 150, timeoutMs: 5000 };
  const started = Date.now();
  await expect(chat(cfg, { model: 'x', messages: [] })).rejects.toThrow('AI terlalu lama menjawab.');
  expect(Date.now() - started).toBeLessThan(2000);
  expect(await chat(cfg, { model: 'x', messages: [] })).toBe(text);
});
