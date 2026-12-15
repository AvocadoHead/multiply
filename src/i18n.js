import zones from './zones.js'
import additional from "./locales/additional.js"
import europe from './locales/europe.js'
import asia from './locales/asia.js'
import world from './locales/world.js'

const fields = 'title pairs time retry correct complete again language help enter mirrors relax close flat tilt answer check erase restart confirm cancel perPair'.split(' ')

export const translations = {
  en: ['Times Tables','Pairs','Time','Try again','Correct!','Board complete!','Play again','Language','How to play',
    'Multiply the two highlighted numbers, then press ✓ or Enter.',
    'One answer fills both mirror squares. On the diagonal, there’s only one square to fill.',
    'Take your time. There’s no limit on tries.',
    'Close','Flat view','Tilt view','Answer','Check answer','Erase','New game','Start over?','Cancel','Time per pair'],
  he: ['לוח הכפל','צמדים','זמן','ננסה שוב','נכון!','הלוח הושלם!','עוד סיבוב','שפה','איך משחקים?',
    'כמה זה פעמיים שלוש? מקלידים 6 ולוחצים על ✓ או על Enter.',
    'גם שלוש פעמים שתיים זה 6. תשובה אחת ממלאת את שתי המשבצות.',
    'לא בטוחים? נוגעים בלוח כדי לעצור ולגלות תשובות. כשרוצים לחזור למשחק לוחצים על ״להמשיך״.',
    'סגירה','מבט שטוח','מבט בהטיה','תשובה','בדיקת תשובה','מחיקה','משחק חדש','להתחיל מחדש?','ביטול','זמן לכל צמד'],
  ...asia, ...europe, ...world, ...additional
}
export const locales = Object.keys(translations)
const aliases = { no: 'nb', tl: 'fil', cmn: 'zh', iw: 'he' }

export function translationFor(tag) {
  try {
    const locale = new Intl.Locale(tag)
    const language = aliases[locale.language] || locale.language
    if (language === 'zh') return locale.maximize().script === 'Hant' ? 'zh-Hant' : 'zh-Hans'
    if (language === 'pt' && ['PT','AO','MZ','CV'].includes(locale.region)) return 'pt-PT'
    if (language === 'sr' && locale.maximize().script === 'Latn') return 'sr-Latn'
    return Object.hasOwn(translations, language) ? language : null
  } catch { return null }
}

// A device region is a hint. Respect a preferred local language in multilingual regions.
const regionLanguages = {
  IL:'he ar', PS:'ar', US:'en es', GB:'en cy gd', CA:'en fr', CH:'de fr it', BE:'nl fr de',
  IN:'hi en bn te mr ta gu ur kn or ml pa as', HK:'zh-Hant en', TW:'zh-Hant', CN:'zh-Hans',
  SG:'en zh-Hans ms ta', JP:'ja', KR:'ko', PT:'pt-PT', BR:'pt', MX:'es', AR:'es', FR:'fr',
  ES:'es ca eu gl', DE:'de', AT:'de', IT:'it', NL:'nl', FI:'fi sv', NO:'nb nn', SE:'sv',
  IE:'en ga', NZ:'en mi', AU:'en', AE:'ar', SA:'ar', EG:'ar', IR:'fa', TR:'tr', UA:'uk',
  RU:'ru', PL:'pl', PK:'ur en', PH:'fil en', ZA:'en af zu xh', ID:'id', GR:'el', TH:'th'
}

export function detect(languages, deviceLocale, zone) {
  const preferences = [...languages, deviceLocale].filter(Boolean)
  const first = preferences[0] || 'und'
  const locale = new Intl.Locale(first)
  const systemRegion = deviceLocale && new Intl.Locale(deviceLocale).region
  let region = locale.region || systemRegion
  // An English browser can inherit its region from its distribution.
  // Prefer a local zone over an English-speaking default, while keeping an
  // explicit regional preference such as en-IL even when travelling.
  if (!region || (locale.language === 'en' && ['US','GB','AU','CA','NZ','IE'].includes(region))) {
    region = zones[zone] || systemRegion || region
  }
  const preferred = preferences.map(translationFor).filter(Boolean)
  const primary = translationFor(first)
  if (!region) return preferred[0] || 'math'
  if (primary && new Intl.Locale(primary).maximize().region === region) return primary

  const regionalDefault = translationFor(new Intl.Locale('und-' + region).maximize().toString())
  const local = regionLanguages[region]?.split(' ') || [regionalDefault]
  return preferred.find(code => local.includes(code)) || local[0] || preferred[0] || 'math'
}

export function getText(code) {
  const copy = translations[code] || translations.en
  return Object.fromEntries(fields.map((field, i) => [field, copy[i]]))
}
export const isRtl = code => /^(ar|fa|he|ur|yi|ps|ckb|dv|sd|ug|ks)(-|$)/.test(code)

const nativeNames = {
  sd:"سنڌي",ug:"ئۇيغۇرچە",bho:"भोजपुरी",mai:"मैथिली",ceb:"Sinugbuanong Binisaya",hmn:"Hmoob",ilo:"Ilokano",tet:"Tetun",tt:"Татарча",oc:"Occitan",lb:"Lëtzebuergesch",fo:"Føroyskt",fy:"Frysk",co:"Corsu",rm:"Rumantsch",ht:"Kreyòl ayisyen",pap:"Papiamentu",
  'zh-Hans':'简体中文','zh-Hant':'繁體中文',pt:'Português (Brasil)','pt-PT':'Português (Portugal)',
  'sr-Latn':'Srpski (latinica)', sr:'Српски', la:'Latina',gn:'Avañeʼẽ',sm:'Gagana Sāmoa',
  fj:'Vosa Vakaviti',tpi:'Tok Pisin',ny:'Chichewa',haw:'ʻŌlelo Hawaiʻi',mi:'Te reo Māori',
  qu:'Runasimi',to:'Lea fakatonga',tn:'Setswana',st:'Sesotho',lg:'Luganda',
  eo:'Esperanto',sa:'संस्कृतम्',ku:'Kurdî',jv:'Basa Jawa',su:'Basa Sunda',yi:'ייִדיש'
}
export function displayName(code, inLanguage = code) {
  if (code === 'math') return '1 × 2'
  if (inLanguage === code && nativeNames[code]) return nativeNames[code]
  try {
    const name = new Intl.DisplayNames([inLanguage, 'en'], { type: 'language' }).of(code)
    return name[0].toLocaleUpperCase(inLanguage) + name.slice(1)
  } catch { return code }
}

const autoLabel = {
  he:'לפי המכשיר', en:'Device settings', fr:'Selon l’appareil', de:'Gerätesprache', es:'Según el dispositivo',
  ar:'حسب الجهاز', ru:'Как на устройстве', it:'Lingua del dispositivo', pt:'Idioma do dispositivo',
  ja:'端末の設定', 'zh-Hans':'跟随系统', 'zh-Hant':'跟隨系統', hi:'डिवाइस की भाषा', ko:'기기 설정'
}
export const autoName = code => autoLabel[code] || 'Auto'
export function numberPrinter(code) {
  const numberingSystem = {ar:'arab',fa:'arabext',bn:'beng',ne:'deva',my:'mymr'}[code]
  return new Intl.NumberFormat(code === 'math' ? undefined : code, {useGrouping:false, numberingSystem}).format
}
