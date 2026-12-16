import assert from 'node:assert/strict'
import test from 'node:test'
import {locales} from '../src/i18n.js'
import copy from '../src/locales/analytics.js'
import {landing} from '../src/analytics.js'

const home='https://avocadohead.github.io/multiply/'
test('analytics has separate consent text in every language',()=>{
  for(const locale of [...locales,'math']) assert.ok(copy[locale]?.trim(),locale)
})

test('only approved public attribution reaches the page view',()=>{
  const campaign='?utm_source=reddit&utm_medium=social&utm_campaign=times_tables&utm_content=sideproject'
  const info=landing(home+campaign+'&fbclid=discard#challenge=66000','https://old.reddit.com/r/name?id=private')
  assert.deepEqual(info,{page_title:'Multiply · Times Tables',page_location:home+campaign,
    page_referrer:'https://reddit.com/'})
  const other=landing(home+'?utm_source=jane&utm_content=jane%40example.com#ranking=human-10',
    'https://notreddit.com/private')
  assert.equal(other.page_referrer,'')
  assert.equal(other.page_location,home)
  for(const suffix of ['?code=x','?error_description=x','#access_token=x','#group=x','?state=x','?token=x']) {
    assert.equal(landing(home+suffix,''),null)
  }
  for(const url of ['http://localhost:3000/','https://avocadohead.github.io/other/','https://example.com/multiply/']) {
    assert.equal(landing(url,''),null)
  }
})

test('withdrawal clears queued events, even across tabs and during tag download',async t=>{
  const listeners={},scripts=[],prefs=new Map()
  const globals={
    window:{addEventListener:(name,fn)=>{listeners[name]=fn}},
    location:new URL(home),
    document:{head:{append:script=>{
      // The real Google tag can send an implicit view during initialization.
      const commands=window.dataLayer.map(args=>Array.from(args))
      assert.deepEqual(commands.map(([op])=>op),['consent','set','js','config'])
      const defaults=commands[1][1]
      assert.equal(defaults.send_page_view,false)
      assert.equal(defaults.cookie_path,'/multiply/')
      assert.equal(defaults.page_location,home)
      assert.deepEqual(commands[3][2],defaults)
      scripts.push(script)
    }},createElement:()=>({}),cookie:''},
    localStorage:{getItem:key=>prefs.get(key),setItem:(key,value)=>prefs.set(key,value),removeItem:key=>prefs.delete(key)}
  }
  for(const [key,value] of Object.entries(globals)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key])
  }
  const {initAnalytics,setAnalytics,measurePractice}=await import('../src/analytics.js?withdrawal')
  const events=()=>window.dataLayer.filter(args=>args[0]==='event').map(args=>args[1])
  initAnalytics()
  assert.equal(scripts.length,0)
  setAnalytics(true)
  measurePractice('start')
  assert.equal(scripts.length,1)
  prefs.clear()
  listeners.storage({key:null})
  scripts[0].onload()
  assert.deepEqual(events(),[])
  setAnalytics(true)
  listeners.pageshow()
  measurePractice('study')
  setAnalytics(false)
  measurePractice('finish')
  assert.deepEqual(events(),['page_view','study_open'])
  assert.equal(scripts.length,1)
})
