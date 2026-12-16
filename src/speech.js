import {translationFor} from './i18n.js'
import {parseAnswer} from './words.js'

// Prefer the player's dialect when it belongs to the selected interface.
// A fallback must never silently switch to a different spoken language.
export function speechLanguages(language, preferences) {
  const selected=language==='math' ? preferences[0] || 'en' : language
  const base=new Intl.Locale(selected)
  const candidates=[]
  for(const tag of preferences) {
    if(translationFor(tag)!==translationFor(selected)) continue
    const pref=new Intl.Locale(tag)
    if(pref.language===base.language && pref.region) candidates.push(pref.baseName)
  }
  const region=base.region || base.maximize().region
  const short=region && region!=='001' ? base.language+'-'+region : base.language
  return [...new Set([...candidates,short,base.baseName,base.language])]
}

function transcript(text) {
  return text?.trim().replace(/[.!?,;:。！？،؟，、।॥…]+$/u,'').trim() || ''
}

// Some recognizers append a running transcript in a single slot. Only remove
// an exact, already delivered prefix if the whole phrase isn't itself a number.
function readNumber(result,language,prefix,max) {
  for(let i=0;i<result.length;i++) {
    const text=transcript(result[i].transcript)
    // Some Hebrew results include the spoken lead-in. Keep it anchored so
    // stray numbers from the rest of a sentence aren't treated as an answer.
    const candidate=language.startsWith('he') ?
      text.replace(/^התשובה(?:\s+היא)?(?:\s*[:：]\s*|\s+)/u,'') : text
    const whole=parseAnswer(candidate,language,max)
    if(whole!=null) return whole
    if(prefix && text.startsWith(prefix) && /^[\s,،，]/u.test(text.slice(prefix.length))) {
      const tail=text.slice(prefix.length).replace(/^[\s,،，]+/u,'')
      const value=parseAnswer(tail,language,max)
      if(value!=null) return value
    }
  }
  return null
}

// A single event can deliver several answers and a preview of the next.
// Keep the last delivered slot across events to skip replayed results.
export function speechReader(language,max=100) {
  let last=-1, previous='', pending, recovered
  function read({results,resultIndex=0}) {
    const finals=[]
    let partial
    // Some mobile engines keep a session-wide index after restarting the
    // result list. Recover the new slot without replaying a withdrawn tail.
    const start=results.length && resultIndex>=results.length && resultIndex>last &&
      results.length<=last+1 ? results.length-1 : resultIndex
    for(let i=start;i<results.length;i++) {
      const item=results[i]
      const text=transcript(item?.[0]?.transcript)
      if(!text) continue
      if(i<last && results.length>last) continue
      if(item.isFinal===false) {
        const value=readNumber(item,language,previous,max)
        if(i===last && recovered?.value===value && !recovered.newSpeech) continue
        partial=value
        pending={slot:i,text,value}
        continue
      }
      // A recovered preview owns its result slot. Absorb its delayed final
      // (which may switch from number words to digits or be a correction).
      // A fresh interim in that slot proves the next number was spoken,
      // even when two successive multiplication products are identical.
      const value=readNumber(item,language,i===last ? previous : '',max)
      if(i===last && pending?.slot!==i) {
        if(recovered && ((!recovered.newSpeech && !recovered.final) || value===recovered.value)) {
          previous=text
          recovered.final=true
          continue
        }
        if(text===previous) continue
      }
      finals.push(value)
      recovered=pending=undefined
      previous=text
      last=i
    }
    return {finals,partial}
  }
  read.confirmPreview=()=>{
    if(!pending) return false
    recovered=pending
    last=pending.slot
    previous=pending.text
    pending=undefined
    return true
  }
  read.beginSpeech=()=>{if(recovered) recovered.newSpeech=true}
  return read
}
