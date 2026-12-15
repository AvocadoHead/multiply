import {digits} from './game.js'
import {translationFor} from './i18n.js'
import spellings from './locales/numbers.json' with {type:'json'}

// Keep vowel signs in scripts where they form part of the word. Ignore optional
// Hebrew and Arabic pointing, Latin accents, compound separators and soft breaks.
function key(text, locale) {
  return text.toLocaleLowerCase(locale).normalize('NFD')
    .replace(/([\p{Script=Latin}\p{Script=Greek}])\p{M}+/gu, '$1')
    .replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0640\u064b-\u065f\u0670]/gu, '')
    .replace(/[\s\p{Pd}\u00ad\u200b-\u200d’‘ʻʼ']/gu, '')
    .normalize('NFC')
}

function addHebrew(add) {
  const units = [
    ['אחת','אחד'], ['שתיים','שתים','שניים','שנים'], ['שלוש','שלש','שלושה','שלשה'],
    ['ארבע','ארבעה'], ['חמש','חמישה','חמשה'], ['שש','שישה','ששה'],
    ['שבע','שבעה'], ['שמונה','שמנה'], ['תשע','תשעה']
  ]
  add('עשרה', 10)
  units.forEach((forms, i) => {
    for (const form of forms) {
      add(form, i + 1)
      add(form + ' עשר', i + 11)
      add(form + ' עשרה', i + 11)
      for (let tens = 20; tens < 100; tens += 10) {
        add(spellings.he[tens] + ' ו' + form, tens + i + 1)
      }
    }
  })
}

const dictionaries = new Map()
function lookup(text, locale) {
  let index = dictionaries.get(locale)
  if (!index) {
    index = new Map()
    const add = (word, value) => index.set(key(word, locale), value)
    spellings[locale].forEach(add)
    if (locale === 'he') addHebrew(add)
    if (locale === 'en') {
      add('a hundred', 100)
      add('hundred', 100)
    }
    if (locale === 'ar') {
      add('مئة', 100)
      add('أحد عشر', 11)
      add('اثني عشر', 12)
      add('اثنين', 2)
      add('اتنين', 2)
      add('اتناشر', 12)
      add('تلاتة', 3)
      add('تمانية', 8)
      add('عشرين', 20)
      spellings.ar.slice(20, 100).forEach((word, i) => {
        const spoken=word.replace(/ون$/, 'ين').replace(/^إثنان/, 'اثنين')
        add(spoken, 20+i)
        add(spoken.replace(/^اثنين/,'اتنين').replace(/ثلاث/g,'تلات').replace(/ثمان/g,'تمان'),20+i)
      })
    }
    if (locale === 'de') add('hundert', 100)
    if (locale.startsWith('zh')) add('零', 0)
    if (locale === 'ko') {
      add('영', 0)
      const ones=['','하나','둘','셋','넷','다섯','여섯','일곱','여덟','아홉']
      const tens=['','열','스물','서른','마흔','쉰','예순','일흔','여든','아흔']
      for(let i=1;i<100;i++) add(tens[Math.floor(i/10)]+ones[i%10],i)
    }
    dictionaries.set(locale, index)
  }
  return index.get(key(text, locale))
}

// Reuse the small dictionaries for the last two digits. Parse at most one
// thousands group and one hundreds group, in that order. Longest forms first
// allow "אלפיים" and "אלף" to coexist without a table of 10,000 phrases.
const english = spellings.en.slice(1, 11)
const places = {
  ko: {
    thousands:['천|일천', ...spellings.ko.slice(2,10).map(n=>n+'천'), '만|일만'],
    hundreds:['백|일백', ...spellings.ko.slice(2,10).map(n=>n+'백')]
  },
  en: {
    join: 'and',
    thousands: ['one thousand|a thousand', ...english.slice(1).map(n=>n+' thousand')],
    hundreds: ['one hundred|a hundred|hundred', ...english.slice(1,9).map(n=>n+' hundred')]
  },
  he: {
    join: 'ו',
    thousands: ['אלף','אלפיים|אלפים','שלושת אלפים|שלשת אלפים|שלוש אלף',
      'ארבעת אלפים|ארבע אלף','חמשת אלפים|חמש אלף','ששת אלפים|שש אלף',
      'שבעת אלפים|שבע אלף','שמונת אלפים|שמונה אלף','תשעת אלפים|תשע אלף',
      'עשרת אלפים|עשר אלף|עשרה אלפים'],
    hundreds: ['מאה','מאתיים|מאתים','שלוש מאות|שלש מאות','ארבע מאות','חמש מאות',
      'שש מאות','שבע מאות','שמונה מאות|שמנה מאות','תשע מאות']
  },
  ar: {
    join: 'و',
    thousands: ['ألف|الف','ألفان|ألفين|الفان|الفين', ...'ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة'.split(' ').map(n=>n+' آلاف')],
    hundreds: ['مئة|مائة','مئتان|مائتان|مئتين|مائتين', ...'ثلاث أربع خمس ست سبع ثمان تسع'.split(' ').map(n=>n+'مئة|'+n+'مائة')]
  },
  es: {
    thousands: ['mil', ...spellings.es.slice(2,11).map(n=>n+' mil')],
    hundreds: ['ciento|cien','doscientos','trescientos','cuatrocientos','quinientos',
      'seiscientos','setecientos','ochocientos','novecientos']
  },
  fr: {
    thousands: ['mille', ...spellings.fr.slice(2,11).map(n=>n+' mille')],
    hundreds: ['cent', ...spellings.fr.slice(2,10).map(n=>n+' cent|'+n+' cents')]
  },
  de: {
    thousands: ['tausend|eintausend', ...spellings.de.slice(2,11).map(n=>n+'tausend')],
    hundreds: ['hundert|einhundert', ...spellings.de.slice(2,10).map(n=>n+'hundert')]
  }
}

const groups = new Map()
function compound(word, locale) {
  const rule = places[locale]
  if (!rule) return
  if (!groups.has(locale)) {
    const prefixes = (forms, unit) => forms.flatMap((entry,i) =>
      entry.split('|').map(form=>[key(form,locale), (i+1)*unit])
    ).sort(([a],[b])=>b.length-a.length)
    groups.set(locale, [prefixes(rule.thousands,1000), prefixes(rule.hundreds,100)])
  }
  let rest = key(word, locale), total = 0
  for (const group of groups.get(locale)) {
    const match = group.find(([prefix])=>rest.startsWith(prefix))
    if (!match) continue
    total += match[1]
    rest = rest.slice(match[0].length)
    if (!rest) return total
    if (rule.join && rest.startsWith(rule.join)) {
      rest = rest.slice(rule.join.length)
      if (!rest) return
    }
  }
  if (!total) return
  const tail = lookup(rest, locale)
  if (tail > 0 && tail < 100) return total + tail
}

// Speech engines may format a four- or five-digit number with one group
// separator. Only accept a correctly placed separator in the chosen locale.
function ungroup(value, locale) {
  const parts = /^(\p{Nd}{1,2})([^\p{Nd}])(\p{Nd}{3})$/u.exec(value)
  if (!parts) return value
  const fmt = new Intl.NumberFormat(translationFor(locale) || 'en', {useGrouping:true})
  const separator = fmt.formatToParts(10000).find(part=>part.type==='group')?.value
  if (parts[2] === separator || (separator?.trim()==='' && parts[2].trim()==='') ||
      (parts[2]==='٬' && /[٠-٩۰-۹]/u.test(value))) return parts[1]+parts[3]
  return value
}

// A transcript must be one complete answer. digits() alone would extract a
// result from an equation, drop minus signs and silently truncate long input.
export function parseAnswer(text, locale = 'en', max = 100) {
  if (typeof text !== 'string' || text.length > 256) return null
  const raw = text.replace(/[\u061c\u200e\u200f]/gu, '').trim()
  const value = max > 100 ? ungroup(raw, locale) : raw
  if (/^\p{Nd}{1,5}$/u.test(value)) {
    const width = String(max).length
    if ([...value].length > width) return null
    const result = Number(digits(value,width))
    return result <= max ? result : null
  }
  if (!value || /\p{Nd}|^\p{Pd}/u.test(value)) return null
  const word = value.replace(/[.!?。！？؟]+$/u, '').trim()
  const code = translationFor(locale)
  const local = Object.hasOwn(spellings, code) ? lookup(word, code) : undefined
  const small = local ?? lookup(word, 'en') ?? lookup(word, 'he')
  if (small != null) return small <= max ? small : null
  if (max <= 100) return null
  const result = compound(word, code) ?? compound(word, 'en') ?? compound(word, 'he')
  return result <= max ? result : null
}
