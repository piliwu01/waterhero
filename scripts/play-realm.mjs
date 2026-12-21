// node --import tsx scripts/play-realm.mjs [--check]，僅在本機記憶體建立試玩班級。
import {school,key} from '../tests/cloudFixture.ts'
import {formation,enemies} from '../src/arena/duel.js'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const check=process.argv.includes('--check')
const db=school(),group=key('arena-class:測試班')
const server=await preview({preview:{host:'127.0.0.1',port:5225,strictPort:true}})
let browser
try{
 const errors=[]
 browser=await chromium.launch({channel:'chrome',headless:check})
 const p=await browser.newPage({viewport:check?{width:1366,height:768}:null,hasTouch:check})
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 let answers=[]
 await p.route('**/api/*',async route=>{
  const req=route.request()
  const res=await db.serve('a',new Request(req.url(),{method:'POST',headers:{...req.headers(),origin:new URL(req.url()).origin},body:req.postData()}))
  const body=await res.text()
  if(check&&req.url().endsWith('/arena')&&res.ok&&JSON.parse(body).quiz)answers=JSON.parse(body).quiz.map(q=>q.answer)
  await route.fulfill({status:res.status,contentType:'application/json',body})
 })
 await db.serve('a',new Request('https://game.test/api/arena',{method:'POST',headers:{origin:'https://game.test','x-waterhero':'1','content-type':'application/json'},body:JSON.stringify({key:key('a'),op:'list'})}))
 for(const [i,streak] of [3,5,10].entries()){
  const actor=key('demo-'+i),ids=enemies[i].slice(2),team={ids,pos:formation(ids)}
  const name='好漢 00'+(i+2),reign=crypto.randomUUID()
  db.sql.exec('INSERT INTO arena_players(actor,grp) VALUES (?,?)',actor,group)
  db.sql.exec('INSERT INTO arena_rings VALUES (?,?,?,?)',group,i,actor,JSON.stringify({team,name,reign,streak,best:streak,defenses:streak,slayer:i===0}))
  db.sql.exec('INSERT INTO arena_week VALUES (?,?,?,?,?)',group,actor,Math.floor((Date.now()-88*3600000)/604800000),1,streak)
  if(i===2){
   const report={...team,foe:team,ring:i,op:i,score:5,attacker:name,name:'好漢 001',seed:123,actions:[]}
   db.sql.exec('INSERT INTO arena_news VALUES (?,?,?)',key('a'),group,JSON.stringify({reign,report}))
  }
 }
 await p.goto('http://127.0.0.1:5225/waterhero/')
 await p.locator('.title-start').click()
 await p.getByText('略過全部',{exact:true}).first().click()
 await p.locator('.captain-confirm').click()
 await p.locator('.realm-open').waitFor()
 if(!check)await p.waitForEvent('close',{timeout:0})
 else{
  mkdirSync('work/realm',{recursive:true})
  p.setDefaultTimeout(9000)
  const frame=p.frameLocator('iframe.arena-frame, .arena-shell iframe')
  const press=k=>frame.locator('[data-go="'+k+'"]').click()
  const act=k=>frame.locator('[data-act="'+k+'"]').first().click()
  async function screens(name){
   for(const width of [390,1024,1920,1366]){
    await p.setViewportSize({width,height:width===390?844:width===1920?1080:768})
    await p.waitForTimeout(200)
    const box=await p.locator('.realm-open').boundingBox()
    assert(box.x>=0&&box.x+box.width<=width+1)
    assert(await frame.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+1),name+width)
    await p.screenshot({path:'work/realm/'+name+width+'.png'})
   }
   console.log(name)
  }
  await p.locator('.realm-alert').click()
  await frame.locator('.g3').waitFor()
  await screens('glory')
  await act('weekly');await frame.getByText('好漢 004',{exact:true}).last().waitFor()
  await act('close');await act('revenge');await frame.locator('canvas').waitFor()
  await act('home');await act('ack');await frame.locator('.loss').waitFor({state:'detached'});await act('exit')
  await p.locator('.realm-open').click()
  await press('new');await frame.locator('.trail').waitFor()
  await screens('map')
  await press('route:0');await frame.locator('.exam-sheet').waitFor()
  await screens('quiz')
  for(let i=0;i<3;i++){await press('answer:'+answers[i]);await press('next')}
  await press('pause');await press('exit')
  await p.locator('.realm-open').click();await frame.locator('canvas').waitFor()
  await p.waitForTimeout(1000)
  await p.screenshot({path:'work/realm/fight.png'})
  await frame.locator('.power').first().waitFor({timeout:35000})
  await screens('pick')
  await press('pick:1');await frame.locator('.trail').waitFor()
  await press('exit');await p.locator('.realm-open').click()
  await frame.getByText('第 2 層　擇路而行').waitFor()
  await press('book');await frame.locator('dialog .power').waitFor()
  await press('close');await press('exit')
  assert.deepEqual(errors,[])
  console.log('realm ok')
 }
}finally{await browser?.close();db.close();await server.close()}
