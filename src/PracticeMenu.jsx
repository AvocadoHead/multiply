import React from 'react'
import {Check} from 'lucide-react'
import {practiceRanges} from './game.js'

const modes={
  en:['Pairs','Both orders','Answer each square separately. You’ll get both 7 × 4 and 4 × 7. Squares like 7 × 7 appear once.'],
  he:['בזוגות','בשני הכיוונים','כל תשובה ממלאת משבצת אחת. פותרים גם 7 × 4 וגם 4 × 7. תרגיל כמו 7 × 7 מופיע פעם אחת.'],
  ur:['جوڑے','دونوں ترتیبیں','ہر جواب سے ایک خانہ بھرتا ہے۔ 7 × 4 اور 4 × 7 الگ الگ حل کریں۔ 7 × 7 صرف ایک بار آتا ہے۔'],
  ar:['أزواج','بالترتيبين','كل إجابة تملأ خانة واحدة. ستتدرب على ٧ × ٤ و٤ × ٧. تظهر ٧ × ٧ مرة واحدة.'],
  ko:['짝으로','두 순서 모두','한 번에 한 칸씩 채워요. 7 × 4와 4 × 7은 따로 풀고 7 × 7은 한 번만 풀어요.'],
  fr:['Par paires','Dans les deux sens','Chaque réponse remplit une case. On résout 7 × 4 et 4 × 7, et une seule fois 7 × 7.'],
  es:['Por parejas','En ambos órdenes','Cada respuesta llena una casilla. Resuelves 7 × 4 y 4 × 7 por separado, y 7 × 7 una sola vez.'],
  de:['Paarweise','Beide Richtungen','Jede Antwort füllt ein Feld. Du übst 7 × 4 und 4 × 7 getrennt. 7 × 7 kommt nur einmal vor.'],
  pt:['Em pares','Nas duas ordens','Cada resposta preenche uma casa. Resolva 7 × 4 e 4 × 7 separadamente, e 7 × 7 apenas uma vez.'],
  ru:['Парами','В обоих порядках','Один ответ заполняет одну клетку. Примеры 7 × 4 и 4 × 7 решаются отдельно, а 7 × 7 только один раз.'],
  ja:['ペアで','両方の順番で','答えるたびに1マス埋まります。7 × 4 と 4 × 7 は別々に出題され、7 × 7 は1回だけです。'],
  'zh-Hans':['成对练习','两种顺序','每次答对填一格。7 × 4 和 4 × 7 分开练习，7 × 7 只出现一次。'],
  'zh-Hant':['成對練習','兩種順序','每次答對填一格。7 × 4 和 4 × 7 分開練習，7 × 7 只出現一次。'],
}
export function pairLabels(language,format){
  const a=format(7)+' × '+format(4),b=format(4)+' × '+format(7)
  return modes[language] || [a+' ↔ '+b,a+' · '+b,a+' ✓   '+b+' ✓   '+format(7)+' × '+format(7)+' ✓']
}
export const labelFor=(value,format)=>{
  if(value==='ordered') return format(1)+'–'+format(10)+' · '+format(100)
  const [a,b]=value.split('-').map(Number)
  if(a===b) return format(a)+' × …'
  const interval=format(a)+'–'+format(b)
  return value==='1-5' ? interval+' × '+interval : value==='6-10' ? interval+' × '+format(1)+'–'+format(10) : interval
}

export default function PracticeMenu({format,language,level,unlocked,selectMode}){
  const names=pairLabels(language,format)
  const questionLabel=n=>({
    he:format(n)+' שאלות',en:format(n)+' questions',ar:format(n)+' سؤالًا',ko:format(n)+'문제',ur:format(n)+' سوالات'
  }[language] || labelFor('1-10',format)+' · '+format(n))
  const button=(value,title,subtitle)=> <button type="button" key={value} data-level={value}
    aria-pressed={value===level} onClick={()=>selectMode(value)}>
    <span>{title}{subtitle && <small dir="auto">{subtitle}</small>}</span>
    {subtitle && level===value && <Check size={18} aria-hidden="true"/>}
  </button>
  return <div className="practice-choices">
    <div className="order-choices">
      {button('1-10',names[0],questionLabel(55))}
      {button('ordered',names[1],questionLabel(100))}
    </div>
    <p dir="auto">{names[2].split(/(\p{Nd}+ × \p{Nd}+)/u).map((part,i)=>i%2?<bdi key={i} dir="ltr">{part}</bdi>:part)}</p>
    <div className="range-choices">
      {['1-5','6-10'].map(v=>button(v,<bdi dir="ltr">{labelFor(v,format)}</bdi>))}
    </div>
    <div className="table-choices">
      {practiceRanges.slice(3).map(v=>button(v,<bdi dir="ltr">{labelFor(v,format)}</bdi>))}
    </div>
    {unlocked && button('1-100',<bdi dir="ltr">{labelFor('1-100',format)}</bdi>)}
  </div>
}
