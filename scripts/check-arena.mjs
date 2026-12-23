import {school} from '../tests/cloudFixture.ts'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('work/arena',{recursive:true})
const local=process.env.ARENA_TEST_URL?null:await preview({preview:{host:'127.0.0.1',port:5212,strictPort:true}})
const site=process.env.ARENA_TEST_URL||'http://127.0.0.1:5212/waterhero/'
const db=school(),errors=[]
let browser
try{
 browser=await chromium.launch({channel:'chrome'})
 const p=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true})
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 let actor='b',answers=[]
 await p.route('**/api/*',async r=>{
  const req=r.request()
  const res=await db.serve(actor,new Request(req.url(),{method:'POST',headers:{...req.headers(),origin:new URL(req.url()).origin},body:req.postData()}))
  if(req.url().endsWith('/arena'))console.log(req.postDataJSON().op,res.status)
  if(req.url().endsWith('/arena')&&req.postDataJSON().ring===0&&res.ok){
   const body=await res.json()
   answers=body.quiz.map(q=>q.answer)
   body.quiz[1].text='擂臺閱讀測試。'.repeat(90)
   body.quiz[1].image='/waterhero/assets/bg/liangshan.webp'
   body.quiz[1].options[0]='這是用來確認長選項能換行的測試文字。'.repeat(5)
   return r.fulfill({json:body})
  }
  await r.fulfill({status:res.status,contentType:'application/json',body:await res.text()})
 })
 await p.addInitScript(realtime=>{
  if(window===window.parent)return
  Object.defineProperty(navigator,'deviceMemory',{value:2})
  if(realtime)return
  const frame=requestAnimationFrame.bind(window)
  let stamp=0
  window.requestAnimationFrame=fn=>frame(now=>fn(stamp=Math.max(now,stamp+95)))
 },!!process.env.ARENA_REALTIME)
 const f=p.frameLocator('iframe[title="梁山擂臺"]')
 const click=k=>f.locator('[data-act="'+k+'"]').first().click()
 async function enter(id){
  actor=id
  await p.goto(site)
  await p.locator('.title-start').click()
  await p.getByText('略過全部',{exact:true}).first().click()
  await p.locator('.captain-confirm').click()
  await p.locator('.arena-open').waitFor()
  for(const width of [390,1024,1920,1366]){
   await p.setViewportSize({width,height:width===390?844:width===1920?1080:768})
   await p.waitForTimeout(180)
   const x=await p.locator('.arena-open').boundingBox()
   console.log('入口',width,x)
   assert(x.x>=-1&&x.x+x.width<=width+1)
  }
  await p.locator('.arena-open').click()
  await f.locator('.cards').waitFor()
 }
 await enter('b')
 await click('defense');await click('swap:1');await click('set:1:likui');await click('register')
 await f.getByText('我的防守',{exact:true}).waitFor()
 await click('exit')
 await p.context().clearCookies()
 await p.evaluate(()=>localStorage.clear())
 await enter('a')
 for(const width of [390,1366,1920,1024]){
  await p.setViewportSize({width,height:width===390?844:width===1920?1080:768})
  await p.waitForTimeout(180)
  await p.screenshot({path:'work/arena/online'+width+'.png'})
  assert(await f.locator('body').evaluate(el=>el.scrollWidth<=innerWidth+1))
  await click('peer:0')
  await f.locator('canvas').waitFor()
  assert.equal(await f.locator('canvas').getAttribute('width'),'896')
  await click('home')
 }
 const session=await p.context().newCDPSession(p)
 await session.send('Performance.enable')
 for(let i=0;i<Number(process.env.ARENA_ROUNDS||4);i++){
  await click('peer:0');await click('quiz')
  for(let j=0;j<5;j++){await click('answer:0');await click('next')}
  if(!i){await click('speed');await click('order:assault')}
  await f.getByText('已保存雙方戰報').waitFor({timeout:30000})
  if(!i){
   const original=await f.locator('table').innerText()
   await click('watch');await f.locator('table').waitFor({timeout:30000})
   assert.equal(await f.locator('table').innerText(),original)
  }
  await click('home')
  const mem=await session.send('Runtime.getHeapUsage')
  console.log('完成',i+1,'JS MiB',Math.round(mem.usedSize/1048576),'DOM',await p.locator('*').count())
 }
 await click('log');await click('onlineReplay:0');await click('quit');await f.locator('dialog [data-act=home]').click()
 await click('ring:0')
 await p.waitForTimeout(450)
 await p.screenshot({path:'work/arena/deploy.png'})
 await click('quiz')
 for(const width of [390,1366,1920,1024]){
  await p.setViewportSize({width,height:width===390?844:width===1920?1080:768})
  await p.waitForTimeout(200)
  const metrics=await f.locator('.exam-sheet').evaluate(el=>{
    const b=el.getBoundingClientRect()
    return [Math.abs(innerWidth-b.width),Math.abs(innerHeight-b.bottom),el.scrollWidth-el.clientWidth]
  })
  assert(metrics.every(n=>n<=1),JSON.stringify(metrics))
  await p.screenshot({path:'work/arena/quiz'+width+'.png'})
 }
 for(let j=0;j<5;j++){
  if(j===1){
   await f.locator('.question').evaluate(img=>img.decode())
   assert(await f.locator('.exam-sheet').evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth<=el.clientWidth+1))
  }
  await click('answer:'+answers[j]);await click('next')
 }
 await click('order:guard')
 await click('pause')
 assert.equal(await f.locator('.food-row .food').count(),12)
 await p.screenshot({path:'work/arena/food.png'})
 await click('pause')
 await f.locator('#sync').filter({hasText:/守住|登上/}).waitFor({timeout:40000})
 await click('home');await click('practice');await click('pick:2');await click('quiz')
 for(let j=0;j<5;j++){await click('answer:1');await click('next')}
 await click('pause');await click('cinema');await click('pause')
 await f.locator('table').waitFor({timeout:40000})
 await click('home');await click('log');await click('replay:0')
 await click('quit');await f.locator('dialog [data-act=home]').click()
 await click('exit');await p.locator('.arena-shell').waitFor({state:'detached'})
 assert.deepEqual(errors,[])
 console.log('arena ok')
}finally{await browser?.close();db.close();await local?.close()}
