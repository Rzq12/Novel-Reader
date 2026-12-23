import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { writeTx, type Db } from './db/client';
import { glossaryTerms, novels, type TermKind } from './db/schema';

const KINDS: readonly string[] = ['tokoh', 'tempat', 'jurus', 'lainnya'] satisfies TermKind[];

export const listGlossary = (db: Db, novelId: number) =>
  db
    .select()
    .from(glossaryTerms)
    .where(eq(glossaryTerms.novelId, novelId))
    .orderBy(asc(glossaryTerms.kind), sql`${glossaryTerms.source} collate nocase`)
    .all();

/** Menambah istilah, atau mengubahnya kalau `id` diisi. Istilah dari manusia dikunci supaya tidak diganti AI. */
export function putTerm(
  db: Db,
  novelId: number,
  id: number | null,
  input: { source: string; target: string; kind: string },
): { ok: true } | { error: string } {
  const [source, target] = [input.source, input.target].map((v) => v.replace(/\s+/g, ' ').trim().slice(0, 120));
  if (!source || !target) return { error: 'Istilah asli dan terjemahannya harus diisi.' };
  const values = { source, target, kind: (KINDS.includes(input.kind) ? input.kind : 'lainnya') as TermKind, locked: true };
  return writeTx(db, (): { ok: true } | { error: string } => {
    if (!db.select({ id: novels.id }).from(novels).where(eq(novels.id, novelId)).get()) return { error: 'Karya tidak ditemukan.' };
    const same = db
      .select({ id: glossaryTerms.id })
      .from(glossaryTerms)
      .where(
        and(
          eq(glossaryTerms.novelId, novelId),
          sql`lower(${glossaryTerms.source}) = lower(${source})`,
          id === null ? undefined : ne(glossaryTerms.id, id),
        ),
      )
      .get();
    if (same) return { error: `“${source}” sudah ada di daftar.` };
    if (id === null) db.insert(glossaryTerms).values({ ...values, novelId }).run();
    else db.update(glossaryTerms).set(values).where(and(eq(glossaryTerms.id, id), eq(glossaryTerms.novelId, novelId))).run();
    return { ok: true };
  });
}

export const dropTerm = (db: Db, novelId: number, id: number): void =>
  void db.delete(glossaryTerms).where(and(eq(glossaryTerms.id, id), eq(glossaryTerms.novelId, novelId))).run();
