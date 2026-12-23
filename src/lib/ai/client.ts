/** Gangguan sementara: jaringan, pembatasan, atau server sedang bermasalah. */
export class AiTransientError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}
/** API key ditolak. */
export class AiAuthError extends Error {}
/** Model atau permintaan ditolak. 404 berarti nama modelnya salah. */
export class AiModelError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
/** AI menjawab, tetapi hasilnya tidak bisa dipakai. */
export class AiOutputError extends Error {}

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
}
export interface Message {
  role: 'system' | 'user';
  content: string;
}

const TIMEOUT = 5 * 60_000;

const headers = ({ apiKey }: AiConfig) => ({ authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' });
const endpoint = ({ baseUrl }: AiConfig, path: string) => `${baseUrl.replace(/\/+$/, '')}${path}`;

/**
 * Mengirim satu permintaan dan mengembalikan jawaban utuh.
 * Memakai aliran supaya sambungan lewat Cloudflare tidak diputus saat jawabannya lama.
 */
export async function chat(
  cfg: AiConfig,
  req: { model: string; messages: Message[]; signal?: AbortSignal },
): Promise<string> {
  const timeout = AbortSignal.timeout(cfg.timeoutMs ?? TIMEOUT);
  try {
    return await complete(cfg, req, req.signal ? AbortSignal.any([req.signal, timeout]) : timeout);
  } catch (error) {
    // Dihitung sebagai percobaan gagal, supaya satu bab tidak menahan antrean selamanya.
    if (timeout.aborted) throw new AiOutputError('AI terlalu lama menjawab.');
    throw error;
  }
}

async function complete(
  cfg: AiConfig,
  req: { model: string; messages: Message[] },
  signal: AbortSignal,
): Promise<string> {
  const res = await send(cfg, '/chat/completions', {
    method: 'POST',
    signal,
    body: JSON.stringify({ model: req.model, messages: req.messages, stream: true }),
  });
  if (!res.ok) throw await httpError(cfg, res, req.model);

  let text = '';
  let finish: string | null = null;
  const take = (data: Chunk) => {
    if (data.error) throw streamError(cfg, data.error);
    const choice = data.choices?.[0];
    text += choice?.delta?.content ?? choice?.message?.content ?? '';
    finish = choice?.finish_reason ?? finish;
  };
  try {
    if (res.headers.get('content-type')?.includes('application/json')) take((await res.json()) as Chunk);
    else for await (const data of events(res)) take(data);
  } catch (error) {
    if (error instanceof AiOutputError || error instanceof AiTransientError) throw error;
    throw new AiTransientError('Sambungan ke server AI terputus.');
  }
  if (!finish) throw new AiTransientError('Jawaban AI terputus sebelum selesai.');
  if (finish !== 'stop') throw new AiOutputError(`Jawaban AI tidak lengkap (${finish}).`);
  return text;
}

export async function listModels(cfg: AiConfig): Promise<string[]> {
  const res = await send(cfg, '/models', { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw await httpError(cfg, res, '');
  const body = (await res.json().catch(() => null)) as { data?: { id?: unknown }[] } | null;
  return (body?.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === 'string')
    .sort();
}

interface Chunk {
  error?: { message?: unknown; code?: unknown; status?: unknown } | string;
  choices?: { delta?: { content?: string | null }; message?: { content?: string | null }; finish_reason?: string | null }[];
}

async function send(cfg: AiConfig, path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(endpoint(cfg, path), { ...init, headers: headers(cfg) });
  } catch {
    throw new AiTransientError('Server AI tidak bisa dihubungi.');
  }
}

async function* events(res: Response): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const part of res.body!) {
    buffer += decoder.decode(part, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (data && data !== '[DONE]') yield JSON.parse(data) as Chunk;
    }
  }
}

/** Pesan dari server, dipendekkan dan tanpa API key. */
const clean = (cfg: AiConfig, message: unknown): string =>
  (cfg.apiKey ? String(message ?? '').replaceAll(cfg.apiKey, '***') : String(message ?? '')).replace(/\s+/g, ' ').trim().slice(0, 200);

/** Isi `error.message` kalau jawabannya JSON seperti OpenAI, selain itu teks apa adanya. */
function errorText(body: string): string {
  try {
    const { error } = JSON.parse(body) as { error?: { message?: unknown } | string };
    const message = typeof error === 'string' ? error : error?.message;
    return typeof message === 'string' ? message : body;
  } catch {
    return body;
  }
}

async function httpError(cfg: AiConfig, res: Response, model: string): Promise<Error> {
  const body = await res.text().catch(() => '');
  const { status } = res;
  if (status === 401 || status === 403) return new AiAuthError('API key ditolak oleh server AI.');
  if (status === 429 || status >= 500) {
    const seconds = Number(res.headers.get('retry-after'));
    return new AiTransientError(`Server AI sedang sibuk (${status}).`, seconds > 0 ? seconds * 1000 : undefined);
  }
  return new AiModelError(`Server AI menolak model "${model}" (${status}): ${clean(cfg, errorText(body))}`, status);
}

function streamError(cfg: AiConfig, error: NonNullable<Chunk['error']>): Error {
  const detail = typeof error === 'string' ? { message: error } : error;
  const code = Number('code' in detail ? detail.code : NaN) || Number('status' in detail ? detail.status : NaN);
  const message = `Server AI mengirim galat: ${clean(cfg, detail.message)}`;
  return code === 429 || code >= 500 ? new AiTransientError(message) : new AiOutputError(message);
}
