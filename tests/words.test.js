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

test('large boards accept localized digits and grouping without widening the ordinary board', () => {
  for (const code of locales) {
    const format = numberPrinter(code)
    const grouped = new Intl.NumberFormat(code, {useGrouping:true}).format
    for (const n of [121, 990, 1008, 9801, 10000]) {
      assert.equal(parseAnswer(format(n), code, 10000), n, code)
      assert.equal(parseAnswer(grouped(n), code, 10000), n, code)
      assert.equal(parseAnswer(grouped(n), code), null, code)
    }
  }
  assert.equal(parseAnswer('١٠٬٠٠٠', 'ar', 10000), 10000)
  assert.equal(parseAnswer('10 000', 'fr', 10000), 10000)
  assert.equal(parseAnswer('𝟙𝟘𝟘𝟘𝟘', 'en', 10000), 10000)
  for (const raw of ['10001','100000','10,001','10,00','10.000','1 000','10-000','-1000',
    '99 × 99', 'one thousand and', 'one hundred zero', 'one hundred hundred',
    'ten thousand and one', 'nine thousand ten thousand', 'אלף ו', 'עשרת אלפים ואחד', 'מאה ומאתיים'])
    assert.equal(parseAnswer(raw,'en',10000), null, raw)
})

test('large spoken and written compounds preserve order, gender, and regional forms', () => {
  for (const [locale, raw, n] of [
    ['he', 'מֵאָה וְעֶשְׂרִים וְאַחַת', 121], ['he', 'מאתיים חמישים ושניים',252],
    ['he', 'אלף וארבע',1004], ['he', 'אלפיים שלוש מאות ארבעים וחמש',2345],
    ['he', 'תשעת אלפים שמונה מאות ואחת',9801], ['he', 'עשרת אלפים',10000],
    ['en', 'one hundred and twenty-one',121], ['en', 'a thousand and one',1001],
    ['he', 'Nine thousand eight hundred one!',9801], ['en', 'עשר אלף',10000],
    ['fr-CA', 'neuf mille huit cent un',9801], ['es', 'nueve mil ochocientos uno',9801],
    ['de', 'neuntausendachthunderteins',9801], ['ar', 'تسعة آلاف وثمانمائة وواحد',9801]
  ]) {
    assert.equal(parseAnswer(raw,locale,10000), n, raw)
    assert.equal(parseAnswer(raw,locale), null, raw)
  }
})

test('spoken Korean number systems and common Arabic forms',()=>{
  for(const [input,n] of [['마흔 둘',42],['사십 이',42],['아홉',9],['일흔둘',72],
    ['구천팔백일',9801],['천이백삼십사',1234],['만',10000]])
    assert.equal(parseAnswer(input,'ko-KR',10000),n,input)
  for(const [input,n] of [['اتنين',2],['تلاتة',3],['تمانية',8],['اتنين وأربعين',42],['تلاتين',30]])
    assert.equal(parseAnswer(input,'ar-EG'),n,input)
})
