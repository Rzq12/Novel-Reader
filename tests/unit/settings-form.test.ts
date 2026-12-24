import { expect, test } from 'vitest';
import { parseSettingsForm } from '@/lib/settings-form';

const VALID = {
  baseUrl: ' https://9router.riezqidr.my.id/v1/ ',
  apiKey: '',
  mainModel: ' model-a ',
  backupModel: '',
  dailyLimit: '100',
  windowSize: '5',
  style: 'Gaya',
};
const parse = (over: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...VALID, ...over })) form.set(key, value);
  return parseSettingsForm(form);
};

test('nilai yang sah dirapikan, dan API key kosong tidak mengganti yang lama', () => {
  const result = parse();
  expect(result).toEqual({
    patch: {
      baseUrl: 'https://9router.riezqidr.my.id/v1',
      mainModel: 'model-a',
      backupModel: null,
      dailyLimit: 100,
      windowSize: 5,
      autoAll: false,
      style: 'Gaya',
    },
  });
  expect(parse({ autoAll: 'on' })).toMatchObject({ patch: { autoAll: true } });
  expect(parse({ apiKey: ' kunci ' })).toMatchObject({ patch: { apiKey: 'kunci' } });
});

test.each([
  ['baseUrl', 'ftp://contoh.id'],
  ['baseUrl', 'bukan alamat'],
  ['dailyLimit', '0'],
  ['dailyLimit', '1001'],
  ['dailyLimit', '1.5'],
  ['dailyLimit', ''],
  ['windowSize', '-1'],
  ['windowSize', '21'],
  ['style', '  '],
])('%s "%s" ditolak dengan keterangan', (field, value) => {
  const result = parse({ [field]: value });
  expect(result).toEqual({ errors: { [field]: expect.any(String) } });
});

test('jendela 0 dan batas 1000 boleh', () =>
  expect(parse({ windowSize: '0', dailyLimit: '1000' })).toMatchObject({ patch: { windowSize: 0, dailyLimit: 1000 } }));
