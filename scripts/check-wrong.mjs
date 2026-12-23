// 擂臺、練習賽與奇境的錯題收錄和解析：模擬班級帳號＋SQLite
import {school,key} from '../tests/cloudFixture.ts'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('work/health',{recursive:true})
const port=5361,server=await createServer({cacheDir:'work/.vite-'+port,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true}})
const db=school(),errors=[];let b
try{
 await server.listen();b=await chromium.launch({channel:'chrome'})
 let quiz
 const login=async id=>{
  const p=await(await b.newContext({viewport:{width:1024,height:768},reducedMotion:'reduce'})).newPage()
  p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/api/*',async r=>{
   const q=r.request(),res=await db.serve(id,new Request(q.url(),{method:'POST',headers:{...q.headers(),origin:new URL(q.url()).origin},body:q.postData()}))
   const body=await res.json()
   if(body.quiz){quiz=body.quiz;quiz[0].explanation='解析測試：先找關鍵句，再比對選項 <b>不可變成粗體</b>。'.repeat(8)}
   await r.fulfill({status:res.status,json:body})
  })
  await p.goto(`http://127.0.0.1:${port}/waterhero/`);await p.locator('.title-start').click()
  await p.locator('.mentor').getByText('略過全部').click();await p.locator('.captain-confirm').click();await p.locator('.cloud-state').waitFor()
  return p
 }
 const p=await login('a'),expected={}
 const book=async()=>{await p.waitForTimeout(400);return (await db.call('a',{op:'load'})).save.wrongBook}
 async function answer(f,attr,i,right){
  const q=quiz[i],choice=right?q.answer:(q.answer+1)%4
  await f.locator(`[${attr}="answer:${choice}"]`).click()
  if(!right)expected[q.id]=(expected[q.id]??0)+1
  const text=await f.locator('#feedback').innerText()
  assert.equal(text.includes('已收進錯題本'),!right)
  assert.equal(await f.locator('#feedback .explain').count(),q.explanation?1:0)
  if(i===0)assert(text.includes('<b>不可變成粗體</b>'))
  assert.deepEqual(await book(),expected)
 }
 async function sizes(f,name){
  for(const [w,h] of [[390,844],[1366,768],[1920,1080],[1024,768]]){
   await p.setViewportSize({width:w,height:h});await p.waitForTimeout(150)
   await f.locator('#feedback .primary').scrollIntoViewIfNeeded()
   await p.screenshot({path:`work/health/${name}-${w}.png`})
   const o=await f.locator('.exam-sheet').evaluate(e=>e.scrollWidth-e.clientWidth);assert(o<=1,name+w+' 溢出 '+o)
   assert((await f.locator('#feedback .primary').boundingBox()).height>=42)
  }
 }
 // 練習賽：錯 2 題、對 3 題
 await p.locator('.arena-open').click()
 let f=p.frameLocator('iframe[title="梁山擂臺"]')
 const go=k=>f.locator(`[data-act="${k}"]`).first().click()
 await go('practice');await go('pick:2');await go('quiz');await f.locator('.exam-sheet').waitFor()
 for(let i=0;i<5;i++){await answer(f,'data-act',i,i>1);if(!i)await sizes(f,'wrong-arena');if(i<4)await go('next')}
 console.log('練習賽收錄',Object.keys(expected).length,'題')
 // 挑戰擂主，答一題就離開也要留下
 await p.reload();await p.locator('.title-start').click();await p.locator('.arena-open').click()
 f=p.frameLocator('iframe[title="梁山擂臺"]')
 await f.locator('.cards').waitFor();await f.locator('[data-act^="ring:"]').first().click();await go('quiz');await f.locator('.exam-sheet').waitFor()
 await answer(f,'data-act',0,false);console.log('挑戰擂主中途離開仍保留')
 await p.reload();await p.locator('.title-start').click();await p.locator('.realm-open').click()
 f=p.frameLocator('iframe[title="梁山奇境"]')
 await f.locator('[data-go="new"]').click();await f.locator('[data-go="route:0"]').click();await f.locator('.exam-sheet').waitFor()
 for(let i=0;i<3;i++){await answer(f,'data-go',i,i===2);if(!i)await sizes(f,'wrong-realm');if(i<2)await f.locator('[data-go="next"]').click()}
 console.log('奇境收錄後共',Object.keys(expected).length,'題')
 await f.locator('[data-go="exit"]').click()
 const n=Object.keys(expected).length
 assert.equal(await p.locator('.atlas-dock button',{hasText:'錯題本'}).innerText().then(t=>Number(t.replace(/\D/g,''))),n)
 await p.locator('.atlas-dock button',{hasText:'錯題本'}).click();assert.equal(await p.locator('.wrong-item').count(),n)
 const rows=await db.call('t',{op:'study',targets:[key('a')]});assert.deepEqual(rows[0].wrong,expected)
 assert.deepEqual(errors,[]);console.log('WRONG OK')
}finally{await b?.close();await server.close();db.close()}
