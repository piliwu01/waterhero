// 軍師密令、錯題魔王、每週軍情：模擬班級帳號＋SQLite，檢查 4 種寬度
import {school,key} from '../tests/cloudFixture.ts'
import {freshSave} from '../src/save/save.ts'
import data from '../public/questions.json' with {type:'json'}
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('work/quest',{recursive:true})
const port=5391,server=await createServer({cacheDir:'work/.vite-'+port,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true}})
const db=school(),errors=[];let b
// 題庫有題幹相同的題目，要連選項一起比對
const spot=async(p,css,text)=>(await p.locator(css).allTextContents()).findIndex(s=>s.slice(1).trim()===text.trim())
const moved=new Set()
async function lookup(p,text,choice){
 const t=await p.locator(text).textContent(),all=(await p.locator(choice).allTextContents()).join('｜')
 const q=data.questions.find(q=>q.text===t&&q.options.every(o=>all.includes(o)));assert(q,t);moved.add(q.options.every((o,i)=>all.split('｜')[i].endsWith(o)));return q
}
try{
 await db.call('a',{op:'save',save:{...freshSave(),cleared:[1]},credits:[]})
 await server.listen();b=await chromium.launch({channel:'chrome'})
 async function login(id){
  const p=await(await b.newContext({viewport:{width:1024,height:768},reducedMotion:'reduce'})).newPage()
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept())
  await p.route('**/api/*',async r=>{
   const q=r.request(),res=await db.serve(id,new Request(q.url(),{method:'POST',headers:{...q.headers(),origin:new URL(q.url()).origin,cookie:'quizspirit_raid_session='+id},body:q.postData()}))
   await r.fulfill({status:res.status,contentType:'application/json',body:await res.text()})
  })
  await p.goto(`http://127.0.0.1:${port}/waterhero/`);await p.locator('.title-start').click()
  await p.locator('.mentor').getByText('略過全部').click();await p.locator('.captain-confirm').click();await p.locator('.cloud-state').waitFor()
  return p
 }
 // 不可橫向溢出，按鈕高度至少 42 像素
 async function sizes(p,name,root,buttons=true){
  for(const [w,h] of [[390,844],[1366,768],[1920,1080],[1024,768]]){
   await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200)
   await p.screenshot({path:`work/quest/${name}-${w}.png`})
   const bad=await p.locator(root).evaluate((e,buttons)=>{
    const out=[]
    if(e.scrollWidth-e.clientWidth>1)out.push('溢出 '+(e.scrollWidth-e.clientWidth))
    for(const x of buttons?e.querySelectorAll('button'):[]){const r=x.getBoundingClientRect();if(!r.width)continue
     if(r.height<41.5||r.left<-1||r.right>innerWidth+1||x.scrollWidth-x.clientWidth>2)out.push(x.textContent.trim().slice(0,12)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+Math.round(r.left))}
    return out},buttons)
   if(bad.length){errors.push(name+w+' '+bad.join('｜'));console.log(name,w,bad.join('｜'))}
  }
 }
 const [t,a]=await Promise.all([login('t'),login('a')])
 // 老師發布
 await sizes(t,'dock-teacher','.atlas-dock')
 await t.locator('.quest-open').click();await t.getByText('＋ 發布新密令').click()
 await t.getByLabel('密令名稱').fill('第三課閱讀複習');await t.getByLabel('題數').selectOption('5')
 await t.locator('.quest-checks').first().locator('input').check()
 await t.getByRole('button',{name:'抽題',exact:true}).click();assert.equal(await t.locator('.quest-pick').count(),5)
 const first=await t.locator('.quest-pick summary').first().innerText();await t.getByText('換一題').first().click()
 assert.notEqual(await t.locator('.quest-pick summary').first().innerText(),first)
 await sizes(t,'compose','.quest');await t.getByText('發布密令').click();await t.getByText('已發布「第三課閱讀複習」').waitFor()
 console.log('老師發布完成')
 // 學生作答：第 1 題答錯，中途離開再接續
 await a.reload();await a.locator('.title-start').click();await a.locator('.quest-open.waiting').waitFor()
 await sizes(a,'dock-student','.atlas-dock');await a.locator('.quest-open').click();await a.locator('.quest-card.todo').waitFor()
 await sizes(a,'list','.quest');await a.getByRole('button',{name:'開始'}).click()
 async function answer(right,check){
  const q=await lookup(a,'.quest-text','.quest-option')
  await a.locator('.quest-option').nth(await spot(a,'.quest-option',q.options[right?q.answer:(q.answer+1)%4])).click();await a.locator('.quest-next').waitFor()
  const said=(await a.locator('.quest-why b').innerText()).match(/正解是 (.)/)?.[1],good=await a.locator('.quest-option.right').innerText()
  assert.equal(good.slice(1).trim(),q.options[q.answer].trim());if(!right)assert.equal(said,good[0])
  if(check)await sizes(a,'answer','.quest')
  await a.locator('.quest-next').click();return q.id
 }
 const missed=await answer(false,true);await answer(true)
 await a.locator('.quest header button').click();await a.locator('.quest-open').click();await a.getByRole('button',{name:'接著做'}).click()
 for(let i=0;i<3;i++)await answer(true)
 assert.equal(await a.locator('.quest-score strong').innerText(),'4 / 5');assert((await a.locator('.quest-score').innerText()).includes('招賢令 +2'))
 await sizes(a,'score','.quest');await a.getByRole('button',{name:'返回列表'}).click();await a.locator('.quest-card').waitFor()
 await a.locator('.quest header button').click();await a.waitForTimeout(400);assert(await a.locator('.quest-open small').isHidden())
 let saved=await db.call('a',{op:'load'});assert.deepEqual(saved.save.wrongBook,{[missed]:1});assert.equal(saved.save.albums['player:'+key('a')].tickets,await a.locator('.recruit-open small').innerText().then(Number))
 console.log('學生作答完成')
 // 老師看成績
 await t.getByText('看成績').click();await t.locator('.study-table').waitFor();const text=await t.locator('.quest').innerText()
 assert(text.includes('完成 1 / 2 人')&&text.includes('首次答對率 80%')&&text.includes('4 / 5'));await sizes(t,'report','.quest');await t.locator('.quest header button').click()
 // 錯題魔王
 await t.locator('.raid-open').click();await t.getByLabel('題目來源').locator('option').nth(1).waitFor({state:'attached'});await t.getByLabel('題目來源').selectOption('測試班');await sizes(t,'raid-host','.raid-panel')
 await t.getByText('建立討伐房').click();await t.getByText('收錄測試班最常錯的 1 題').waitFor()
 const code=(await t.locator('.raid-score b').first().innerText()).replace(/\D/g,'')
 await a.locator('.raid-open').click();for(let i=0;i<3;i++)await a.locator('.raid-roster button').nth(i).click()
 await a.getByLabel('房號',{exact:true}).fill(code);await a.getByText('加入討伐').click();await a.getByText('已報到').waitFor()
 await t.locator('.raid-toggle:not([disabled])').click();await a.locator('.raid-choice').first().waitFor()
 let mended=false
 for(let i=0;i<10&&!mended;i++){
  const q=await lookup(a,'.raid-content h3','.raid-choice')
  const at=await spot(a,'.raid-choice',q.options[q.answer])
  await a.waitForTimeout(1250);await a.locator('.raid-choice').nth(await spot(a,'.raid-choice',q.options[q.id===missed?q.answer:(q.answer+1)%4])).click();await a.getByText('下一題').waitFor()
  assert((await a.locator('.raid-content').innerText()).includes('正解 '+'ABCD'[at]+'　'+q.options[q.answer]))
  mended=await a.locator('.raid-mended').count()>0;assert.equal(mended,q.id===missed)
  if(!mended)await a.getByText('下一題').click()
 }
 assert(mended);await a.waitForTimeout(300);saved=await db.call('a',{op:'load'});assert.equal(saved.save.reviewStreaks[missed],true);assert.deepEqual(Object.keys(saved.save.wrongBook),[missed])
 await t.locator('.rp-title h2').waitFor();assert((await t.locator('.rp-title h2').innerText()).startsWith('錯題魔王'));await sizes(t,'raid-stage','.rp-stage',false)
 assert(moved.has(false),'選項應有換位')
 console.log('錯題魔王完成')
 // 每週軍情
 await a.locator('.raid header button',{hasText:'回地圖'}).click();await a.locator('.weekly-open').click();await a.locator('.week-go').waitFor()
 await sizes(a,'weekly','.week-entry');await a.locator('.week-go').click()
 const run=f=>a.evaluate(f)
 async function wave(){
  await a.locator('.quiz .option').first().waitFor()
  for(let i=0;i<5;i++){const n=await run(()=>{const q=window.__wh.game.run.currentQuestion;return q.options[q.answer]});await a.locator('.quiz .option').nth(await spot(a,'.quiz .option',n)).click();await a.locator('.feedback .btn').click()}
  await a.locator('.summary .btn').last().click();await run(()=>{const g=window.__wh.game;if(!g.run.army.size)g.run.summonHero(g.run.unlocked[0]);g.update()})
  await a.locator('.go-btn').click();await a.waitForTimeout(300)
  if(await a.locator('.modal .btn',{hasText:'直接開戰'}).count())await a.locator('.modal .btn',{hasText:'直接開戰'}).click()
  await a.waitForTimeout(300);await run(()=>{const x=window.__wh.game.run.battle;x.queue=[];x.enemies.forEach(e=>e.alive=false)})
 }
 await wave();await a.locator('.wave-result .week-rule').waitFor();await sizes(a,'weekly-wave','.wave-result')
 await a.waitForTimeout(400);await a.reload();await a.locator('.title-start').click();await a.locator('.weekly-open').click();await a.getByText('接續第 2 波').click();await a.locator('.quiz .option').first().waitFor()
 assert.equal(await run(()=>window.__wh.game.run.wave),1)
 // 直接跳到最後一波，驗證過關結算與獎勵
 await run(()=>{window.__wh.game.run.wave=5});await wave();await a.waitForTimeout(500)
 await run(()=>{const x=window.__wh.game.run.battle;if(x){x.challenge=undefined;x.queue=[];x.enemies.forEach(e=>e.alive=false)}})
 await a.locator('.result').waitFor();await sizes(a,'weekly-result','.result');assert((await a.locator('.result').innerText()).includes('過關'))
 await a.waitForTimeout(500);saved=await db.call('a',{op:'load'})
 assert(saved.save.albums['player:'+key('a')].claims.some(c=>c.startsWith('weekly:')));assert.deepEqual(saved.save.cleared,[1]);assert.deepEqual(saved.save.records??{},{})
 await a.locator('.result .btn',{hasText:'回大廳'}).click();await a.locator('.weekly-open').click();await a.getByText('本週獎勵已領取').waitFor()
 console.log('每週軍情完成')
 assert.deepEqual(errors,[]);console.log('QUEST OK')
}catch(e){console.log('ERRORS',errors);for(const [i,c] of (b?.contexts()??[]).entries())await c.pages()[0]?.screenshot({path:`work/quest/fail-${i}.png`}).catch(()=>{});throw e}
finally{await b?.close();await server.close();db.close()}
