import test from 'node:test'
import assert from 'node:assert/strict'
import {parseAnswer} from '../src/words.js'
import {locales, numberPrinter} from '../src/i18n.js'
import spellings from '../src/locales/numbers.json' with {type:'json'}

test('only a complete unsigned integer within the board range is numeric', () => {
  for (const locale of locales) {
    const format = numberPrinter(locale)
    for (let n = 0; n <= 100; n++) assert.equal(parseAnswer(format(n), locale), n, locale)
  }
  assert.equal(parseAnswer('  ٠٤٢ '), 42)
  assert.equal(parseAnswer('৪২'), 42)
  assert.equal(parseAnswer('４２'), 42)
  assert.equal(parseAnswer('𝟜𝟚'), 42)
  for (const invalid of ['', ' ', null, undefined, false, {}, '101', '1000', '0001', '⁴²',
    '-42', '−42', '+42', '4 2', '4.2', '4,2', '6 × 7', '42 apples', 'forty 2', 'not forty two',
    'one two', 'forty-two or six', 'forty-two 0', 'מאה ואחת', 'ארבעים 2', '٣+٩', '२x३']) {
    assert.equal(parseAnswer(invalid, 'he'), null, String(invalid))
  }
})

test('Hebrew gender, unpointed spellings and speech token boundaries', () => {
  for (const [n, words] of [
    [0, ['אפס']], [1, ['אחת','אחד']], [2, ['שתיים','שתים','שניים','שנים']],
    [10, ['עשר','עשרה']], [11, ['אחת עשרה','אחד עשר']], [12, ['שנים עשר','שתים עשרה']],
    [16, ['שש עשרה','שישה עשר','ששה עשר']], [42, ['ארבעים ושתיים','ארבעים ושתים',
      'ארבעים ושניים','ארבעים ושנים','ארבעים ו שתיים','ארבעים־ושתיים','אַרְבָּעִים וּשְׁתַּיִם']],
    [81, ['שמונים ואחת','שמונים ואחד']], [100, ['מאה','מֵאָה.']]
  ]) for (const word of words) assert.equal(parseAnswer(word, 'he-IL'), n, word)
})

test('selected language plus English compounds and Hebrew fallback', () => {
  for (const [input, locale, n] of [
    ['Forty-Two', 'en', 42], ['FORTY TWO!', 'he', 42], ['forty‑two', 'es', 42],
    ['One hundred', 'math', 100], ['a hundred','en-US',100], ['תשע','en',9],
    ['cuarenta y dos','es-MX',42], ['vingt et un','fr-CA',21], ['zweiundvierzig','de',42],
    ['اثنان وأربعون','ar',42], ['اثنين وأربعين','ar-EG',42], ['مئة','ar',100],
    ['quarenta e dois','pt-PT',42], ['四十二','zh-TW',42], ['KIRK İKİ','tr',42],
    ['veintidos','es',22], ['сорок два','ru',42], ['qirq ikki','uz',42],
    ['wha tekau ma rua','mi',42], ['forty two','und',42]
  ]) assert.equal(parseAnswer(input, locale), n, input)
  assert.equal(parseAnswer('cuarenta y dos','fr'), null)
})

test('all stored words map back to their number without English placeholder dictionaries', () => {
  for (const [code, words] of Object.entries(spellings)) {
    assert.ok(locales.includes(code), code)
    assert.equal(words.length, 101, code)
    if (code !== 'en') assert.notDeepEqual(words, spellings.en, code)
    words.forEach((word, i) => assert.equal(parseAnswer(word, code), i, code + ' ' + word))
  }
})
