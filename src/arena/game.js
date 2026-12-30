import './glory.css'
import {Duel,enemies,roster,title,formation,fraction,commands} from './duel'
import {HERO_BY_ID as H} from '../data/heroes'
import {heldOptions} from '../core/options'
import {ULTIMATES} from '../data/ultimates'
import {UltimateShow,warmScene} from '../render/ultimateScene'
import {PixelCombat,projectile,sheets} from '../render/pixelCombat'
import {hpFood} from '../render/hpFood'
import {AutoQuality} from '../render/autoQuality'
import {api} from '../ui/account'
import {loadImage,releaseArenaArt} from '../ui/portrait'
import {heroWeapon} from '../render/weapon'
import {friendlyVoice} from '../data/voices'
import {playStrike,playHit,warmStrikes,sfxOn,setSfxOn} from '../ui/sfx'
const $=s=>document.querySelector(s),screen=$('#screen'),head=$('header'),dialog=$('dialog')
function music(on){window.frameElement?.dispatchEvent(new CustomEvent('arena-music',{detail:on}))}
const player=window.frameElement?.dataset.player
const key='waterhero.arena.1.'+player
const quality=AutoQuality.forDevice()
const send=(op,extra={})=>api('arena',{op,key:player,...extra})
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
// 答錯的題目交給江山圖存進錯題本，與單人闖關共用同一套存檔。
const missed=q=>window.frameElement?.dispatchEvent(new CustomEvent('arena-wrong',{detail:q.id}))
const notes=(q,right)=>(right?'':'<p class="small">已收進錯題本</p>')+(q.explanation?'<p class="explain"><b>解析</b>　'+escapeText(heldOptions(q).why)+'</p>':'')
let club,peer,editing=false,round,choices=[],busy=false
const rival=()=>peer?.name??enemies[op][0]
const reportName=r=>r.foe?(r.ring===undefined?'':'第 '+(r.ring+1)+' 臺 · ')+r.attacker+' 對 '+r.name:'練習 · '+enemies[r.op][0]
function resize(){
 const factor=[1,.85,.7][Math.max(quality.initial,quality.level)]
 canvas.width=1280*factor;canvas.height=560*factor;c.setTransform(factor,0,0,factor,0,0)
}
let data={ids:['linchong','wusong','huarong','bu','ma','jun'],log:[],speed:1,cinema:true}
try{Object.assign(data,JSON.parse(localStorage.getItem(key))||{})}catch{}
let saved=true
function save(){if(editing)return;try{localStorage.setItem(key,JSON.stringify(data))}catch{saved=false}}
const bg=['liangshan','jingyang','zhujiazhuang']
const pic=(id,pose='')=>'assets/'+(H[id]?'heroes/':'soldiers/')+(pose?pose+'/':'')+id+'.png'
const img=(id,face=false)=>'<img alt="'+title(id)+'" src="'+pic(id,face&&H[id]?'face':'')+'">'
const btn=(label,action,cls='')=>'<button class="'+cls+'" data-act="'+action+'">'+label+'</button>'
const sound=()=>btn(sfxOn()?'音效開':'音效關','sound','small')
let op=0,duel,raf,canvas,c,mode='',score=0,questions,index,waiting,paused=false,replay,scene,fx,shots,nums,lag,last,record,drag,actionIndex
let expiry=0
function modal(html){dialog.innerHTML=html;if(!dialog.open)dialog.showModal()}
function reset(){cancelAnimationFrame(raf);if(canvas){canvas.width=canvas.height=1;canvas=c=null}dialog.close();music(false);screen.className='';paused=false;drag=null}
const outcome=r=>r>0?'勝利':r<0?'落敗':'平手'
async function refresh(action='list'){
 const response=await send(action,action==='save'?{team:{ids:data.ids,pos:data.pos}}:{})
 club=response
 lobby()
}
function defense(){
 if(!club.defense)return editDefense()
 modal('<h2>我的防守 · '+club.name+'</h2><p>'+club.defense.ids.map(title).join('、')+'</p><p>同班同學可以挑戰這支隊伍，撤下後便不再接受新挑戰。</p>'+btn('修改陣容','edit','primary')+btn('撤下防守','hide')+btn('返回','close'))
}
function editDefense(){
 editing=true;peer=null;op=0
 data.pos??=formation(data.ids)
 attackDraft={ids:data.ids,pos:data.pos}
 const group=structuredClone(club.defense||attackDraft)
 data.ids=group.ids;data.pos=group.pos;prepare()
}
let attackDraft
const insignia=i=>'<i class="regalia g'+i+'" style="background-position:'+i%3*50+'% '+Math.floor(i/3)*100+'%"></i>'
function monarch(r,id=r.team.ids[0]){
 const n=r.streak||0
 return '<span class="monarch">'+(r.slayer?insignia(4):'')+(n>=5?insignia(2):'')+(n>=10?insignia(3):'')+(n>=3?insignia(1):'')+img(id)+(r.reign?insignia(0):'')+'</span>'
}
const rank=r=>r.streak>=10?'十戰不敗':r.streak>=5?'威震梁山':r.streak>=3?'三連霸':r.reign?'一方霸主':'初代擂主'
function ceremony(html){
 const layer=document.createElement('div')
 layer.className='ceremony'
 layer.innerHTML=html+'<small>輕觸略過</small>'
 document.body.append(layer)
 playHit('bell')
 return new Promise(resolve=>{
  const end=()=>{clearTimeout(timer);layer.remove();resolve()}
  const timer=setTimeout(end,2100)
  layer.onclick=end
 })
}
async function faceoff(){
 const r=peer
 if(data.cinema)await ceremony('<h1>兩軍交鋒</h1><div class="versus"><div>'+monarch({},data.ids[0])+'<h2>'+club.name+'</h2>今日，換我守擂！</div>'+insignia(5)+'<div>'+monarch(r)+'<h2>'+r.name+'</h2>'+['先過我這一關！','且看誰能站到最後！','有膽便來破陣！'][op]+'</div></div>')
 start({...round.match,score})
}
function ringCards(){
 const mine=club.rings.some(r=>r.mine)
 return club.rings.map((r,i)=>{
  const ids=r.team.ids
  const honors=[r.reign?rank(r):'',r.best>=3&&r.streak<r.best&&rank({...r,streak:r.best})!==rank(r)?'曾獲'+rank({...r,streak:r.best}):'',r.slayer?'弒王者':r.breaker?'終結王者':''].filter(Boolean)
  const action=r.mine?btn('我的擂臺 · 卸任','retire','red'):btn('挑戰擂主　›','ring:'+i,'primary')
  return '<section class="card"><div class="row"><h2>'+r.name+'</h2><span class="badge">'+(r.mine?'我守的':'第 '+(i+1)+' 擂臺')+'</span></div>'+
    '<div class="team" style="background-image:url(assets/bg/'+bg[i]+'.webp)">'+img(ids[1])+img(ids[2])+monarch(r)+'</div>'+
    '<p>'+ids.slice(0,3).map(title).join(' ・ ')+'<br><small>'+ids.slice(3).map(title).join('　')+'</small></p>'+
    '<p class="honor">'+(r.reign?'守住 '+r.defenses+' 場 · '+r.streak+' 連勝 · 最高 '+r.best+' 勝':'初代擂主 · '+enemies[i][1])+(honors.length?'<br>'+honors.join(' · '):'')+'</p>'+
    (club.enabled?((mine&&!r.mine)?'<small>每人限守一臺</small>':action):btn('練習對戰','pick:'+i,'primary'))+'</section>'
 }).join('')
}
function lobby(){
 if(editing){Object.assign(data,attackDraft);editing=false;save()}
 peer=null;releaseArenaArt();duel=canvas=c=fx=scene=shots=nums=null
 window.scrollTo(0,0)
 reset();mode='lobby'
 head.innerHTML=btn('‹ 江山圖','exit')+'<h2>梁山擂臺</h2><div>'+btn('戰報','log')+' '+sound()+'</div>'
 const classmates=club.enabled?'<div class="row"><strong>我方 · '+club.name+'</strong>'+btn(club.defense?'我的防守':'登錄防守','defense','primary')+btn('更新名單','refresh')+'</div>'+
 (club.peers.map((p,i)=>'<div class="peer"><strong>'+p.name+'</strong><span class="small">'+p.team.ids.map(title).join('、')+'</span>'+btn('挑戰','peer:'+i,'red')+'</div>').join('')||'<p>還沒有同學登錄，先排好防守陣容，讓同班同學來挑戰！</p>'):'<p>教師或未分班帳號可進行練習賽。</p>'
 screen.innerHTML='<div class="title row"><h1>梁山三大擂臺</h1>'+(club.enabled?btn('本週英雄榜','weekly'):'')+btn('擂臺規則','help')+'</div>'+
  '<p>'+(club.enabled?'擊敗擂主，本場的 3 將 3 兵就會替你守擂。每人限守一臺。':'練習賽不會更換擂主。')+'</p>'+
  (club.loss?'<section class="loss">第 '+(club.loss.report.ring+1)+' 臺被 '+club.loss.report.attacker+' 奪走了！ '+btn('看戰報','lostReplay')+(!club.rings.some(r=>r.mine)?btn(club.rings[club.loss.report.ring].reign===club.loss.reign?'立即反攻':'挑戰現任','revenge','red'):'')+btn('知道了','ack')+'</section>':'')+
  '<div class="cards">'+ringCards()+'</div>'+
  '<div class="row"><h2>同班切磋</h2>'+(club.enabled?btn('練習賽','practice'):'')+'</div>'+
  '<section class="panel" style="margin:.8em auto 1em;padding:1em;max-width:980px;max-height:34vh;overflow:auto">'+classmates+'</section>'+
  '<small>'+(saved?'練習不換主，戰報只留在本機。同班對戰各保留最近 10 場。':'此瀏覽器無法保存練習戰報')+'</small>'
}
const help='<h2>擂臺規則</h2><p>同班共用三臺，贏家自動以獲勝陣容守擂。平手守方留任，連勝歸零。登臺戴皇冠，連守 3 勝披紅袍、5 勝燃烈焰、10 勝金龍護身。終結 3 連勝得「終結王者」，終結 10 連勝得「弒王者」黑金光環。榮耀不加戰力。稱號在任內展示。卸任後該臺回到初代擂主。</p><p>兩軍各有 3 位三星武將和 3 名士兵。點下方頭像換人，在左半場拖曳站位，近戰放前、弓手放後。</p><p>步軍剋騎兵，騎兵剋弓弩手，弓弩手剋水兵，水兵剋步軍。武將也依兵種計算，剋制時傷害增加 20%。</p><p>每軍起始有 40 軍令，每答對一題再加 20，攻擊倍率由 88% 起，每題加 4 個百分點。對手按答對 3 題計算，自動下令。</p><p>每次下令花 40。猛攻加快攻速 40%，固守減傷一半，都持續 5 秒。療傷為存活隊員回復最大生命的 20%。</p><p>殲滅對手即獲勝。60 秒到時比較全軍剩餘生命比例，相同則平手。特寫時戰鬥停止計時。手機建議橫放。</p>'+btn('知道了','close','primary')
function field(){
 window.scrollTo(0,0)
 screen.className='play'
 screen.innerHTML='<div id="field"><canvas width="1280" height="560"></canvas><div id="notice" role="status"></div></div><footer></footer>'
 canvas=$('canvas');c=canvas.getContext('2d');quality.reset();resize()
}
function prepare(){
 reset();mode='prep';field()
 head.innerHTML=btn('‹ 擂臺','home')+'<span class="call">我方布陣'+(editing?' · 防守':'　對　'+rival())+'</span>'+btn('規則','help')
 data.pos??=formation(data.ids)
 const update=()=>{duel=new Duel({ids:data.ids,pos:data.pos,op,foe:peer?.team,score:0,seed:1})}
 update()
 $('#notice').textContent=editing?'左側為防守隊伍，右側為練習對手': '拖曳我方站位，點下方角色換人'
 $('footer').innerHTML=data.ids.map((id,i)=>btn(img(id,true)+title(id),'swap:'+i,'troop')).join('')+btn('重排','reform')+(editing?btn('確認登錄','register','primary'):btn('答題迎戰 ›','quiz','primary'))
 const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*1280/r.width,(e.clientY-r.top)*560/r.height]}
 canvas.onpointerdown=e=>{
  const [x,y]=point(e)
  const hit=duel.sides[0].heroes.map((h,i)=>[i,Math.hypot(x-X(h,0),y-Y(h)+52)]).sort((a,b)=>a[1]-b[1])[0]
  if(hit[1]>82)return
  drag=hit[0];canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(drag===null)return
  const [x,y]=point(e)
  data.pos[drag]={x:Math.min(43,Math.max(4,(x-64)/11.52)),y:Math.min(94,Math.max(6,(y+52-239)/2.87))}
  update()
 }
 canvas.onpointercancel=canvas.onpointerup=()=>{drag=null;save()}
 let stamp=0
 function preview(now){if(now-stamp>=66){paint();stamp=now}raf=requestAnimationFrame(preview)}
 paint();raf=requestAnimationFrame(preview)
}
function swap(i){
 const ids=i<3?roster:['bu','ma','shui','jun']
 modal('<h2>替換'+title(data.ids[i])+'</h2><p class="small">'+(i<3?'點選已上陣的武將可互換位置':'步剋騎、騎剋弓、弓剋水、水剋步，剋制增傷 20%')+'</p><div class="picks">'+ids.map(id=>btn(img(id,true)+title(id)+'<small>'+(H[id]?title(H[id].faction)+' · '+ULTIMATES[id].name:({bu:'前排',ma:'前排',shui:'中距',jun:'後排'})[id])+'</small>','set:'+i+':'+id,data.ids[i]===id?'primary':'')).join('')+'</div>'+btn('取消','close'))
}
async function quiz(){
 round=await send('start',{target:peer?.number||0,ring:peer?.slot,reign:peer?.reign,team:{ids:data.ids,pos:data.pos}})
 reset();releaseArenaArt();mode='quiz';index=score=0;choices=[];questions=round.quiz;question()
}
function question(){
 screen.className='exam';window.scrollTo(0,0)
 waiting=false
 head.innerHTML=btn('‹ 布陣','prep')+'<h2>戰前點兵</h2>'+sound()
 const {text:q,options,image}=questions[index]
 screen.innerHTML='<div class="panel exam-sheet"><div class="row exam-score"><strong>第 '+(index+1)+' / 5 題</strong><span>軍令 '+(40+20*score)+'　攻擊 '+(88+4*score)+'%</span></div><div class="exam-text"><p class="prompt">'+escapeText(q)+'</p>'+(image?'<img class="question" alt="附圖">':'')+'</div><div class="answers">'+heldOptions(questions[index]).slots.map(o=>btn('<span class="letter">'+o.letter+'</span><span>'+escapeText(o.text)+'</span>','answer:'+o.i,'choice')).join('')+'</div><div id="feedback">答對可獲得 20 軍令與攻擊加成</div></div>'
 if(image)$('.question').src=image
 const sheet=$('.exam-sheet')
 sheet.scrollTop=0
 if(options.some(t=>t.length>36))sheet.classList.add('long-answers')
}
function answer(i){
 if(waiting)return
 waiting=true
 choices.push(i)
 const q=questions[index],right=i===q.answer
 for(const b of document.querySelectorAll('.choice')){b.disabled=true;if(b.dataset.act==='answer:'+q.answer)b.classList.add('good');else if(b.dataset.act==='answer:'+i)b.classList.add('bad')}
 if(right)score++;else missed(q)
 $('#feedback').innerHTML=(right?'答對了！軍令 +20':'正解為「'+escapeText(q.options[q.answer])+'」')+'<p>累計 '+(40+score*20)+' 軍令　攻擊 '+(88+4*score)+'%</p>'+btn(index===4?'兩軍開戰':'下一題 ›','next','primary')+notes(q,right)
 $('#feedback').scrollIntoView({block:'nearest'})
}
const foodImages=kind=>['bone','full'].map(stage=>loadImage('assets/ui/hp-'+kind+'-'+stage+'.png'))
function foodBar(h,x,y,w,now){
 const kind=hpFood(h.id),[bone,full]=foodImages(kind)
 if(!bone||!full)return
 const ratio=Math.min(1,Math.max(0,h.hp/h.maxHp)),cut=Math.ceil((kind==='fish'?64:46)*ratio)
 const left=Math.round(x-w/2),top=Math.round(y-w/8)
 c.save();c.imageSmoothingEnabled=false
 if(ratio<.3){c.shadowColor='#ff3020';c.shadowBlur=5+3*Math.sin(now/130)}
 c.drawImage(bone,left,top,w,w/4)
 c.shadowBlur=0
 if(cut)c.drawImage(full,0,0,cut,16,left,top,w*cut/64,w/4)
 c.restore()
}
const X=(h,i)=>64+(i?100-h.x:h.x)*11.52,Y=h=>239+2.87*h.y
const colors=['#67e3ff','#ff9079']
function label(t,x,y,size,color){
 c.font='bold '+size+'px "Microsoft JhengHei", sans-serif';c.textAlign='center';c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#171713';c.strokeText(t,x,y);c.fillStyle=color;c.fillText(t,x,y)
}
function paint(){
 const image=loadImage('assets/bg/'+bg[op]+'.webp')
 c.fillStyle='#264646';c.fillRect(0,0,1280,560)
 if(image){
  const w=image.naturalWidth,h=image.naturalHeight,split=Math.round(h*.61)
  c.drawImage(image,0,0,w,split,0,0,1280,223)
  c.drawImage(image,0,split,w,h-split,0,223,1280,337)
 }
 const time=duel.frame*1000/30
 if(mode==='prep'){
  c.fillStyle='#2ec6f135';c.fillRect(75,168,515,369)
  c.strokeStyle=colors[0];c.setLineDash([10,7]);c.lineWidth=3;c.strokeRect(75,168,515,369);c.setLineDash([])
 }
 const all=duel.sides.flatMap((b,i)=>b.heroes.map(h=>({h,i}))).sort((a,b)=>a.h.y-b.h.y)
 for(const {h,i} of all){
  if(!h.alive)continue
  const x=X(h,i),y=Y(h),size=mode==='prep'?(h.heroId?113:94):(h.heroId?126:100)
  const moving=h.ox!==undefined&&Math.abs(h.ox-h.x)>.01
  h.ox=h.x
  const attack=mode==='battle'&&time-(h.strike??-1000)<270
  const art=loadImage(pic(h.id,attack?'attack':''))||loadImage(pic(h.id))
  c.save();c.translate(x,y)
  c.beginPath();c.ellipse(0,0,size*.36,11,0,0,Math.PI*2);c.fillStyle='#130e0f72';c.fill();c.strokeStyle=colors[i];c.lineWidth=4;c.stroke()
  if(i)c.scale(-1,1)
  const lunge=attack?Math.sin((time-h.strike)/270*Math.PI)*19:0
  if(art)c.drawImage(art,-size/2+lunge,-size+6-(moving?Math.abs(Math.sin(time/80))*7:0),size,size)
  c.restore()
 }
 for(const {h,i} of all){
  if(!h.alive)continue
  const x=X(h,i),y=Y(h)-(mode==='prep'?(h.heroId?97:82):(h.heroId?119:94)),w=h.heroId?88:68
  foodBar(h,x,y+4,w,time)
  const crowded=all.some(u=>u.h!==h&&u.h.alive&&Math.abs(X(u.h,u.i)-x)<95&&Math.abs(Y(u.h)-y-42)<92)
  if(mode==='prep'||(h.heroId&&!crowded)||h.mirror.charmUntil>time/1000)label(h.mirror.charmUntil>time/1000?'倒戈':title(h.id),x,y-10,mode==='prep'?23:20,colors[i])
 }
 if(mode!=='battle')return
 shots=shots.filter(s=>{
  const k=(time-s.t)/200
  if(k>=1){impact(s,time);return false}
  c.save();c.translate(s.x+(s.tx-s.x)*k,s.y+(s.ty-s.y)*k);c.rotate(Math.atan2(s.ty-s.y,s.tx-s.x))
  fx.paint(c,projectile(s.h.heroId,s.w),0,0,85,k);c.restore();return true
 })
 fx.draw(c,time)
 nums=nums.filter(n=>{const p=(time-n.t)/680;if(p>1)return false;c.globalAlpha=1-p*p;label(n.text,n.x,n.y-p*58,n.size,n.color);c.globalAlpha=1;return true})
 scene.draw(c,1280,560,undefined,quality.particles)
 if(scene.playing)label(sceneSide[0]?'對手絕技':'我方絕技',640,526,29,colors[sceneSide[0]])
}
function impact(s,time){
 fx.hit(s.h,s.w,s.tx,s.ty,113,time,s.crit,!!s.i)
 if(s.dmg>0)nums.push({x:s.tx,y:s.ty-30,t:time,text:'−'+Math.ceil(s.dmg),color:s.crit?'#ffda53':'#fff6de',size:s.crit?36:26})
 playStrike(s.w,s.crit,!s.i,friendlyVoice(s.h.heroId,undefined,s.w,s.h.faction))
}
let sceneSide=[]
function display(i,e){
 const b=duel.sides[i],time=duel.frame*1000/30
 if(e.t==='command')announce('對手下令 · '+commands[e.id])
 if(e.t==='ult'){
  if(data.cinema){scene.enqueue(e.heroId);sceneSide.push(i)}
  else announce((i?'對手':'我方')+' · '+title(e.heroId)+'「'+e.name+'」')
 }
 if(e.t!=='hit')return
 const h=b.heroes.find(x=>x.uid===e.fromUid),v=duel.sides[1-i].heroes[e.toUid-100]
 if(!h||!v)return
 if(!e.burnTick)h.strike=time
 const s={h,i,t:time,x:X(h,i),y:Y(h)-68,tx:X(v,1-i),ty:Y(v)-54,w:heroWeapon(h),crit:!!e.crit,dmg:e.dmg}
 if(h.range>=10&&!e.burnTick)shots.push(s);else impact(s,time)
}
function announce(t){$('#notice').textContent=t;expiry=duel.frame+57}
function controls(){
 const a=duel.sides[0]
 $('footer').innerHTML=(replay?'<strong>戰報重播</strong>':'')+'<strong id="points"></strong>'+Object.entries(commands).map(([id,n])=>btn('<img alt="" src="assets/ui/orders/'+id+'.webp">'+n+' 40','order:'+id,'order')).join('')+btn(data.speed+' 倍速','speed')+btn(data.cinema?'特寫開':'特寫關','cinema')+btn(paused?'繼續':'暫停','pause')+sound()
 hud()
}
function hud(){
 const a=duel.sides[0]
 duel.sides.forEach((b,i)=>{
  const node=$('#hp'+i),pct=Math.ceil(fraction(b)*100)
  const text=(i?(record.name||enemies[op][0]):(record.attacker||'我方'))+'　'+b.aliveCount+' 人 · '+pct+'%'+(b.guardUntil>b.time?' 固守':'')+(b.assaultUntil>b.time?' 猛攻':'')
  if(node.firstChild.textContent!==text)node.firstChild.textContent=text
  b.heroes.forEach((h,j)=>{
   const el=node.lastChild.children[j]
   const value=Math.max(0,Math.min(100,Math.ceil(h.hp/h.maxHp*100)))
   if(el.dataset.hp!==String(value)){
    el.dataset.hp=value
    el.title=title(h.id)+' '+value+'%'
    el.firstChild.style.clipPath='inset(0 '+(100-value*(hpFood(h.id)==='leg'?46/64:1))+'% 0 0)'
   }
  })
 })
 $('#clock').textContent=Math.ceil((1800-duel.frame)/30)+'s'
 $('#points').textContent='軍令 '+a.orders
 for(const el of document.querySelectorAll('.order'))el.disabled=replay||paused||scene.active||!a.canOrder(el.dataset.act.split(':')[1])
 if(duel.frame>=expiry||scene.playing)$('#notice').textContent=''
}
function start(r,watch=false){
 reset();mode='battle';field();op=r.op;record=r;replay=watch;actionIndex=0
 duel=new Duel(r);scene=new UltimateShow(matchMedia('(prefers-reduced-motion: reduce)').matches);sceneSide=[];fx=new PixelCombat(sheets[quality.initial]);shots=[];nums=[]
 for(const h of duel.sides.flatMap(b=>b.heroes)){
  if(h.heroId&&data.cinema)warmScene(h.heroId)
  loadImage(pic(h.id));loadImage(pic(h.id,'attack'))
 }
 loadImage(sheets[quality.initial].atlas)
 const hp=i=>'<div class="hp" id="hp'+i+'"><span></span><div class="food-row">'+duel.sides[i].heroes.map(h=>'<span class="food '+hpFood(h.id)+'"><i></i></span>').join('')+'</div></div>'
 head.innerHTML=btn('離場','quit','small')+hp(0)+'<div id="clock"></div>'+hp(1)
 controls();announce(watch?'重播 · 軍令將自動施放':'兩軍交鋒 · 答對 '+r.score+' 題')
 if(sfxOn()){warmStrikes();music(true)}
 lag=0;last=performance.now();raf=requestAnimationFrame(loop)
}
function loop(now){
 const fps=[60,45,30][Math.max(quality.initial,quality.level)]
 if(now-last<1000/fps-1){raf=requestAnimationFrame(loop);return}
 const delta=Math.max(0,Math.min(100,now-last))*data.speed;last=now
 if(!paused){
  if(quality.sample(delta/data.speed))resize()
  if(scene.active){
   const n=scene.queue.length
   scene.advance(delta,false)
   if(n!==scene.queue.length)sceneSide.shift()
  }else{
   lag+=delta
   while(lag>=1000/30&&!scene.active&&!duel.done){
    if(replay)while(record.actions[actionIndex]?.[0]===duel.frame)duel.order(record.actions[actionIndex++][1])
    for(const [i,e] of duel.tick())display(i,e)
    lag-=1000/30
   }
  }
  paint();hud()
  if(duel.done&&!scene.active){finish();return}
 }
 raf=requestAnimationFrame(loop)
}
function finish(){
 reset();mode='result'
 if(!replay){
  record.actions=duel.actions;record.outcome=duel.result
  if(!record.foe){data.log.unshift(record);data.log.length=Math.min(data.log.length,10);save()}
 }
 head.innerHTML=btn('‹ 擂臺','home')+'<h2>比武戰報</h2>'+sound()
 const [a,b]=duel.sides
 const rows=duel.sides.map(team=>[...team.heroes].sort((x,y)=>y.damage-x.damage))
 const entry=h=>'<td>'+title(h.id)+'</td><td>'+Math.round(h.damage)+'</td><td>'+h.kills+'</td>'
 screen.innerHTML='<div class="panel"><h1>'+(replay?'重播 · ':'')+(record.foe?'進攻方':'')+outcome(duel.result)+'</h1><p>'+reportName(record)+'　｜　'+(duel.frame/30).toFixed(1)+' 秒　｜　答對 '+record.score+' 題</p><small>剩餘生命　進攻 '+(fraction(a)*100).toFixed(1)+'%　防守 '+(fraction(b)*100).toFixed(1)+'%</small><table><tr><th>進攻</th><th>傷害</th><th>擊倒</th><th>防守</th><th>傷害</th><th>擊倒</th></tr>'+rows[0].map((h,i)=>'<tr>'+entry(h)+entry(rows[1][i])+'</tr>').join('')+'</table>'+btn('重播','watch')+btn('回擂臺','home')+(replay?'':btn('再戰一次','prep','primary'))+'<p id="sync"></p></div>'
 window.scrollTo(0,0)
 releaseArenaArt();canvas=c=fx=scene=shots=nums=null
 if(!replay&&record.foe)run(submitReport)
 if(record.ring!==undefined)screen.querySelector('[data-act=prep]')?.remove()

}
async function submitReport(){
 const status=$('#sync'),match=record
 status.textContent='正在核對戰果…'
 try{
  const verified=await send('finish',{ticket:round.ticket,choices,actions:match.actions})
  club.log.unshift(verified);club.log.length=Math.min(10,club.log.length)
  status.textContent=verified.message||(verified.outcome===match.outcome?'已保存雙方戰報':'請以伺服器戰報為準')
  if(match.ring!==undefined){
   try{club=await send('list')}catch{status.textContent+=' 返回後請按「更新名單」。'}
   const king=verified.throne
   if(status.isConnected&&king&&data.cinema)await ceremony('<h1>'+(verified.outcome>0?'新王誕生':'擂主守擂成功')+'</h1>'+monarch(king)+'<h2>'+king.name+' · '+rank(king)+'</h2><p>'+(king.slayer?'弒王者　':'')+'守擂 '+king.streak+' 連勝</p>')
  }
 }catch(err){
  status.textContent=err.message
  status.insertAdjacentHTML('beforeend',btn('重試保存','retry'))
 }
}
function reports(){
 const rows=(items,action)=>items.map((r,i)=>'<p>'+reportName(r)+'　進攻方'+outcome(r.outcome)+'　'+btn('重播',action+':'+i)+'</p>').join('')||'<p>尚無紀錄</p>'
 modal('<h2>同班戰報</h2>'+rows(club.log,'onlineReplay')+'<h2>練習戰報</h2>'+rows(data.log,'replay')+btn('返回','close'))
}
async function run(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(err){modal('<p>'+escapeText(err.message)+'</p>'+btn('返回','close'))}
 finally{busy=false}
}
document.addEventListener('click',e=>{
 if(busy)return
 const b=e.target.closest('[data-act]');if(!b)return
 const [act,k,id]=b.dataset.act.split(':'),i=Number(k)
 switch(act){
 case 'home':lobby();break
 case 'weekly':modal('<h2>本週梁山英雄榜</h2><p>奪臺與守擂勝利各得 1 分，同分以守勝優先。每週一歸零。</p>'+(club.weekly.length?'<table><tr><th>名次</th><th>好漢</th><th>奪臺</th><th>守勝</th><th>積分</th></tr>'+club.weekly.map((r,j)=>'<tr><td>'+(j+1)+'</td><td>'+r.name+'</td><td>'+r.wins+'</td><td>'+r.holds+'</td><td>'+(r.wins+r.holds)+'</td></tr>').join('')+'</table>':'本週尚無戰績')+btn('返回','close'));break
 case 'lostReplay':start(club.loss.report,true);break
 case 'revenge':op=club.loss.report.ring;peer={...club.rings[op],slot:op};prepare();break
 case 'ack':run(async()=>{await send('ack',{reign:club.loss.reign});await refresh()});break
 case 'log':run(async()=>{club=await send('list');reports()});break
 case 'onlineReplay':start(club.log[i],true);break
 case 'ring':op=i;peer={...club.rings[i],slot:i};prepare();break
 case 'retire':modal('<h2>卸任擂主？</h2><p>該臺將恢復初代陣容，本次守擂紀錄與稱號結束。</p>'+btn('繼續守擂','close')+btn('確認卸任','confirmRetire','red'));break
 case 'confirmRetire':run(()=>refresh('retire'));break
 case 'practice':modal('<h2>練習賽</h2><p>只練習，不會更換擂主。</p>'+enemies.map(([name],j)=>btn(name,'pick:'+j,'choice')).join('')+btn('返回','close'));break
 case 'peer':peer=club.peers[i];op=peer.number%3;prepare();break
 case 'refresh':run(()=>refresh());break
 case 'defense':defense();break
 case 'edit':editDefense();break
 case 'hide':run(()=>refresh('hide'));break
 case 'register':run(()=>refresh('save'));break
 case 'retry':run(submitReport);break
 case 'exit':window.frameElement?.dispatchEvent(new Event('arena-exit'));break
 case 'boot':boot();break
 case 'help':modal(help);break
 case 'close':dialog.close();break
 case 'pick':op=i;prepare();break
 case 'prep':prepare();break
 case 'reform':data.pos=formation(data.ids);save();prepare();break
 case 'swap':swap(i);break
 case 'set':{
  const j=data.ids.indexOf(id)
  if(i<3&&j!==-1)data.ids[j]=data.ids[i]
  data.ids[i]=id;save();prepare();break
 }
 case 'quiz':run(quiz);break
 case 'answer':answer(i);break
 case 'next':if(++index<5)question();else if(round.match?.ring!==undefined)run(faceoff);else start(round.match?{...round.match,score}:{ids:[...data.ids],pos:structuredClone(data.pos),score,op,seed:Date.now()>>>0});break
 case 'sound':setSfxOn(!sfxOn());b.textContent=sfxOn()?'音效開':'音效關'
 if(!sfxOn())music(false);else if(mode==='battle'&&!paused){warmStrikes();music(true)}break
 case 'order':if(!replay&&!paused&&!scene.active&&duel.order(k)){announce('我方下令 · '+commands[k]);playHit('bell');hud()}break
 case 'pause':paused=!paused;if(paused)music(false);else if(sfxOn())music(true);controls();break
 case 'speed':data.speed=3-data.speed;save();controls();break
 case 'cinema':data.cinema=!data.cinema;if(!data.cinema){scene=new UltimateShow(false);sceneSide=[]}save();controls();break
 case 'replay':start(data.log[i],true);break
 case 'watch':start(record,true);break
 case 'quit':paused=true;music(false);controls();modal('<h2>離開擂臺？</h2><p>中途離場不計勝敗。</p>'+btn('返回戰場','resume')+btn('確定離場','home','red'));break
 case 'resume':dialog.close();paused=false;controls();if(sfxOn())music(true);break
 }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='battle'){paused=true;music(false);controls()}})
async function boot(){
 head.innerHTML=btn('‹ 江山圖','exit')+'<h2>梁山擂臺</h2>'
 screen.innerHTML='<p>正在讀取防守名單…</p>'
 if(!player){location.replace(import.meta.env.BASE_URL);return}
 window.frameElement.dispatchEvent(new Event('arena-ready'))
 try{await refresh()}catch(err){screen.innerHTML='<p>'+escapeText(err.message)+'</p>'+btn('重新讀取','boot')}
}
if(window.frameElement?.dataset.mode==='realm'){
 window.frameElement.dispatchEvent(new Event('arena-ready'))
 import('../realm/game').then(m=>m.enter({send,screen,head,escapeText,music,img,sound,missed,notes})).catch(()=>{
  head.innerHTML=btn('‹ 江山圖','exit')
  screen.textContent='奇境載入失敗，請返回重試。'
 })
}else boot()
