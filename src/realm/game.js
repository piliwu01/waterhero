import './realm.css'
import {heldOptions} from '../core/options'
import {BattleView} from '../render/battleView'
import {Expedition,powers,effects} from './battle'
import {title} from '../arena/duel'
import {releaseArenaArt} from '../ui/portrait'
import {sfxOn,playHit} from '../ui/sfx'

const paths={
 battle:['山道遭遇','勝得 20 兩與祕笈'],elite:['精兵攔路','強敵 · 勝得 50 兩與祕笈'],
 mid:['關隘 · 兀顏延壽','第五層守將'],final:['決戰 · 方臘','擊敗他闖出奇境'],
 hidden:['隱王 · 白額虎','勝得 80 兩與雙重祕笈'],rest:['松林歇腳','全隊體力回滿'],
 shop:['行腳商人','花 30 兩選祕笈'],mystery:['探訪古洞','失傳祕笈或帶傷取銀']}
const button=(act,label,cls='')=>'<button class="'+cls+'" data-go="'+act+'">'+label+'</button>'
const schools=['狂戰','法術','召喚','生存']
export function enter({send,screen,head,escapeText,music,img,sound,missed,notes}){
 document.body.classList.add('expedition')
 document.title='梁山奇境'
 let state,quiz,choices=[],view,busy=false
 const modal=document.querySelector('dialog')
 const exit=button('exit','‹ 江山圖')
 function card(id,owned=false){
  const n=state.levels[id],lv=owned?n:Math.min(3,n+(state.node==='hidden'?2:1))
  const icon='<i style="background-position:'+id%6*20+'% '+Math.floor(id/6)*100/3+'%"></i>'
  return icon+'<span><small>'+schools[Math.floor(id/6)]+'流 · '+(n&&!owned?n+' → ':'')+lv+' 級</small><b>'+powers[id]+'</b>'+effects[id]+'</span>'
 }
 function stop(){
  view?.stop();view=null;music(false);releaseArenaArt()
 }
 async function request(action,index){
  const response=await send('realm',{action,index,choices,rev:state?.rev??0})
  state=response.state
  if(state?.phase==='quiz'&&!response.quiz)return request('quiz')
  if(response.quiz){quiz=response.quiz;choices=[]}
  draw()
 }
 async function run(action,index){
  if(busy)return
  busy=true
  try{await request(action,index)}
  catch(e){
   stop()
   head.innerHTML=exit
   screen.className=''
   screen.innerHTML='<div class="panel">'+escapeText(e.message)+' '+button('load','重新讀取')+'</div>'
  }finally{busy=false}
 }
 function draw(){
  stop()
  screen.className='journey'
  window.scrollTo(0,0)
  const s=state
  head.innerHTML=exit+'<h2>梁山奇境</h2>'+(s?button('book','祕笈 '+s.levels.reduce((a,b)=>a+b,0)):sound())
  if(!s||['won','lost'].includes(s.phase)){
   screen.innerHTML='<section class="arrival"><small>水 滸 英 雄　・　十 重 山 門</small><h1>'+(!s?'梁山奇境':s.phase==='won'?'踏破十重關':'止步第 '+s.floor+' 層')+'</h1><p>'+(s?s.message:'隨機三將同行，答題破陣，收集 24 種祕笈。')+'</p><p>最高通過 '+(s?.best||0)+' 層　·　進度自動保存</p>'+button('new',s?'再闖一次':'踏入奇境　›','primary')+'</section>'
   return
  }
  if(s.phase==='quiz')return question()
  if(s.phase==='fight')return fight()
  const reward=s.phase==='reward'
  const trail=s.routes.map((r,i)=>'<span class="'+(i+1===s.floor?'here':i<s.floor?'passed':'')+'" title="'+r.map(n=>paths[n][0]).join(' / ')+'">'+(i<s.floor-1?'✓':i+1)+'</span>').join('')
  const forks=s.routes[s.floor-1].length>1?'<svg class="forks" viewBox="0 0 400 42" aria-hidden="true"><path d="M200 0 Q200 18 100 18 T0 42 M200 0 Q200 18 300 18 T400 42"/></svg>':''
  const team=s.team.map(id=>'<div>'+img(id)+'<b>'+title(id)+'</b></div>').join('')
  const routes=s.routes[s.floor-1].map((k,i)=>'<button data-go="route:'+i+'" '+(k==='shop'&&s.coins<30?'disabled':'')+' class="path '+k+'"><b>'+paths[k][0]+'</b>'+paths[k][1]+'</button>').join('')
  screen.innerHTML='<div class="trail">'+trail+'</div><h1>第 '+s.floor+' 層　'+(reward?'祕笈三選一':'擇路而行')+'</h1>'+
   (reward?'':'<div class="caravan">'+team+'</div>')+
   '<section class="camp"><strong>體力 '+s.vital+'%　銀兩 '+s.coins+'　最高 '+s.best+' 層</strong><p>'+s.message+'</p>'+
   (reward?'':forks)+'<div class="routes">'+(reward?s.offer.map((id,i)=>button('pick:'+i,card(id),'power')).join(''):routes)+'</div>'+
   '<small>'+(reward?'每級效果可累加，最高 3 級。':'離開會自動保存。全軍覆沒或超時，這趟旅程就會結束。')+'</small></section>'
 }
 function question(){
  const q=quiz[choices.length]
  screen.className='exam'
  head.innerHTML=exit+'<h2>'+paths[state.node][0]+'</h2>'+sound()
  screen.innerHTML='<div class="panel exam-sheet'+(q.options.some(o=>o.length>36)?' long-answers':'')+'"><div class="row exam-score"><strong>第 '+(choices.length+1)+' / 3 題</strong><span>每答對一題，攻擊 +30%</span></div><div class="exam-text"><p class="prompt">'+escapeText(q.text)+'</p>'+(q.image?'<img class="question" alt="附圖">':'')+'</div><div class="answers">'+heldOptions(q).slots.map(o=>button('answer:'+o.i,'<span class="letter">'+o.letter+'</span><span>'+escapeText(o.text)+'</span>','choice')).join('')+'</div><div id="feedback">起始攻擊 55%，全對可達 145%</div></div>'
  if(q.image)screen.querySelector('img').src=q.image
 }
 function fight(){
  const b=new Expedition(state)
  screen.className='march'
  head.innerHTML=exit+'<strong>第 '+state.floor+' 層 · 答對 '+state.score+' 題</strong>'+button('speed','2 倍速')+button('pause','暫停')
  screen.innerHTML='<canvas></canvas>'
  view=new BattleView(screen.firstChild,b,['jingyang','liangshan','zhujiazhuang'][state.floor%3],()=>run('settle'))
  view.speed=2
  if(sfxOn())music(true)
  view.start()
 }
 document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-go]')
  if(!btn||busy)return
  const [act,arg]=btn.dataset.go.split(':'),i=Number(arg)
  switch(act){
   case 'exit':stop();window.frameElement.dispatchEvent(new Event('arena-exit'));break
   case 'book':{
    const learned=state.levels.map((n,id)=>n?'<div class="power">'+card(id,true)+'</div>':'').join('')
    modal.innerHTML='<h2>隨身祕笈</h2><p>僅限本次奇境。場上至多 8 人。戰後以三將平均剩餘體力加 25 點，每答對一題再回復 4 點。</p>'+(learned||'<p>尚未習得祕笈</p>')+button('close','返回','primary')+button('restart','放棄本局')
    modal.showModal();break
   }
   case 'restart':modal.innerHTML='<h2>確定放棄本局？</h2><p>本次祕笈、隊伍與銀兩會消失，保留最高紀錄。</p>'+button('close','繼續旅程')+button('new','重新出發','red');break
   case 'close':modal.close();break
   case 'answer':{
    const q=quiz[choices.length]
    choices.push(i)
    screen.querySelectorAll('.choice').forEach(el=>{
     const j=Number(el.dataset.go.split(':')[1])
     el.disabled=true
     if(j===q.answer)el.classList.add('good')
     else if(j===i)el.classList.add('bad')
    })
    if(i!==q.answer)missed(q)
    const feedback=screen.querySelector('#feedback')
    feedback.innerHTML=(i===q.answer?'答對了！攻擊 +30%':'正解為「'+escapeText(q.options[q.answer])+'」')+' '+button('next',choices.length===3?'開戰':'下一題 ›','primary')+notes(q,i===q.answer)
    feedback.scrollIntoView({block:'nearest'});break
   }
   case 'next':if(choices.length<3)question();else run('answer');break
   case 'speed':view.speed=3-view.speed;btn.textContent=view.speed+' 倍速';break
   case 'pause':view.paused=!view.paused;music(!view.paused&&sfxOn());btn.textContent=view.paused?'繼續':'暫停';break
   default:modal.close();playHit('bell');run(act,arg===undefined?undefined:i)
  }
 })
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&view&&!view.paused)head.querySelector('[data-go="pause"]')?.click()
 })
 window.addEventListener('pagehide',stop,{once:true})
 head.innerHTML=exit
 run('load')
}
