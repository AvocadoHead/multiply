import test from 'node:test'
import assert from 'node:assert/strict'
import {locales} from '../src/i18n.js'
import {parseAnswer} from '../src/words.js'
import spellings from '../src/locales/numbers.json' with {type:'json'}

test('every interface language has local words for every board product', () => {
  assert.deepEqual(Object.keys(spellings), locales)
  for (const locale of locales) {
    for (let a = 1; a <= 10; a++) for (let b = a; b <= 10; b++) {
      const word = spellings[locale][a * b]
      assert.match(word, /\p{L}/u, locale)
      assert.equal(parseAnswer(word + '.', locale), a * b, locale + ' ' + word)
    }
  }
})

test('spoken compounds use local word order and separators', () => {
  for (const [locale, answer] of Object.entries({
    kn: 'ನಲವತ್ತೆರಡು', ml: 'നാൽപ്പത്തിരണ്ട്', mr: 'बेचाळीस', pa: 'ਬਤਾਲੀ', si: 'හතලිස් දෙක',
    gd: "ceathrad 's a dhà", ps: 'دوه څلوېښت', yo: 'eji lelogoji', zu: 'amashumi amane nambili',
    so: 'laba iyo afartan', mg: 'roa amby efapolo', ny: 'makumi anayi ndi ziwiri',
    gn: 'irundypa mokõi', ilo: 'uppat a pulo ket dua', oc: 'quaranta dos', pap: 'kuarentidos'
  })) assert.equal(parseAnswer(answer, locale), 42, locale)
})
