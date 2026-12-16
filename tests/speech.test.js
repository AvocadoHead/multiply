import test from 'node:test'
import assert from 'node:assert/strict'
import {locales, numberPrinter} from '../src/i18n.js'
import {speechLanguages,speechReader} from '../src/speech.js'
import spellings from '../src/locales/numbers.json' with {type:'json'}
import {failureType} from '../src/useVoice.js'

const result=(...words)=>Object.assign(words.map(transcript=>({transcript})),{isFinal:true})
const partial=text=>Object.assign(result(text),{isFinal:false})

test('regional speech preferences never switch the chosen interface language',()=>{
  const preferences=['ar-IL','en-GB','fr-CA','pt-PT','zh-TW','es-MX']
  assert.deepEqual(speechLanguages('en',preferences),['en-GB','en-US','en'])
  assert.deepEqual(speechLanguages('es',preferences),['es-MX','es-ES','es'])
  assert.equal(speechLanguages('he',preferences)[0],'he-IL')
  assert.equal(speechLanguages('fr',preferences)[0],'fr-CA')
  assert.equal(speechLanguages('ar',preferences)[0],'ar-IL')
  assert.equal(speechLanguages('zh-Hans',preferences)[0],'zh-CN')
  assert.equal(speechLanguages('zh-Hant',preferences)[0],'zh-TW')
  assert.equal(speechLanguages('pt',preferences)[0],'pt-BR')
  assert.equal(speechLanguages('pt-PT',preferences)[0],'pt-PT')
  assert.equal(speechLanguages('math',preferences)[0],'ar-IL')
  for(const language of locales) {
    for(const tag of speechLanguages(language,preferences)) {
      assert.equal(new Intl.Locale(tag).language,new Intl.Locale(language).language)
    }
  }
})

test('a revised interim stays a preview and a final before a trailing interim counts once',()=>{
  const read=speechReader('he')
  assert.deepEqual(read({results:[partial('ארבעים')]}),{partial:40,finals:[]})
  assert.deepEqual(read({results:[partial('ארבעים ושתיים')]}),{partial:42,finals:[]})
  const results=[result('ארבעים ושתיים'),partial('שש')]
  assert.deepEqual(read({results}),{partial:6,finals:[42]})
  assert.deepEqual(read({results}),{partial:6,finals:[]})
  results[1]=result('שישים ושלוש')
  assert.deepEqual(read({results,resultIndex:1}).finals,[63])
  assert.deepEqual(read({results,resultIndex:0}).finals,[])
  results.push(result('שישים ושלוש'))
  assert.deepEqual(read({results,resultIndex:2}).finals,[63])
})

test('batched finals arrive in order, survive a slot reset and never replay the delivered prefix',()=>{
  const read=speechReader('he')
  const results=[result('אחת'),result('שתיים'),partial('שלוש')]
  assert.deepEqual(read({results}),{finals:[1,2],partial:3})
  assert.deepEqual(read({results}),{finals:[],partial:3})
  results.splice(2,1,result('שלוש'),result('ארבע'),result('ארבע'))
  assert.deepEqual(read({results,resultIndex:1}).finals,[3,4,4])
  assert.deepEqual(read({results}).finals,[])
  const reset=[result('חמש'),result('שש')]
  assert.deepEqual(read({results:reset}).finals,[5,6])
  assert.deepEqual(read({results:reset}).finals,[])
})

test('a rolling slot is allowed to reset and carry its previously delivered prefix',()=>{
  const read=speechReader('en')
  for(const [text,expected] of [['one',1],['one two',2],['one two three',3],
    ['four',4],['four.',undefined],['forty',40],['forty two',42],['6 × 7',null]]) {
    assert.deepEqual(read({results:[result(text)]}).finals,expected===undefined ? [] : [expected],text)
  }
  assert.deepEqual(read({results:[result('today','twenty eight')]}).finals,[28])
  assert.deepEqual(read({results:[result('nine','eight')]}).finals,[9])
})

