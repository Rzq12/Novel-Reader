import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { AutoRefresh } from '@/components/auto-refresh';
import { Notices } from '@/components/notices';
import { requireSession } from '@/lib/auth/guard';
import { getDb } from '@/lib/db/client';
import { getModelTest, type ModelTestView } from '@/lib/model-test';
import { getSettings } from '@/lib/settings';
import { renderInline } from '@/lib/text/inline';
import { chooseModel } from '../actions';

export const metadata: Metadata = { title: 'Hasil perbandingan' };

const FIRST = 25;
type Result = ModelTestView['results'][number];

const describe = ({ paragraphs, error, durationMs, deferred }: Result): string => {
  if (error) return `Gagal. ${error}`;
  if (paragraphs) return durationMs === null ? 'Selesai.' : `Selesai dalam ${Math.round(durationMs / 1000)} detik.`;
  return deferred ? 'Batas harian tercapai, lanjut pukul 00.00 WIB.' : 'Sedang dikerjakan.';
};

export default async function ModelTestResultPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const db = getDb();
  const test = getModelTest(db, Number((await params).id), new Date());
  if (!test) notFound();
  const { mainModel } = getSettings(db);
  const ready = test.results.filter((r) => r.paragraphs);
  return (
    <div data-hue={test.hue}>
      <AppHeader current={null} wide />
      <main className="pb-24 pt-4">
        <Notices />
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <h1 className="font-display text-5xl font-extrabold leading-none">Hasil perbandingan</h1>
          <p className="mt-4">
            {test.novelTitle}, bab {test.number}: {test.titleSrc}
          </p>
          <Link href="/pengaturan/uji" className="link">
            Bandingkan lagi
          </Link>

          <ul className="mt-6 max-w-3xl">
            {test.results.map((result) => (
              <li key={result.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-surface py-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-bold">{result.model}</h2>
                  <p role="status" className="break-words text-muted">
                    {describe(result)}
                  </p>
                </div>
                {result.model === mainModel ? (
                  <p className="font-semibold">Model utama saat ini</p>
                ) : (
                  result.paragraphs && (
                    <form action={chooseModel}>
                      <input type="hidden" name="model" value={result.model} />
                      <button type="submit" aria-label={`Pakai model ini: ${result.model}`} className="btn">
                        Pakai model ini
                      </button>
                    </form>
                  )
                )}
              </li>
            ))}
          </ul>

          {ready.length > 0 && (
            <section aria-labelledby="per-paragraf" className="mt-12">
              <h2 id="per-paragraf" className="font-display text-3xl font-bold">
                Per paragraf
              </h2>
              <Rows source={test.source} results={ready} from={0} to={FIRST} />
              {test.source.length > FIRST && (
                <details>
                  <summary className="link">Tampilkan {test.source.length - FIRST} paragraf lainnya</summary>
                  <Rows source={test.source} results={ready} from={FIRST} to={test.source.length} />
                </details>
              )}
            </section>
          )}
        </div>
        {test.pending && <AutoRefresh />}
      </main>
    </div>
  );
}

const COLUMNS = ['', 'lg:grid-cols-2', 'lg:grid-cols-3', 'lg:grid-cols-4'];

function Rows({ source, results, from, to }: { source: string[]; results: Result[]; from: number; to: number }) {
  return (
    <ol start={from + 1}>
      {source.slice(from, to).map((text, i) => (
        <li key={i} className={`grid gap-x-8 gap-y-4 border-t border-surface py-6 ${COLUMNS[results.length]}`}>
          <div lang="en" className="font-read text-muted">
            <p className="font-ui text-sm font-semibold">Asli</p>
            <p>{renderInline(text)}</p>
          </div>
          {results.map((result) => (
            <div key={result.id} className="font-read">
              <p className="break-words font-ui text-sm font-semibold text-muted">{result.model}</p>
              <p className="whitespace-pre-line">{renderInline(result.paragraphs?.[from + i] ?? '')}</p>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
