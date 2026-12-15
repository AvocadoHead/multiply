import lens from '../src/locales/lens.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { locales, detect, translations, isRtl, displayName, numberPrinter, translationFor } from '../src/i18n.js'
import { digits } from '../src/game.js'
import zen from '../src/locales/zen.js'
import study from '../src/locales/study.js'
import progress from '../src/locales/progress.js'
import groups from '../src/locales/groups.js'

test('locale matching recognizes region, script and preference', () => {
  for (const [pref, expected] of [
    ['he-IL','he'],['en-IL','he'],['ar-IL','ar'],['fr-CA','fr'],['pt-PT','pt-PT'],
    ['pt-BR','pt'],['zh-TW','zh-Hant'],['zh-HK','zh-Hant'],['zh-CN','zh-Hans'],
    ['en-GB','en'],['es-MX','es'],['hi-IN','hi'],['sr-Latn','sr-Latn'],['de-CH','de']
  ]) assert.equal(detect([pref],pref),expected,pref)
  assert.equal(detect(['en-US'],'en-US','Asia/Jerusalem'),'he')
  assert.equal(detect(['en-GB','en'],'en-GB','Asia/Jerusalem'),'he')
  assert.equal(detect(['en-GB','ar-IL'],'en-GB','Asia/Jerusalem'),'ar')
  assert.equal(detect(['en-IL'],'en-IL','Europe/London'),'he')
  assert.equal(detect(['en-GB'],'en-GB','Europe/London'),'en')
  assert.equal(detect(['en-US'],'en-US','America/Chicago'),'en')
  assert.equal(detect(['und'],'und'),'math')
  assert.equal(isRtl('ur'),true)
  assert.equal(isRtl('es'),false)
})

test('every translation is complete and every local number round-trips', () => {
  for (const code of locales) {
    assert.equal(lens[code].length,5,code)
    assert.ok(lens[code].every(text=>typeof text==='string' && text.trim()),code)
    assert.equal(zen[code].length,6,code)
    assert.ok(zen[code].every(text=>typeof text==='string' && text.trim()),code)
    assert.equal(study[code].length,8,code)
    assert.ok(study[code].every(text=>typeof text==='string' && text.trim()),code)
    assert.equal(progress[code].length,8,code)
    assert.equal(groups[code].length,18,code)
    assert.ok(groups[code].every(text=>typeof text==='string' && text.trim()),code)
    assert.ok(progress[code].every(text=>typeof text==='string' && text.trim()),code)
    assert.equal(translations[code].length,22,code)
    assert.ok(translations[code].every(t=>typeof t === 'string' && t.trim()), code)
    assert.equal(translationFor(code),code,code)
    assert.ok(displayName(code),code)
    const format = numberPrinter(code)
    for(let n=0;n<=100;n++) assert.equal(digits(format(n)),String(n),code)
  }
})

test('regional preferences preserve minority languages and selected scripts', () => {
  for (const code of locales) {
    const tag = new Intl.Locale(code).maximize().toString()
    assert.equal(detect([tag],tag),code,tag)
  }
  assert.equal(detect(['en-US'],'en-US','Asia/Tokyo'),'ja')
  assert.equal(detect(['en-US'],'en-US','America/Bogota'),'es')
  assert.equal(detect(['en-US'],'en-US','Europe/Lisbon'),'pt-PT')
  assert.equal(detect(['fr-CA'],'fr-CA','Asia/Tokyo'),'fr')
})

test('localized labels exist for the paper, audio and keyboard controls',async()=>{
  const tools=(await import('../src/locales/tools.js')).default
  assert.deepEqual(Object.keys(tools).sort(),[...locales].sort())
  for(const labels of Object.values(tools)) {
    assert.equal(labels.length,3)
    assert.ok(labels.every(label=>label.trim()))
  }
})

test('voice permission and fallback messages exist in each interface',async()=>{
  const voice=(await import('../src/locales/voice.js')).default
  assert.deepEqual(Object.keys(voice).sort(),[...locales].sort())
  for (const labels of Object.values(voice)) {
    assert.equal(labels.length,6)
    assert.ok(labels.every(label=>label.trim()))
  }
})

test('clock and microphone controls have labels and consent text in all locales',async()=>{
  const practice=(await import('../src/locales/practice.js')).default
  assert.deepEqual(Object.keys(practice).sort(),[...locales].sort())
  for(const [locale,labels] of Object.entries(practice)) {
    assert.equal(labels.length,11,locale)
    assert.ok(labels.every(label=>label.trim()),locale)
  }
})