test('localized number words, digits and punctuation work throughout a 55-turn spoken board',()=>{
  for(const code of locales) {
    const format=numberPrinter(code)
    const read=speechReader(code)
    const results=[]
    for(let a=1;a<=10;a++) for(let b=a;b<=10;b++) {
      const n=a*b
      const word=spellings[code]?.[n]
      assert.ok(word,code)
      results.push(result(word+'。'))
      assert.deepEqual(read({results,resultIndex:results.length-1}).finals,[n],code+' '+word)
      assert.deepEqual(read({results,resultIndex:results.length-1}).finals,[],code)
      assert.deepEqual(speechReader(code)({results:[result(format(n)+'।')]}).finals,[n],code)
    }
  }
})

test('a restricted service is distinct from permission, input and language errors',()=>{
  assert.equal(failureType('not-allowed'),'denied')
  assert.equal(failureType('NotAllowedError'),'denied')
  assert.equal(failureType('audio-capture'),'input')
  assert.equal(failureType('service-not-allowed'),'service')
  assert.equal(failureType('language-not-supported'),'language')
})

test('large board speech recognizes full numbers, cumulative tails and localized digits',()=>{
  const read=speechReader('he',10000)
  const start=result('אלף')
  assert.deepEqual(read({results:[start]}).finals,[1000])
  assert.deepEqual(read({results:[result('אלף ומאתיים')]}).finals,[1200])
  assert.deepEqual(read({results:[result('אלף ומאתיים תשעת אלפים שמונה מאות ואחת')]}).finals,[9801])
  const results=[result('תשע מאות תשעים'),partial('עשרת אלפים')]
  assert.deepEqual(read({results}),{finals:[990],partial:10000})
  results[1]=result('10,000.')
  assert.deepEqual(read({results,resultIndex:1}).finals,[10000])
  assert.deepEqual(read({results}).finals,[])
  assert.deepEqual(speechReader('en')({results:[result('one thousand')]}).finals,[null])
  for (const code of locales) {
    const large=speechReader(code,10000)
    assert.deepEqual(large({results:[result(numberPrinter(code)(9801)+'!')]}).finals,[9801],code)
  }
})

test('a long session can fall back to one result while the service index keeps growing',()=>{
  for(const code of ['he','ko','ar']) {
    const read=speechReader(code)
    const all=[]
    for(let n=1;n<=100;n++) {
      const item=result(spellings[code][n])
      all.push(item)
      const event={resultIndex:n-1,results:n<=35?all:[item]}
      assert.deepEqual(read(event).finals,[n])
      assert.deepEqual(read(event).finals,[])
    }
  }
})

test('a recovered interim absorbs its late final but allows the next equal product',()=>{
  for(const code of ['en','he']) {
    const read=speechReader(code)
    const word=spellings[code][40]
    assert.equal(read({results:[partial(word)]}).partial,40)
    assert.deepEqual(read({results:[]}).finals,[])
    read.confirmPreview()
    assert.deepEqual(read({results:[partial('40')]}),{partial:undefined,finals:[]})
    assert.deepEqual(read({results:[result('40')]}).finals,[])
    assert.deepEqual(read({results:[result(word)]}).finals,[])
    assert.deepEqual(read({results:[partial(word)]}),{partial:undefined,finals:[]})
    read.beginSpeech()
    assert.equal(read({results:[partial(word)]}).partial,40)
    assert.deepEqual(read({results:[result(word)]}).finals,[40])
    assert.deepEqual(read({results:[result(word)]}).finals,[])
    read.beginSpeech()
    assert.equal(read({results:[partial(word)]}).partial,40)
    assert.deepEqual(read({results:[result(word)]}).finals,[40])
  }
})

test('late corrections after a recovered answer do not apply to the next pair',()=>{
  const read=speechReader('en')
  read({results:[partial('forty')]})
  read.confirmPreview()
  assert.deepEqual(read({results:[result('forty two'),result('six')]}).finals,[6])
  assert.deepEqual(read({results:[result('forty two'),result('six')]}).finals,[])
})


test('spoken seventy accepts digits, Hebrew, a short lead-in and a usable alternative',()=>{
  for(const words of [['70'],['שבעים'],['התשובה היא שבעים.'],['התשובה: 70'],['שבועים','שבעים']]) {
    assert.deepEqual(speechReader('he')({results:[result(...words)]}).finals,[70])
  }
  assert.deepEqual(speechReader('he')({results:[result('התשובה היא שבעים או שמונים')]}).finals,[null])
})
