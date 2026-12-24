import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client';
import { contentSources, novels, type Lane } from '../db/schema';
import { canTranslate, canUseContent } from '../rights';
import { getSettings } from '../settings';
import { enqueue } from './queue';
import { usedToday } from './quota';

/** Di belakang bab yang dibuka admin dan bab yang disiapkan di depannya. */
const BACKLOG = 3;
/** Bagian batas harian yang disisakan untuk bab yang dibuka admin. */
const RESERVED = 0.1;
const DAY = 86_400_000;
/** Kegagalan beruntun di satu novel sebelum dihentikan sehari, supaya satu gangguan tidak menggagalkan semua babnya. */
const MAX_FAILURES = 3;

/**
 * Dipanggil saat satu jalur menganggur, supaya semua bab akhirnya diambil dan diterjemahkan tanpa dibuka.
 * Hanya satu pekerjaan yang ditambahkan tiap kali, jadi urutannya selalu mengikuti posisi baca terbaru dan
 * antrean tidak penuh. false kalau tidak ada yang perlu ditambahkan.
 */
export function queueBacklog(db: Db, lane: Lane, now: Date): boolean {
  const { autoAll, dailyLimit } = getSettings(db);
  if (!autoAll || busy(db, lane)) return false;
  if (lane === 'ai') {
    if (usedToday(db, now) >= dailyLimit - Math.floor(dailyLimit * RESERVED)) return false;
    const translating = works(db).filter((work) => canTranslate(work) && !failing(db, 'translate_chapter', work.id, now));
    const targetId = nextChapter(db, translating, sql`c.paragraphs_src is not null and c.paragraphs_id is null and c.translate_error is null`);
    if (targetId === null) return false;
    enqueue(db, { type: 'translate_chapter', targetId, priority: BACKLOG }, now);
    return true;
  }
  const sourced = works(db).filter((work) => work.automatic && work.enabled && canUseContent(work));
  const fetching = sourced.filter((work) => !failing(db, 'fetch_chapter', work.id, now));
  const targetId = nextChapter(db, fetching, sql`c.url is not null and c.paragraphs_src is null and c.fetch_error is null`);
  if (targetId !== null) {
    enqueue(db, { type: 'fetch_chapter', targetId, priority: BACKLOG }, now);
    return true;
  }
  const stale = sourced.find((work) => work.sourceUrl !== null && (work.lastCheckedAt ?? 0) <= now.getTime() - DAY);
  if (!stale) return false;
  enqueue(db, { type: 'refresh_novel', targetId: stale.id, priority: BACKLOG }, now);
  return true;
}

const works = (db: Db) =>
  db
    .select({
      id: novels.id,
      rights: novels.rights,
      allowTranslation: novels.allowTranslation,
      language: novels.language,
      sourceUrl: novels.sourceUrl,
      lastCheckedAt: novels.lastCheckedAt,
      automatic: contentSources.automatic,
      enabled: contentSources.enabled,
    })
    .from(novels)
    .leftJoin(contentSources, eq(contentSources.id, novels.sourceId))
    .where(and(eq(novels.kind, 'novel'), isNull(novels.deletedAt)))
    .all();

/** Masih ada pekerjaan yang jalan, siap jalan, atau ditunda. Terjemahan yang menunggu teksnya tidak dihitung. */
const busy = (db: Db, lane: Lane): boolean =>
  db.get(sql`select 1 from jobs j left join chapters c on c.id = j.target_id
    where j.lane = ${lane} and j.status in ('queued', 'running') and (j.type <> 'translate_chapter' or c.paragraphs_src is not null)
    limit 1`) !== undefined;

/** Terjemahan yang gagal karena teksnya tidak terambil bukan salah AI, jadi tidak dihitung. */
function failing(db: Db, type: 'fetch_chapter' | 'translate_chapter', novelId: number, now: Date): boolean {
  const last = db.all<{ status: string }>(sql`select j.status from jobs j join chapters c on c.id = j.target_id
    where j.type = ${type} and c.novel_id = ${novelId} and j.status in ('done', 'failed') and j.created_at > ${now.getTime() - DAY}
      and (j.type = 'fetch_chapter' or c.paragraphs_src is not null)
    order by j.id desc limit ${MAX_FAILURES}`);
  return last.length === MAX_FAILURES && last.every((job) => job.status === 'failed');
}

/** Bab pertama yang belum lengkap: dari posisi baca ke depan, lalu yang terlewat di belakangnya. */
function nextChapter(db: Db, from: { id: number }[], missing: SQL): number | null {
  if (from.length === 0) return null;
  const row = db.get<{ id: number }>(sql`select c.id from chapters c join novels n on n.id = c.novel_id
    left join (select novel_id, chapter_id, max(updated_at) at from reading_progress group by novel_id) p on p.novel_id = n.id
    left join chapters rc on rc.id = p.chapter_id
    where n.id in ${from.map((work) => work.id)} and ${missing}
    order by coalesce(p.at, n.created_at) desc, n.id, c.number < coalesce(rc.number, 0), c.number
    limit 1`);
  return row?.id ?? null;
}
