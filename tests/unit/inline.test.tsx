import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { parseChapter } from '@/lib/sources/hangulplanet/parse';
import { plainText, renderInline } from '@/lib/text/inline';
import { chapterPage } from '../helpers/fixtures';

const html = (text: string) => renderToStaticMarkup(<>{renderInline(text)}</>);

test.each([
  ['biasa', 'biasa'],
  ['**tebal** lalu *miring*', '<strong>tebal</strong> lalu <em>miring</em>'],
  ['***keduanya***', '<strong><em>keduanya</em></strong>'],
  ['\\*bintang\\* dan \\\\', '*bintang* dan \\'],
  ['*tidak ditutup', '*tidak ditutup'],
  ['2 * 3 = 6', '2 * 3 = 6'],
  ['** kosong', '** kosong'],
])('renderInline %s', (input, output) => expect(html(input)).toBe(output));

test('HTML dalam teks tampil sebagai teks', () => {
  expect(html('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
});

test('plainText membuang penanda', () => expect(plainText('**A** *b* \\*c\\*')).toBe('A b *c*'));

const STYLES = [
  ['', ''],
  ['<b>', '</b>'],
  ['<i>', '</i>'],
  ['<b><i>', '</i></b>'],
] as const;
const PAIRS = STYLES.flatMap((a) => STYLES.flatMap((b) => ['', ' '].map((gap) => [a, b, gap] as const)));

test.each(PAIRS)('gaya yang berdampingan tetap utuh: %s %s "%s"', (a, b, gap) => {
  const [text] = parseChapter(chapterPage([`${a[0]}x${a[1]}${gap}${b[0]}y${b[1]}`])).paragraphs;
  const styleOf = (letter: string) => {
    const before = html(text!).split(letter)[0]!;
    const open = (tag: string) => before.split(`<${tag}>`).length > before.split(`</${tag}>`).length;
    return [open('strong'), open('em')];
  };
  expect(html(text!).replace(/<[^>]+>/g, '')).toBe(`x${gap}y`);
  expect(styleOf('x')).toEqual([a[0].includes('<b>'), a[0].includes('<i>')]);
  expect(styleOf('y')).toEqual([b[0].includes('<b>'), b[0].includes('<i>')]);
});
