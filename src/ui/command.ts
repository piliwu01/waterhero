import {lessonClock} from './mentor';
import { looks } from '../core/collection';
import type { Battle, Order } from '../core/battle';
import type { Run } from '../core/run';
import { layOptions } from '../core/options';
import { HERO_BY_ID } from '../data/heroes';
import { h, asset } from './dom';
import { heroArt, enemyArt, evolvedArt } from './portrait';
import { playHit, rescueCue } from './sfx';
import { coverMusic } from './music';
import '../command.css';
import './plaques.css';

const labels: [Order,string,string][] = [
  ['assault','全軍突擊','攻速 +40%'],
  ['guard','固守陣地','減傷 50%'],
  ['heal','擂鼓振奮','回血 20%'],
];

export function commandBar(b: Battle, field: HTMLElement, box: HTMLElement) {
  const value = h('strong');
  const bar = h('div',{class:'orders'},h('div',{class:'order-stock'},h('span',null,value,h('small',null,'每次 40'))));
  const notice = h('div',{class:'incident',role:'status',hidden:true});
  const count=h('span');
  const wagon=h('span',{class:'wagon','aria-hidden':'true'});
  const reward=h('div',{class:'cart-prize',hidden:true,'aria-hidden':'true'},...Array.from({length:6},()=>h('i')));
  const cart = h('button',{class:'supply',hidden:true,onclick:()=>{
    if(b.incident==='cart')b.strikeCart();else b.takeChance();
    if(b.cartSilver)reward.hidden=false;
    else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      wagon.animate([{transform:'rotate(-6deg)'},{transform:'rotate(4deg)'},{transform:'none'}],190);
    playHit(b.cartSilver ? 'crit' : 'hit');
    refresh();
  }},wagon,count);
  let healed = -1;
  let raidAnnounced = false;
  const controls = labels.map(([order,title,desc])=>{
    const sub = h('small');
    const btn = h('button',{class:'order-'+order,onclick:()=>{
      if (!b.command(order)) return;
      playHit('reelStop');
      if (order === 'heal') healed = b.time + 1;
      refresh();
    }},h('span',null,title,sub));
    bar.append(btn);
    return () => {
      const enabled = b.canOrder(order);
      if (btn.disabled === enabled) btn.disabled = !enabled;
      const left = Math.ceil((order === 'assault' ? b.assaultUntil : order === 'guard' ? b.guardUntil : healed) - b.time);
      btn.classList.toggle('active',left > 0);
      const line = left > 0 ? order === 'heal' ? '已振奮' : '生效中 '+left+' 秒' : desc + (order === 'heal' ? '' : ' · 5 秒');
      if (sub.textContent !== line) sub.textContent = line;
    };
  });
  function refresh() {
    const text = '軍令 '+b.orders;
    if (value.textContent !== text) value.textContent = text;
    controls.forEach(update=>update());
    const kind = b.incident;
    const hide = !kind || kind === 'duel' || !b.incidentLeft || b.done;
    const special=kind==='chest';
    const hideCart = hide || (kind!=='cart'&&!special) || !!b.cartSilver || !!b.treasure;
    if(!hideCart&&special&&!cart.classList.contains('special')){
      cart.classList.add('special');
      wagon.classList.add(kind);
    }
    notice.classList.toggle('possession',kind==='possession');
    if (notice.hidden !== hide) notice.hidden = hide;
    if (cart.hidden !== hideCart) cart.hidden = hideCart;
    if (notice.hidden || !kind) return;
    if (kind === 'raid' && !raidAnnounced) {
      raidAnnounced = true;
      notice.classList.add('raid-alert');
      playHit('raid');
    }
    const seconds = ' · '+Math.ceil(b.incidentLeft)+' 秒';
    const line = {
      fire:'火燒連營 · 火區敵我皆受傷'+seconds,
      fog:'濃霧來襲 · 雙方遠程射程縮短'+seconds,
      raid:'敵軍奇襲！紅巾黑貓是伏兵',
      guest:'天降神兵 · '+(b.guest?.heroId ? HERO_BY_ID[b.guest.heroId].name : '')+' 前來助戰',
      cart:b.cartSilver ? '截獲糧草 · 銀兩 +20' : '糧草車 · 點擊 3 次得 20 兩'+seconds,
      chest:b.treasure||'神秘寶箱・點開取寶'+seconds,
      possession:'天罡附體 · '+(b.possessed?.heroId?HERO_BY_ID[b.possessed.heroId].name:'')+seconds,
      flood:'洪水退敵・水軍傷害 +35%'+seconds,
      duel:'',
    }[kind];
    if (notice.textContent !== line) notice.textContent = line;
    if (!cart.hidden) {
      const label = kind==='chest'?'開寶箱':'糧草車 '+b.cartHits+'/3';
      if(count.textContent!==label)count.textContent=label;
    }
  }
  field.append(bar);
  box.append(notice,cart,reward);
  refresh();
  return refresh;
}

