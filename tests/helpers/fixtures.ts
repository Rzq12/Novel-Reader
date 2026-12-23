/** HTML buatan sendiri dengan struktur seperti HangulPlanet. Bukan teks novel asli. */

const page = (body: string, head = '') => `<!DOCTYPE html><html lang="en"><head>${head}</head><body>${body}</body></html>`;

const item = (n: number, title: string) =>
  `<li><a href="/novel/contoh/chapter-${n}"><span>${n}</span><span>${title}</span><span><time>2 days ago</time></span></a></li>`;

const bookLd = `<script type="application/ld+json">${JSON.stringify({ '@type': 'BreadcrumbList' })}</script><script type="application/ld+json">${JSON.stringify(
  { '@context': 'https://schema.org', '@type': 'Book', name: 'Novel Contoh', description: 'Sinopsis contoh.' },
)}</script>`;

export const listPage = (numbers: number[], pages = 1): string =>
  page(
    `<h1>Novel Contoh</h1><a href="/novel/contoh/chapter-1">Start reading</a>
     <section id="chapters"><h2>Chapters</h2><a href="/novel/contoh?order=asc#chapters">Newest</a>
     <ol>${numbers.map((n) => item(n, `Judul ${n}`)).join('')}</ol>
     ${Array.from({ length: pages }, (_, i) => `<a href="/novel/contoh?cpage=${i + 1}#chapters">${i + 1}</a>`).join('')}
     </section>
     <aside><a href="/novel/lain/chapter-77"><span>77</span><span>Novel lain</span></a></aside>`,
    bookLd,
  );

export const LIST_HTML = listPage([4, 2, 1, 2], 3);
export const LIST_ODD = page(
  `<section id="chapters"><ol>${item(1, 'Satu')}<li><a href="/novel/contoh/side-story-1"><span>S1</span></a></li></ol></section>`,
);

/** Bab 3 dan isi bab 2 datang belakangan, lalu dipindahkan oleh skrip React. */
export const LIST_STREAMED = page(
  `<!--$?--><template id="B:0"></template><p>Memuat</p><!--/$-->
   <div hidden id="S:0"><section id="chapters"><ol><li><a href="/novel/contoh/chapter-2"><template id="P:1"></template></a></li><template id="P:2"></template></ol></section></div>
   <div hidden id="S:1"><span>2</span><span>Judul 2</span></div>
   <script>$RS=function(a,b){};$RS("S:1","P:1")</script>
   <div hidden id="S:2">${item(3, 'Judul 3')}</div>
   <script>$RS("S:2","P:2")</script><script>$RC=function(a,b){};$RC("B:0","S:0")</script>`,
);
export const LIST_HOLE = LIST_STREAMED.replace('<script>$RS("S:2","P:2")</script>', '');

const chapter = (prose: string, rest = '') =>
  page(
    `<article data-reader-article="true"><header><p>Novel Contoh</p><h1>Chapter 7: Judul Contoh (1)</h1></header>${prose}</article>${rest}`,
  );
export const chapterPage = (paragraphs: string[]): string =>
  chapter(`<div class="reader-prose">${paragraphs.map((p) => `<p>${p}</p>`).join('\n')}</div>`);

export const CHAPTER_MIXED = chapter(
  `<div class="x reader-prose"><p><strong>Kata pembuka</strong></p>
   <p>Kalimat <em>miring</em> dan
      *bintang*.</p><p> </p><ul><li>Butir satu</li><li>Butir dua</li></ul><hr>
   <blockquote>Kutipan</blockquote><figure><img src="x.png" alt=""></figure><p>Penutup</p></div>`,
);
export const CHAPTER_LOOSE_TEXT = chapter('<div class="reader-prose">Teks lepas<p>Baris satu<br>Baris <b>dua</b></p><table><tr><td>Sel</td></tr></table></div>');
export const CHAPTER_LOCKED = chapter('<div class="lock">Unlock this chapter</div>');
export const CHAPTER_WITH_COMMENTS = chapter(
  '<div class="reader-prose"><p>Isi bab.</p></div>',
  '<section id="comments"><p>KOMENTAR pembaca</p></section>',
);
export const CHAPTER_STREAMED = chapter(
  '<div class="reader-prose"><p>Awal</p><template id="P:9"></template><p>Akhir</p></div>',
  '<div hidden id="S:9"><p>Tengah</p></div><script>$RS("S:9","P:9")</script>',
);
export const CHAPTER_HOLE = CHAPTER_STREAMED.replace('<script>$RS("S:9","P:9")</script>', '');
