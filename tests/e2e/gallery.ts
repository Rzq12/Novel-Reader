import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { OWNER_ID, registerUser } from '../../src/lib/auth/users';
import type { Db } from '../../src/lib/db/client';
import { chapterBookmarks, chapters, novelBookmarks, novels, readingHistory, readingProgress, type Rights, type WorkStatus } from '../../src/lib/db/schema';
import { storeImage } from '../../src/lib/media';
import type { Hue } from '../../src/lib/theme';
import { wibDate } from '../../src/lib/time';
import { addPage, saveWork, setFeatured, type WorkInput } from '../../src/lib/works';
import { READER } from './constants';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Enam karya contoh dari rancangan Stitch, supaya tiap layar bisa dibandingkan dengan gambarnya. */
interface Sample {
  hue: Hue;
  title: string;
  author: string;
  genre: string;
  status: WorkStatus;
  total: number;
  synopsis: string;
  titles: Record<number, string>;
}
const SAMPLES: Sample[] = [
  {
    hue: 'lumut',
    title: 'The Salt-Glass Cartographer',
    author: 'Eleanor Vance',
    genre: 'Literary Fantasy',
    status: 'berjalan',
    total: 32,
    synopsis:
      'Along the fog-bound cliffs of the Outer Reach, Mara Halstead inherits her grandfather’s salt-glass astrolabe and a ledger of harbors that appear on no imperial chart. Each winter neap tide reveals remnants of drowned towns, and with them the ink-stained memories of those who mapped them before the sea rose.',
    titles: {
      11: 'Salt on the Sounding Line',
      12: 'The Lantern-Keeper’s Daughter',
      13: 'A Ledger of Vanished Piers',
      14: 'The Tidal Archive',
      15: 'Brass & Sea-Fog',
      16: 'Where the Buoy Bells Ring',
    },
  },
  {
    hue: 'bata',
    title: 'Crown of Hollow Pines',
    author: 'Alistair Finch',
    genre: 'High Fantasy',
    status: 'berjalan',
    total: 28,
    synopsis: 'Beyond the second milestone the pines grow without needles, and the road to the crown runs straight through them.',
    titles: { 8: 'The Ash-Gate' },
  },
  {
    hue: 'nila',
    title: 'Letters from the Observatory',
    author: 'Julian Thorne',
    genre: 'Epistolary Mystery',
    status: 'tamat',
    total: 24,
    synopsis: 'Nineteen letters, one dome, and a star that only rises in leap years.',
    titles: { 19: 'Letter from the North Dome' },
  },
  {
    hue: 'laut',
    title: 'The Tidal Archive',
    author: 'Soren Lindqvist',
    genre: 'Maritime Fantasy',
    status: 'berjalan',
    total: 36,
    synopsis: 'Sunken stone libraries revealed only at low spring tide.',
    titles: { 3: 'Sounding the Colonnade' },
  },
  {
    hue: 'tembaga',
    title: 'The Clockwork Orchard',
    author: 'Mirabel Lin',
    genre: 'Speculative',
    status: 'tamat',
    total: 18,
    synopsis: 'Brass-rooted pomegranates and an inherited winter greenhouse.',
    titles: {},
  },
  {
    hue: 'plum',
    title: 'Velvet Cartography',
    author: 'Nadia Kouri',
    genre: 'Historical Fantasy',
    status: 'tamat',
    total: 22,
    synopsis:
      'In an empire where borderlines are woven into ceremonial tapestries, an apprentice map-mender discovers a forgotten province stitched beneath the lining of the royal archive.',
    titles: {},
  },
];

const PROSE = [
  'By the time Mara reached the lower sea-wall, the ebb had already uncovered the granite steps that led down into the kelp beds. A thin skin of frost clung to the iron rings set into the masonry, and every breath she drew tasted of wet slate and pine smoke drifting down from the headland cottages.',
  'She unfastened the oilskin satchel at her hip and lifted out her grandfather’s salt-glass astrolabe. Even after forty winters in a cedar drawer, the brass rings turned without a whisper of grit. When she held the sight-vane level with the horizon, the pale winter sun caught the suspended brine inside the spirit-level, casting a narrow green thread across her glove.',
  '“You will know the archive by the silence,” her grandfather had written in the margin of the 1894 Admiralty almanac. “The gulls do not settle on its lintels, and the tide recedes from its threshold three minutes before the rest of the bay.”',
  'True to his note, the water at the foot of the seventh pier was already retreating in smooth, unhurried sheets. Beneath the receding foam, three dressed limestone arches emerged, sharp-edged and dark with mineral pitch. Between the central pillars lay a narrow stone causeway, its grooves worn smooth by carts that had not rolled for two centuries.',
  'Mara stepped down onto the wet stone. Inside the vaulted vestibule, the air was unexpectedly dry and smelled of beeswax and crushed rosemary. Alcoves lined both walls from floor to springer, each fitted with copper tubes sealed by numbered lead stoppers.',
  'She drew the nearest cylinder from its niche and worked the lead cap free with her thumb. The vellum inside was cool, supple, and inked in a deep forest gall that had lost none of its crispness.',
];

const work = (input: Partial<WorkInput> & Pick<WorkInput, 'title'>): WorkInput => ({
  kind: 'novel',
  titleAlt: null,
  titleOriginal: null,
  synopsis: '',
  authors: [],
  artists: [],
  publisher: null,
  genres: [],
  tags: [],
  language: 'en',
  status: null,
  releaseYear: null,
  hue: null,
  sourceUrl: null,
  rights: 'milik_sendiri' satisfies Rights,
  rightsNote: 'Contoh untuk tes.',
  license: '',
  allowTranslation: false,
  cover: '',
  ...input,
});