export function openDuel(run: Run, resume: () => void) {
  const b = run.battle!, d = b.duel!;
  const hero = HERO_BY_ID[d.hero.heroId!], foe = d.boss.def;
  const dialog = h('dialog',{class:'duel','aria-label':'武將單挑',oncancel:e=>e.preventDefault()});
  const clock = h('b'), status = h('strong',{'aria-live':'polite'});
  const side = (src:string,name:string) => h('div',null,h('img',{src:asset(src),alt:''}),h('span',null,name));
  const stage = h('div',{class:'duel-stage'},
    side(d.hero.awakened?evolvedArt(hero.id,'idle'):heroArt(hero.id),hero.name),status,side(enemyArt(foe.id),foe.name));
  if(!d.hero.awakened)stage.querySelector('img')!.style.filter = looks[run.collection?.wearing[hero.id] ?? 'plain'][1];
  const crowd = h('div',{class:'duel-crowd'});
  for (const u of [...b.heroes,...b.enemies].filter(u=>u.alive && u!==d.hero && u!==d.boss)) {
    const enemy = 'def' in u;
    const src = enemy ? enemyArt(u.def.id) : u.heroId ? (u.awakened?evolvedArt(u.heroId,'idle'):heroArt(u.heroId)) : 'assets/soldiers/'+u.faction+'.png';
    crowd.append(h('img',{class:enemy?'foe':'ally',src:asset(src),alt:''}));
  }
  const body = h('div',{class:'duel-body'});
  dialog.append(h('header',null,'敵將叫陣 ・ 三題兩勝',clock),crowd,stage,body);
  document.body.append(dialog);
  coverMusic(dialog,'duel');
  dialog.showModal();
  let timer = 0, delay = 0;
  function close() {
    clearInterval(timer);
    clearTimeout(delay);
    dialog.close();
    dialog.remove();
  }
  const questions = run.drawDuelQuestions();
  function ask() {
    const q = questions[d.count];
    let locked = false;
    const deadline = lessonClock()+30000;
    const lay = layOptions(q);
    const buttons = lay.slots.map(({i,letter,text})=>h('button',{onclick:()=>answer(i)},letter+'　'+text));
    function answer(i:number) {
      if (locked) return;
      locked = true;
      clearInterval(timer);
      if (lessonClock() >= deadline) i = -1;
      const correct = i === q.answer;
      if (!correct) run.wrongIds.push(q.id);
      b.duelAnswer(correct);
      if (!b.duel && d.wins>=2) run.recordDuelVictory(hero.id);
      buttons.forEach((btn,k)=>{
        const j = lay.slots[k].i;
        btn.disabled = true;
        if (j === q.answer) btn.className = 'right-answer';
        else if (j === i) btn.className = 'miss';
      });
      status.textContent = correct ? ['','出擊！','連擊！','必殺技！'][d.streak] : i < 0 ? '逾時反擊！' : '敵將反擊！';
      clock.textContent = '答對 '+d.wins+' / '+d.count;
      stage.className = 'duel-stage '+(correct?'strike':'counter');
      playHit(correct ? d.streak > 1 ? 'crit' : 'hit' : 'hurt');
      const feedback = h('p',null,correct?'敵將體力 −'+[0,5,10,20][d.streak]+'%' : '我方體力 −15%　正解 '+ lay.letter(q.answer)+'　'+lay.why);
      body.prepend(feedback);
      dialog.scrollTop = 0;
      delay = window.setTimeout(()=>{
        if (b.duel) ask();
        else {
          status.textContent = d.wins >= 2 ? '單挑獲勝' : '單挑落敗';
          body.replaceChildren(h('p',null,d.wins >= 2 ? '敵將暈眩 3 秒，趁勢追擊！' : hero.name+' 帶著剩餘體力歸隊。'),
            h('button',{onclick:()=>{close();resume();}},'返回戰場'));
          dialog.scrollTop = 0;
          body.querySelector('button')?.focus();
        }
      },correct ? 1150 : 3000);
    }
    stage.className = 'duel-stage';
    status.textContent = '第 '+(d.count+1)+' 題';
    body.replaceChildren(h('p',null,q.text),q.image ? h('img',{class:'duel-picture',alt:'題目圖片',src:q.image.startsWith('http')?q.image:asset(q.image)}) : h('span'),...buttons);
    dialog.scrollTop = 0;
    clock.textContent = '30 秒';
    timer = window.setInterval(()=>{
      const n = Math.ceil((deadline-lessonClock())/1000);
      if (n <= 0) answer(-1);
      else clock.textContent = n+' 秒';
    },150);
  }
  status.textContent = '對決';
  body.append(h('p',null,foe.name+'「梁山可有人與我一戰？」'),h('p',null,hero.name+'「'+hero.name+'在此！」'),
    h('p',null,'每題 30 秒。連續答對可使出連擊、必殺技。答錯或逾時會遭反擊。'),h('button',{onclick:ask},'迎戰'));
  return close;
}

