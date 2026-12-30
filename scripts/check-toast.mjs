// 提示訊息的位置：各畫面、四種寬度下，不擋點擊、不互相重疊、不超出畫面
import {school} from '../tests/cloudFixture.ts'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('work/health',{recursive:true})
const port=5381,server=await createServer({cacheDir:'work/.vite-'+port,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true}})
const db=school(),errors=[];let b
try{
 await server.listen();b=await chromium.launch({channel:'chrome'})
 const p=await(await b.newContext({viewport:{width:1024,height:768}})).newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/api/*',async r=>{const q=r.request(),res=await db.serve('a',new Request(q.url(),{method:'POST',headers:{...q.headers(),origin:new URL(q.url()).origin},body:q.postData()}));await r.fulfill({status:res.status,contentType:'application/json',body:await res.text()})})
 async function measure(name){
  for(const [w,h] of [[390,844],[1024,768],[1366,768],[1920,1080]]){
   await p.setViewportSize({width:w,height:h});await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(250)
   const o=await p.evaluate(async()=>{
    document.querySelectorAll('.toast').forEach(t=>t.remove())
    const {toast}=await import('/waterhero/src/ui/dom.ts')
    toast('新手任務「布陣後開戰」完成\n招賢令 +1（現有 15 枚）',4000);toast('林沖 得到印記「先登」：每波第一次出手必定重擊，並推開敵人',4000)
    await new Promise(r=>setTimeout(r,450))
    const box=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom}}
    const hit=(a,c)=>a.l<c.r-1&&a.r>c.l+1&&a.t<c.b-1&&a.b>c.t+1
    const [x,y]=[...document.querySelectorAll('.toast')].map(box)
    const seen=[...document.querySelectorAll('button')].filter(e=>e.checkVisibility()&&!e.disabled&&!e.matches('.mentor-help')).map(e=>[e.textContent.trim().slice(0,10),box(e)])
    return {stack:!hit(x,y),fit:[x,y].every(t=>t.l>=0&&t.r<=innerWidth&&t.t>=0&&t.b<=innerHeight),
     through:[x,y].every(t=>!document.elementFromPoint((t.l+t.r)/2,(t.t+t.b)/2)?.closest('.toast')),
     covers:seen.filter(([,c])=>hit(x,c)||hit(y,c)).map(([n])=>n)}})
   await p.screenshot({path:`work/health/toast-${name}-${w}.png`})
   console.log(name,w,JSON.stringify(o.covers));assert(o.stack&&o.fit&&o.through,JSON.stringify(o))
  }
  await p.evaluate(()=>document.querySelectorAll('.toast').forEach(t=>t.remove()));await p.setViewportSize({width:1024,height:768})
 }
 await p.goto(`http://127.0.0.1:${port}/waterhero/`);await p.locator('.title-start').click();await p.locator('.mentor').getByText('略過全部').click();await p.locator('.captain-confirm').click();await p.locator('.cloud-state').waitFor()
 await measure('大廳')
 await p.locator('.map-volume').first().click();await p.locator('.atlas-go').click();await p.locator('.bounty-go').click();await p.locator('.cap-answer').first().click()
 await p.locator('.option').first().waitFor();await measure('答題')
 for(let i=0;i<5;i++){const a=await p.evaluate(()=>{const q=window.__wh.game.run.currentQuestion;return [...document.querySelectorAll('.quiz .option span')].findIndex(e=>e.textContent===q.options[q.answer])});await p.locator('.quiz .option').nth(a).click();if(!i)await measure('答後');await p.locator('.feedback .btn').click()}
 await p.locator('.summary .btn').last().click();await p.evaluate(()=>{const g=window.__wh.game;g.run.summonHero(g.run.unlocked[0]);g.update()});await measure('布陣')
 await p.locator('.go-btn').click();await p.waitForTimeout(300);if(await p.locator('.modal .btn',{hasText:'直接開戰'}).count())await p.locator('.modal .btn',{hasText:'直接開戰'}).click()
 await p.waitForTimeout(400);await p.evaluate(()=>{for(const u of window.__wh.game.run.battle.heroes)u.hp=u.maxHp=1e6});await measure('戰鬥')
 await p.evaluate(()=>{const x=window.__wh.game.run.battle;x.queue=[];x.enemies.forEach(e=>e.alive=false)});await p.locator('.wave-result').waitFor();await measure('結算')
 assert.deepEqual(errors,[]);console.log('TOAST OK')
}finally{await b?.close();await server.close();db.close()}
