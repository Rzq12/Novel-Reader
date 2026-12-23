import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface FakeRequest {
  model: string;
  stream: boolean;
  messages: { role: string; content: string }[];
  authorization: string | undefined;
}
export interface FakeReply {
  status?: number;
  headers?: Record<string, string>;
  text?: string;
  /** null: tanpa finish_reason, seperti sebagian perantara AI. */
  finish?: string | null;
  /** Jeda sebelum tiap potongan, dalam milidetik. */
  slow?: number;
  /** Putus sambungan setelah mengirim teks. */
  cut?: boolean;
  /** Tidak pernah menjawab. */
  hang?: boolean;
  /** Galat yang dikirim di dalam aliran, seperti sebagian perantara AI. */
  streamError?: Record<string, unknown>;
}

/** Server tiruan yang OpenAI-compatible. */
export async function startFakeAi(reply: (req: FakeRequest, index: number) => FakeReply | Promise<FakeReply>, models = ['model-a', 'model-b']) {
  const requests: FakeRequest[] = [];
  const server = createServer(async (req, res) => {
    if (req.url === '/v1/models') return void res.end(JSON.stringify({ data: models.map((id) => ({ id })) }));
    const body = { ...JSON.parse(await read(req)), authorization: req.headers.authorization } as FakeRequest;
    const r = await reply(body, requests.push(body) - 1);
    if (r.status && r.status >= 400) {
      res.writeHead(r.status, r.headers);
      return void res.end(JSON.stringify({ error: { message: `ditolak ${req.headers.authorization}` } }));
    }
    if (r.hang) return;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (data: unknown) => res.write(`data: ${JSON.stringify(data)}\n\n`);
    const text = r.text ?? '';
    for (let i = 0; i < text.length; i += 700) {
      if (r.slow) await new Promise((done) => setTimeout(done, r.slow));
      send({ choices: [{ delta: { content: text.slice(i, i + 700) } }] });
    }
    if (r.streamError) send({ error: r.streamError });
    if (r.cut) return void setTimeout(() => res.destroy(), 20);
    if (r.finish !== null) send({ choices: [{ delta: {}, finish_reason: r.finish ?? 'stop' }] });
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
    requests,
    close: () => new Promise((done) => (server.closeAllConnections(), server.close(done))),
  };
}

async function read(req: IncomingMessage): Promise<string> {
  let body = '';
  for await (const part of req) body += part;
  return body;
}

/** Nomor paragraf yang diminta di dalam prompt. */
export const askedNumbers = (req: FakeRequest): number[] =>
  [...req.messages.at(-1)!.content.split('<<<TEKS')[1]!.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]));

/** Jawaban lengkap berbahasa Indonesia. Untuk naskah berparagraf panjang, `words` perlu dinaikkan supaya tidak dianggap terlalu ringkas. */
export const goodAnswer = (req: FakeRequest, terms = '', words = 12): string =>
  [
    ...askedNumbers(req).map((n) => `[${n}] ${n === 0 ? 'Judul Terjemahan' : `Terjemahan paragraf ${n} ${'kalimat '.repeat(words)}`}`),
    '===ISTILAH===',
    terms,
  ].join('\n');