import { ROARS } from '../data/combos';

export function openChallenge(run:Run,resume:()=>void) {
  const battle=run.battle!, rescue=battle.rescue;
  const boss=battle.challenge?.def??{id:'tiger',name:'絕境'};
  if(rescue)run.rescueUsed=true;
  const q=run.drawDuelQuestions(1)[0];
  const clock=h('b',null,'30 秒');
  const line=h('strong',null,rescue?'兵將全數倒下！寨主，梁山的存亡就看你了！':boss.name+'「'+ROARS[boss.id]+'」');
  const body=h('div',{class:'duel-body'});
  const dialog=h('dialog',{class:'duel fury','aria-label':rescue?'絕境逆轉':'魔王狂暴',oncancel:e=>e.preventDefault()},
    h('header',null,rescue?'絕境逆轉・本局一次': '魔王狂暴 ・ 答對打斷全軍重擊',clock),
    h('div',{class:'duel-stage'},line,h('div',null,h('img',{src:asset(rescue?heroArt(battle.heroes.find(h=>h.heroId)?.heroId??'wusong'):enemyArt(boss.id)),alt:rescue?'梁山好漢':boss.name}))),body);
  const lay=layOptions(q);
  const buttons=lay.slots.map(({i,letter,text})=>h('button',{onclick:()=>answer(i)},letter+'　'+text));
  body.append(h('p',null,q.text));
  if(q.image) body.append(h('img',{class:'duel-picture',src:q.image.startsWith('https://')?q.image:asset(q.image),alt:'題目附圖'}));
  body.append(...buttons);
  document.body.append(dialog);
  coverMusic(dialog,'duel');
  dialog.showModal();
  playHit('crit');
  if(rescue)rescueCue();
  let beat=30;
  let locked=false;
  const deadline=lessonClock()+30000;
  const timer=window.setInterval(()=>{
    const left=Math.ceil((deadline-lessonClock())/1000);
    if(rescue&&left>0&&beat!==left){beat=left;rescueCue()}
    if(left<=0) answer(-1);
    else clock.textContent=left+' 秒';
  },150);
  function close(){clearInterval(timer);dialog.close();dialog.remove()}
  function answer(i:number){
    if(locked)return;
    locked=true;
    clearInterval(timer);
    if(lessonClock()>=deadline)i=-1;
    const correct=i===q.answer;
    if(!correct)run.wrongIds.push(q.id);
    if(rescue&&correct)rescueCue(true);
    clock.textContent=rescue?(correct?'逆轉成功':'逆轉失敗'):correct?'打斷成功':i<0?'逾時':'打斷失敗';
    line.textContent=rescue?(correct?'全軍復活，回復 45% 體力，無敵 3 秒！':'本波按全軍覆沒結算。'):(correct?'敵將暈眩 3 秒！':'全軍將承受重擊！')+' 狂暴後普攻會波及另一名隊友。';
    body.replaceChildren(h('p',null,'正解 '+ lay.letter(q.answer)+'　'+q.options[q.answer]),
      h('p',null,lay.why),h('button',{onclick:()=>{close();if(rescue)battle.answerRescue(correct);else battle.answerChallenge(correct);resume()}},'返回戰場'));
    dialog.scrollTop=0;
    body.querySelector('button')?.focus();
  }
  return close;
}
