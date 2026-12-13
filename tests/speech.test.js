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
  assert.deepEqual(read({results:[partial('ארבעים')]}),{partial:40,final:undefined})
  assert.deepEqual(read({results:[partial('ארבעים ושתיים')]}),{partial:42,final:undefined})
  const results=[result('ארבעים ושתיים'),partial('שש')]
  assert.deepEqual(read({results}),{partial:6,final:42})
  assert.deepEqual(read({results}),{partial:6,final:undefined})
  results[1]=result('שישים ושלוש')
  assert.equal(read({results,resultIndex:1}).final,63)
  assert.equal(read({results,resultIndex:0}).final,undefined)
  results.push(result('שישים ושלוש'))
  assert.equal(read({results,resultIndex:2}).final,63)
})

test('a rolling slot is allowed to reset and carry its previously delivered prefix',()=>{
  const read=speechReader('en')
  for(const [text,expected] of [['one',1],['one two',2],['one two three',3],
    ['four',4],['four.',undefined],['forty',40],['forty two',42],['6 × 7',null]]) {
    assert.equal(read({results:[result(text)]}).final,expected,text)
  }
  assert.equal(read({results:[result('today','twenty eight')]}).final,28)
  assert.equal(read({results:[result('nine','eight')]}).final,9)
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
      assert.equal(read({results,resultIndex:results.length-1}).final,n,code+' '+word)
      assert.equal(read({results,resultIndex:results.length-1}).final,undefined,code)
      assert.equal(speechReader(code)({results:[result(format(n)+'।')]}).final,n,code)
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