/** Halaman komik gambar sendiri: panel sederhana dengan nomor halaman. */
const panel = (page: number, height: number): Promise<Buffer> =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}"><rect width="100%" height="100%" fill="#f7f5ef"/>
       <rect x="40" y="40" width="720" height="${height / 2 - 60}" fill="hsl(${page * 47} 30% 62%)" stroke="#222" stroke-width="6"/>
       <rect x="40" y="${height / 2}" width="340" height="${height / 2 - 40}" fill="hsl(${page * 47 + 40} 25% 48%)" stroke="#222" stroke-width="6"/>
       <circle cx="580" cy="${height * 0.74}" r="150" fill="#fff" stroke="#222" stroke-width="6"/>
       <text x="580" y="${height * 0.74 + 34}" font-size="110" text-anchor="middle" fill="#222">${page}</text></svg>`,
    ),
  )
    .png()
    .toBuffer();

/** Mengisi pustaka seperti di rancangan Stitch untuk akun pemilik, ditambah satu pembaca dan satu komik. */
export async function seedGallery(db: Db, dataDir: string, now: Date): Promise<void> {
  const at = now.getTime();
  const reader = registerUser(db, { username: READER.username, displayName: 'Clara Oswald', email: null, password: READER.password }, now);
  if ('errors' in reader) throw new Error(JSON.stringify(reader.errors));
  const ids = new Map<Hue, number>();
  const chapterIds = new Map<string, number>();
  const publish = (id: number, age: number) =>
    db
      .update(novels)
      .set({ visibility: 'terbit', publishedAt: at - age, createdAt: at - age, updatedAt: at - age })
      .where(eq(novels.id, id))
      .run();

  for (const [i, s] of SAMPLES.entries()) {
    const { hue, title, author, genre, status, synopsis } = s;
    const saved = saveWork(db, null, work({ title, synopsis, hue, status, authors: [author], genres: [genre], releaseYear: 2026 }), OWNER_ID, now);
    if ('errors' in saved) throw new Error(JSON.stringify(saved.errors));
    ids.set(hue, saved.id);
    publish(saved.id, (SAMPLES.length - i) * 2 * DAY);
    for (let number = 1; number <= s.total; number++) {
      const published = at - (s.total - number) * 3 * DAY - DAY;
      const row = db
        .insert(chapters)
        .values({
          novelId: saved.id,
          number,
          titleSrc: s.titles[number] ?? `Part ${number}`,
          paragraphsSrc: Array.from({ length: 5 }, () => PROSE).flat(),
          publishedAt: published,
          createdAt: published,
        })
        .returning({ id: chapters.id })
        .get();
      chapterIds.set(`${hue}-${number}`, row.id);
    }
  }
  setFeatured(db, ids.get('plum')!, true, now);

  const comic = saveWork(
    db,
    null,
    work({ kind: 'komik', title: 'Mercusuar Terakhir', language: 'id', synopsis: 'Komik contoh dengan panel sederhana.', authors: ['Tim Uji'], artists: ['Tim Uji'], genres: ['Petualangan'], status: 'berjalan', hue: 'nila' }),
    OWNER_ID,
    now,
  );
  if ('errors' in comic) throw new Error(JSON.stringify(comic.errors));
  publish(comic.id, DAY);
  for (const number of [1, 2]) {
    const { id } = db
      .insert(chapters)
      .values({ novelId: comic.id, number, titleSrc: number === 1 ? 'Lampu Padam' : 'Naik Tangga', publishedAt: at - DAY, createdAt: at - DAY })
      .returning({ id: chapters.id })
      .get();
    for (let page = 1; page <= 6; page++) {
      const data = await panel(page + number * 10, 1100 + page * 20);
      const image = await storeImage(db, dataDir, data, { userId: OWNER_ID, origin: `${page}.png`, license: 'Milik sendiri' }, now);
      const added = addPage(db, id, image.id);
      if ('error' in added) throw new Error(added.error);
    }
  }

  for (const userId of [OWNER_ID, reader.id]) {
    db.delete(novelBookmarks).where(eq(novelBookmarks.userId, userId)).run();
    [...ids.values()].forEach((novelId, i) =>
      db.insert(novelBookmarks).values({ userId, novelId, createdAt: at - (i + 1) * HOUR }).run(),
    );
    const read = (hue: Hue, number: number, paragraph: number, age: number, minutes: number, finished = false) => {
      const key = { userId, novelId: ids.get(hue)!, chapterId: chapterIds.get(`${hue}-${number}`)! };
      db.insert(readingProgress).values({ ...key, paragraph, finished, updatedAt: at - age }).run();
      const lastAt = at - age;
      db.insert(readingHistory)
        .values({ ...key, day: wibDate(new Date(lastAt)), openedAt: lastAt - minutes * 60_000, lastAt, seconds: minutes * 60 })
        .run();
    };
    read('lumut', 14, 2, 2 * HOUR, 24);
    read('bata', 8, 4, 5 * HOUR, 16);
    read('nila', 19, 9, DAY + HOUR, 38);
    read('laut', 3, 1, 3 * DAY, 19);
    read('tembaga', 18, 29, 8 * DAY, 41, true);
    const mark = (hue: Hue, number: number, paragraph: number, age: number) =>
      db.insert(chapterBookmarks).values({ userId, chapterId: chapterIds.get(`${hue}-${number}`)!, paragraph, createdAt: at - age }).run();
    mark('lumut', 14, 2, DAY);
    mark('nila', 19, 1, 4 * DAY);
    mark('bata', 8, 4, 9 * DAY);
  }
}
