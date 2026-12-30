import {school} from '../tests/cloudFixture.ts'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({server:{host:'127.0.0.1',port:5205,strictPort:true}})
const db=school()
let browser
const errors=[]
try{
 await server.listen()
 browser=await chromium.launch({channel:'chrome'})
 async function login(id){
  const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:768}})
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  p.on('dialog',d=>d.accept())
  await p.route('**/api/*',async r=>{
   const req=r.request()
   // 僅測教師頁導覽，不替換題庫。帳號與存檔使用測試用 SQLite。
   if(req.url().endsWith('/api/bank'))return r.fulfill({json:{version:'builtin',count:100}})
   const res=await db.serve(id,new Request(req.url(),{method:'POST',headers:{...req.headers(),origin:new URL(req.url()).origin},body:req.postData()}))
   const body=await res.text()
   if(!res.ok)console.log('err',res.status,body.slice(0,120))

   await r.fulfill({status:res.status,contentType:'application/json',body})
  })
  await p.goto('http://127.0.0.1:5205/waterhero/')
  await p.locator('.title-start').click()
  return p
 }
 const p=await login('a')
 const click=async selector=>p.locator(selector).first().click()
 const wait=ms=>p.waitForTimeout(ms)
 const snap=async name=>p.screenshot({path:'work/mentor-'+name+'.jpg',quality:85})
 const widths=async name=>{
   for(const width of [390,1024,1920,1366]){
    await p.setViewportSize({width,height:width===390?844:width===1920?1080:768});await wait(165)
    const result=await p.locator('.mentor article').evaluate(e=>{
     const r=e.getBoundingClientRect(),f=document.querySelector('.mentor-focus')
     return [Math.round(r.left),Math.round(r.top),Math.round(innerHeight-r.bottom),e.clientWidth-e.scrollWidth,f.hidden]
    })
    if(result.slice(0,4).some(n=>n< -1))throw Error(JSON.stringify(result))
    assert.equal(result[4],false,name+' '+width+' 找不到教學目標')
    if([390,1366].includes(width))await snap(name+width)
   }
 }
 const step=async(title,check)=>{
   await p.locator('.mentor h2',{hasText:title}).waitFor()
   console.log(await p.locator('.mentor h2').innerText())
   if(check)await widths(check)
   await click('.mentor-go')
 }
 const skip=async()=>p.locator('.mentor footer').getByText('略過本頁').click()
 await step('寨主','setup')
 await step('江湖名號')
 await click('.captain-confirm')
 await step('跟著我','map')
 await step('回江山圖')
 await step('第一步','node')
 await step('整裝出發')
 await p.locator('.mentor').waitFor();if(await p.locator('.fork-roads').count()){await step('行軍路線')
 await p.getByText('走官道，直接入關').click()}
 await step('接下懸賞')
 await click('.cap-answer')
 await p.locator('.mentor').waitFor()
 const clock=()=>p.locator('.time-text').innerText()
 const before=await clock()
 await wait(1350)
 assert.equal(before,await clock())
 await step('先答','quiz')
 await step('正確答案')
 for(let i=0;i<5;i++){
   const index=await p.evaluate(()=>{const q=window.__wh.game.run.currentQuestion;return [...document.querySelectorAll('.quiz .option span')].findIndex(e=>e.textContent===q.options[q.answer])})
   await p.locator('.quiz .option').nth(index).click()
   await click('.feedback .btn')
 }
 await step('本波軍心')
 await click('.summary .btn')
 await step('銀兩','prep')
 await step('敲鐘轉陣')
 // 固定首轉能出兵，以免隨機盤面中斷教學測試。
 await p.evaluate(()=>{
   const r=window.__wh.game.run,spin=r.doSpin.bind(r)
   r.doSpin=()=>{
     const grid=spin()
     for(let i=0;i<grid.length;i++)grid[i]={kind:'troop',faction:['bu','ma','shui'][Math.floor(i/3)]}
     return grid
   }
 })
 await click('.machine-ctrl .primary')
 await wait(900)
 if((await p.locator('.mentor h2').innerText()).includes('先看轉出')){
   await step('先看轉出')
   await step('微移')
   await step('確認出兵')
   await click('.machine-ctrl .primary')
 }
 await step('排好隊伍','deploy')
 await step('準備開戰')
 assert.ok(await p.evaluate(()=>window.__wh.game.run.battle.aliveCount>0))
 await click('.go-btn')
 await p.locator('.mentor h2',{hasText:'守住寨門'}).waitFor()
 const t=()=>p.evaluate(()=>window.__wh.game.run.battle.time)
 const at=await t();await wait(1200);assert.equal(at,await t())
 await step('守住寨門')
 await step('看準','battle')
 await step('危急')
 await wait(500)
 assert.ok(await t()>at)
 await click('.mentor-help');await skip()
 await p.evaluate(()=>{
   const g=window.__wh.game,b=g.run.battle
   b.queue=[];for(const e of b.enemies)e.alive=false
 })
 await step('下一波怎麼準備')
 await p.evaluate(()=>window.__wh.game.ctx.exit())
 await click('.mentor-tasks')
 await snap('tasks')
 assert.match(await p.locator('.mentor-list').innerText(),/6 \/ 10/)
 await click('.mentor-list header button')
 await click('.recruit-open')
 await step('用招賢令','recruit')
 await step('單抽')
 await step('卡冊與紀錄')
 await p.getByText(/招募一次/).click()
 await p.locator('.rc-results').waitFor()
 await p.locator('.recruit nav').getByText('武將卡冊').click()
 await step('查看武將卡冊')
 await click('.rc-grid button')
 await step('信物怎麼用')
 await p.locator('.recruit nav').getByText('名場面').click()
 await step('重溫名場面')
 await p.locator('.recruit nav').getByText('招賢紀錄').click()
 await step('核對招賢令')
 await click('.recruit header button')
 await p.locator('.atlas-dock button',{hasText:'好漢圖鑑'}).click()
 await step('認識梁山')
 await click('button.gallery-item')
 await step('查看武將')
 await p.locator('.cloud-state',{hasText:'已同步'}).waitFor()
 const b=await login('a')
 await b.locator('.mentor-help').waitFor()
 assert.equal(await b.locator('.mentor').count(),0)
 console.log(await b.locator('.mentor-tasks').innerText(),await b.locator('.recruit-open small').innerText())
 const teacher=await login('t')
 await teacher.getByText('略過全部').click()
 await teacher.locator('.captain-confirm').click()
 await teacher.locator('.vault-open').click()
 await teacher.locator('.cd .mentor-help').click()
 await teacher.getByText('先找學生').waitFor()
 await teacher.getByText('略過本頁').click()
 await teacher.locator('.cd header button').click()
 await teacher.locator('.bank-open').click()
 await teacher.locator('.bank .mentor-help').click()
 await teacher.locator('.mentor h2',{hasText:'管理全校題庫'}).waitFor()
 await teacher.getByText('略過本頁').click()
 await teacher.locator('.bank header button').click()
 await teacher.locator('.raid-open').click()
 await teacher.locator('.raid .mentor-help').click()
 await teacher.locator('.mentor h2',{hasText:'建立全班討伐'}).waitFor()
 assert.equal(await b.locator('.mentor-tasks').innerText(),'新手任務 ✓')
 assert.equal(await b.locator('.recruit-open small').innerText(),'20')
 for(const [name,title] of [['聚義廳','永久升級'],['錯題本','錯題復仇'],['梁山紀事','重讀梁山'],['死守梁山','挑戰死守'],['全班討伐','加入老師']]){
   await b.locator('.atlas-dock button',{hasText:name}).click()
   await b.locator('.mentor h2',{hasText:title}).waitFor()
   console.log('page',name)
   await b.locator('.mentor').getByText('略過本頁').click()
   if(await b.locator('.modal').count())await b.locator('.modal').getByText('關閉',{exact:true}).click()
   else await b.keyboard.press('Escape')
 }
 await b.locator('.mentor-tasks').click()
 await b.locator('.mentor-list input').uncheck()
 await b.locator('.mentor-list header button').click()
 await b.locator('.cloud-state',{hasText:'已同步'}).waitFor()
 const c=await login('a')
 await c.locator('.mentor-tasks').click()
 assert.equal(await c.locator('.mentor-list input').isChecked(),false)
 assert.deepEqual(errors,[])
 console.log('PASS')
 }catch(e){
 console.log(e)
 for(const [i,c] of browser.contexts().entries())await c.pages()[0]?.screenshot({path:'work/mentor-err'+i+'.jpg'})
 process.exitCode=1
}
finally{await browser?.close();await server.close();db.close()}
