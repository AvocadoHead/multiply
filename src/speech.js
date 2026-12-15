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
    const whole=parseAnswer(text,language,max)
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
  let last=-1, previous=''
  return ({results,resultIndex=0})=>{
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
      if(item.isFinal===false) {
        partial=readNumber(item,language,previous,max)
        continue
      }
      if(i===last && text===previous) continue
      if(i<last && results.length>last) continue
      finals.push(readNumber(item,language,i===last ? previous : '',max))
      previous=text
      last=i
    }
    return {finals,partial}
  }
}
