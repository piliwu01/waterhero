import { optionOrder } from '../core/options';
import {task} from './mentor';
import type {Order,Entry} from '../save/protocol';
import {ledger} from './cloudDesk';
import {scenery} from './taleArt';
import {album,chooseSP,drawCards,exchange,rates,solveTale,tiers,type Card,type Pull,type Tier} from '../core/recruit';
import {spirits} from '../core/awakening';
import {looks} from '../core/collection';
import {HEROES,HERO_BY_ID} from '../data/heroes';
import {SCENES,type SceneId} from '../data/ultimateScenes';
import {ULTIMATES} from '../data/ultimates';
import {tales,type Tale} from '../data/tales';
import {asset,h} from './dom';
import {evolvedArt,heroArt,enemyArt} from './portrait';
import {playHit,playSignature} from './sfx';
import type {LobbyCtx} from './lobby';
import './recruit.css';

const aliases:Record<SceneId,string>={
  linchong:'豹子頭',wusong:'行者',luzhishen:'花和尚',likui:'黑旋風',yangzhi:'青面獸',shixiu:'拚命三郎',xiezhen:'兩頭蛇',
  qinming:'霹靂火',huyanzhuo:'雙鞭',guansheng:'大刀',suochao:'急先鋒',dongping:'雙槍將',
  ruanxiaoer:'立地太歲',ruanxiaowu:'短命二郎',ruanxiaoqi:'活閻羅',zhangshun:'浪裡白條',lijun:'混江龍',zhangheng:'船火兒',
  songjiang:'及時雨',wuyong:'智多星',gongsunsheng:'入雲龍',huarong:'小李廣',yanqing:'浪子',daizong:'神行太保',shiqian:'鼓上蚤',andaoquan:'神醫'
};
function title({id,tier}:Card){
  const hero=HERO_BY_ID[id];
  return [id==='linchong'?'禁軍教頭':hero.skill.name,aliases[id as SceneId],id==='linchong'?'風雪山神廟':ULTIMATES[id].name,
    spirits[id].title,id==='linchong'?'冰龍戰神':'星耀・'+aliases[id as SceneId]][tiers.indexOf(tier)];
}
function art({id,tier}:Card){
  switch(tier){
    case 'SP':return evolvedArt(id,'attack');
    case 'UR':return evolvedArt(id,'idle');
    case 'SSR':return 'assets/heroes/attack/'+id+'.png';
    case 'SR':return 'assets/heroes/face/'+id+'.png';
    default:return heroArt(id);
  }
}
const btn=(text:string,onclick:()=>void,cls='',disabled=false)=>h('button',{type:'button',class:cls,onclick,disabled},text);
const picture=(src:string)=>h('img',{src:asset(src),alt:'',draggable:'false'});
function card(c:Card,label=''){
  return h('div',{class:'rc-card '+c.tier},h('b',null,c.tier),label?h('em',null,label):null,picture(art(c)),
    h('small',null,title(c)),h('strong',null,HERO_BY_ID[c.id].name));
}
function scene(t:Tale){
  const frame=h('div',{class:'rc-scene '+t.id},...t.cast.map(id=>picture(id==='tiger'?enemyArt(id):'assets/heroes/attack/'+id+'.png')));
  frame.style.backgroundImage='url("'+scenery(t.id)+'"),url("'+asset('assets/bg/'+t.place+'.webp')+'")';
  return frame;
}
export function openRecruit(ctx:LobbyCtx,refresh:()=>void){
  const a=album(ctx.save,ctx.recordKey),captain=ctx.save.captains?.[ctx.recordKey];
  const d=h('dialog',{class:'recruit','aria-label':'聚義招賢'});
  const wallet=h('strong'),nav=h('nav'),main=h('div',{class:'rc-main'}),error=h('p',{role:'alert',hidden:true});
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer=0;
  const pages=['聚義堂','武將卡冊','名場面','招賢規則'];
  if(ctx.cloud)pages.push('招賢紀錄');
  async function history(before?:number){
    if(!ctx.cloud)return;
    page(4,h('p',null,'查詢中…'));
    const marker=main.firstChild;
    try{
      const rows=await ctx.cloud.request<Entry[]>({op:'history',before});
      if(main.firstChild!==marker||!d.open)return;
      page(4,h('h3',null,'招賢與獎勵紀錄'),h('p',{class:'rc-note'},'台北時間・雲端啟用前僅保留舊版最後一批結果。移轉列顯示匯入時間。'),
        ledger(rows),h('div',{class:'rc-actions'},before?btn('回最新',()=>history()):null,rows.length===20?btn('更早紀錄',()=>history(rows.at(-1)!.seq)):null));
    }catch(e){if(main.firstChild===marker)page(4,h('p',null,e instanceof Error?e.message:'讀取失敗'))}
  }
  d.append(h('header',null,h('h2',null,'聚義招賢'),wallet,btn('關閉',()=>d.close())),nav,error,main);
  document.body.append(d);
  d.onclose=()=>{clearTimeout(timer);d.remove();refresh()};
  function sync(){
    wallet.textContent='招賢令 × '+a.tickets;
    refresh();
  }
  // 先存入整批結果再播放動畫，關閉視窗不會漏卡。寫入失敗就回復原狀。
  let busy=false;
  d.oncancel=e=>{if(busy)e.preventDefault()};
  async function commit(order:Order,change:()=>void){
    if(busy)return false;
    if(ctx.cloud){
      busy=true;d.inert=true;
      try{
        await ctx.cloud.order(order);
        error.hidden=true;sync();return true;
      }catch(e){
        error.hidden=false;error.textContent=e instanceof Error?e.message:'請檢查網路並查看招賢紀錄。';
        home();return false;
      }finally{busy=false;d.inert=false}
    }
    const old=structuredClone(a),ties=captain&&{...captain.ties};
    change();
    if(ctx.persist()===false){
      Object.assign(a,old);
      if(captain&&ties)captain.ties=ties;
      error.hidden=false;error.textContent='儲存空間不足，這次操作已取消。請清出空間再試。';
      return false;
    }
    error.hidden=true;sync();return true;
  }
  function page(index:number,...nodes:(HTMLElement|null)[]){
    clearTimeout(timer);
    nav.replaceChildren(...pages.map((name,i)=>{
      const b=btn(name,[home,()=>gallery(),stories,rules,()=>history()][i]);
      if(index===i)b.setAttribute('aria-current','page');
      return b;
    }));
    main.replaceChildren(...nodes.filter(n=>n!==null));main.scrollTop=0;
    sync();
  }
  const hint=()=>a.tales.length<tales.length?'再 '+(5-a.total%5)+' 抽得新名場面':'再 '+(5-a.total%5)+' 抽得萬用信物';
  function home(){
    const featured:Card[]=[{id:'wusong',tier:'SSR'},{id:'linchong',tier:'SP'},{id:'luzhishen',tier:'UR'}];
    const shelf=h('div',{class:'rc-shelf'},...featured.map(c=>card(c)));
    const stage=h('section',{class:'rc-stage'},h('p',null,'天 罡 聚 首　◆　梁 山 招 賢'),shelf,
      h('div',{class:'rc-pity'},'最多 '+(10-a.sinceSSR)+' 抽得 SSR 以上　・　'+(30-a.sinceUR)+' 抽得 UR 以上'),
      h('div',{class:'rc-actions'},btn('招募一次　× 1',()=>pull(1),'',a.tickets<1),btn('招募十次　× 10',()=>pull(10),'gold',a.tickets<10)));
    page(0,stage,h('div',{class:'rc-foot'},h('span',null,hint()+'　｜　累計 '+a.total+' 抽'),
      a.choices?btn('自選 SP × '+a.choices,()=>gallery(true),'gold'):h('span',null,'再 '+(60-a.total%60)+' 抽可自選 SP'),
      a.last.length?btn('上次結果',results):btn('如何得令',rules)),
      h('p',{class:'rc-note'},a.total===0?'首次贈 10 枚。展示卡與其餘武將機率相同。':'整備答對 '+a.correct+' / 10　・　首次訂正 '+a.corrections+' / 5　・　各滿一次得 1 枚'),
      h('p',{class:'rc-note'},ctx.cloud?'卡冊與抽卡紀錄依帳號同步，換裝置前請確認已同步。':'卡冊只保存在這台裝置的這個瀏覽器。清除網站資料會失去進度。'));
  }
  async function pull(n:1|10){
    if(a.tickets<n||!await commit({kind:'draw',count:n},()=>drawCards(a,n)))return;
    task('draw');
    const best=a.last.reduce((x,y)=>tiers.indexOf(y.tier)>tiers.indexOf(x.tier)?y:x);
    const id=best.id as SceneId;
    const [line,,motif,notes]=SCENES[id];
    playSignature(notes,motif,id,1500);
    if(calm){results();return}
    const stage=h('div',{class:'rc-reveal'},h('div',{class:'rc-stars'},'✦　✧　✦'),card(best),h('strong',{class:'rc-line'},line),
      h('div',{class:'rc-scroll'},'聚義令'),h('div',{class:'rc-door left'}),h('div',{class:'rc-door right'}),
      btn('略過動畫',results));
    for(const side of ['left','right'])stage.append(h('i',{class:'rc-flame '+side}));
    page(0,stage);
    timer=window.setTimeout(results,2350);
  }
  function results(){
    const loot=a.last.flatMap(c=>tales.filter(t=>t.id===c.story));
    const list=h('div',{class:'rc-grid rc-results'+(a.last.length===1?' solo':'')},...a.last.map((p:Pull)=>{
      const badge=p.repeat?(p.wild?'萬用':'信物')+' +'+p.tokens:'新卡';
      return h('button',{onclick:()=>detail(p.id,p.tier,results)},card(p,badge),p.guarantee?h('small',null,p.guarantee+' 保底'):null);
    }));
    const bonus=a.last.filter(p=>p.extraWild).length;
    page(0,h('h3',{role:'status'},'本次招賢　・　新卡 '+a.last.filter(x=>!x.repeat).length+' 張'),list,
      bonus?h('p',null,'名場面集滿加贈萬用信物 +'+bonus):null,
      h('div',{class:'rc-actions'},...loot.map(t=>btn('新故事・'+t.title,()=>read(t),'gold')),
        a.choices?btn('自選 SP',()=>gallery(true),'gold'):null,btn('回聚義堂',home),btn('查看卡冊',()=>gallery())));
  }
  function gallery(pick=false){
    if(pick&&HEROES.every(h=>a.cards[h.id]?.includes('SP'))){
      page(1,h('h3',null,'SP 已全數集齊'),btn('自選機會換 10 個萬用信物',async()=>{
        if(a.choices&&await commit({kind:'wild'},()=>{a.choices--;a.wild+=10}))home();
      },'gold'));
      return;
    }
    const count=Object.values(a.cards).reduce((n,list)=>n+list.length,0);
    const list=h('div',{class:'rc-grid'});
    for(const hero of HEROES){
      const id=hero.id,owned=a.cards[id]??[];
      const tier=pick?'SP':[...tiers].reverse().find(t=>owned.includes(t))??'R';
      list.append(h('button',{class:!pick&&!owned.length?'unseen':'',disabled:pick&&owned.includes('SP'),
        onclick:()=>detail(id,tier,()=>gallery(pick),pick)},card({id,tier},pick?(owned.includes('SP')?'已收藏':'可選'):owned.length+' / 5')));
    }
    page(1,h('h3',null,pick?'自選 SP　・　點選武將預覽後確認':'武將卡冊　'+count+' / '+HEROES.length*5+'　・　萬用信物 '+a.wild),list);
  }
  function detail(id:string,tier:Tier,back:()=>void,pick=false){
    const c={id,tier},owned=a.cards[id]??[],hero=HERO_BY_ID[id];
    const again=()=>detail(id,tier,back,pick);
    const panel=h('section',null,h('h3',null,hero.name+'　'+title(c)),h('p',null,ULTIMATES[id].story));
    if(pick){
      panel.append(btn('確認領取 '+hero.name+' SP',async()=>{
        if(a.choices&&!owned.includes('SP')&&await commit({kind:'choose',id},()=>chooseSP(a,id)))results();
      },'gold'));
    }else{
      const own=a.tokens[id]??0;
      const switcher=h('div',{class:'rc-actions'},...tiers.map(t=>btn(t+(owned.includes(t)?' ✓':''),()=>detail(id,t,back),t===tier?'gold':'')));
      panel.append(switcher,h('p',null,'專屬信物 '+own+'　萬用 '+a.wild+'　情義 '+(captain?.ties[id]??0)+' / 12'),
        h('small',null,'先用專屬信物，不足時由萬用信物補足。造型用於未覺醒時的單人戰鬥。'));
      const actions=h('div',{class:'rc-actions'});
      for(const reward of ['tie','rare','heaven'] as const){
        const cost=reward==='tie'?5:10;
        const unlocked=reward!=='tie'&&a.skins[id]?.includes(reward);
        const equipped=a.equipped[id]===reward;
        const name=reward==='tie'?'情義 +1':looks[reward][0];
        const locked=!owned.length||(!unlocked&&own+a.wild<cost)||(reward==='tie'&&(!captain||(captain.ties[id]??0)>=12||captain.sworn.includes(id)));
        actions.append(btn(unlocked?(equipped?'卸下':'穿上')+name:name+'・'+cost+' 信物',async()=>{
          const order:Order=unlocked?{kind:'wear',id,item:equipped?'off':reward}:{kind:'exchange',id,item:reward};
          if(await commit(order,()=>{
            if(unlocked){
              if(equipped)delete a.equipped[id];else a.equipped[id]=reward;
            }else exchange(a,captain,id,reward);
          }))again();
        },'',locked));
      }
      panel.append(actions);
    }
    const show=card(c,owned.includes(tier)?'已收藏':'預覽');
    const look=a.equipped[id];
    if(look&&tier==='R')show.querySelector('img')!.style.filter=looks[look][1];
    page(1,btn('返回',back),h('div',{class:'rc-detail'},show,panel));
  }
  function stories(){
    const list=h('div',{class:'rc-tales'});
    for(const t of tales){
      const got=a.tales.includes(t.id);
      list.append(h('button',{disabled:!got,onclick:()=>read(t)},scene(t),h('strong',null,t.title),
        h('small',null,!got?'未收錄':a.solved.includes(t.id)?'已通過':'挑戰得 1 枚招賢令')));
    }
    page(2,h('h3',null,'名場面　'+a.tales.length+' / '+tales.length+'　・　已答對 '+a.solved.length+' 題'),list,
      h('p',{class:'rc-note'},hint()),a.tales.length===tales.length?btn('重播六幕聚義',encore,'gold'):null);
  }
  function encore(){
    let i=0;
    const next=()=>{
      const t=tales[i++];
      page(2,h('section',{class:'rc-encore'},scene(t),h('h3',null,t.title),h('p',null,t.story),btn('返回名場面',stories)));
      if(i<tales.length){
        main.append(btn('下一幕',next));
        if(!calm)timer=window.setTimeout(next,6000);
      }
    };
    next();
  }
  function read(t:Tale){
    const status=h('p',{role:'status'});
    const answers=h('div',{class:'rc-answers'});
    const order=optionOrder(false,undefined,t.options.length);
    order.forEach((i,k)=>{
      answers.append(btn('ABC'[k]+'　'+t.options[i],async()=>{
        if(i!==t.answer){
          status.textContent='再讀一次故事，找找線索。';
          status.scrollIntoView({block:'nearest'});
          (answers.children[k] as HTMLButtonElement).disabled=true;return;
        }
        const first=!a.solved.includes(t.id);
        if(first&&!await commit({kind:'solve',id:t.id,choice:i},()=>solveTale(a,t.id,i)))return;
        playHit('reelStop');
        for(const b of answers.querySelectorAll('button'))b.disabled=true;
        answers.children[k].classList.add('gold');
        status.textContent=(first?'答對了！招賢令 +1。':'答對了！')+t.why;
        status.scrollIntoView({block:'nearest'});
      }));
    });
    page(2,btn('返回名場面',stories),h('div',{class:'rc-detail tale'},h('div',null,scene(t),h('h3',null,t.title),h('p',null,t.story)),
      h('section',null,h('h3',null,t.question),answers,status)));
  }
  function rules(){
    page(3,h('section',{class:'rc-rules'},
      h('h3',null,'怎麼取得招賢令？'),
      h('p',null,'首次送 10 枚。整備累積答對 10 題、一波 5 題全對、首次訂正滿 5 道不同錯題，各得 1 枚。進度可跨卷累積。'),
      h('p',null,'每卷首次通關 +3，首次 SSS +5。每場班級討伐參戰獲勝 +2。首通與評價從本功能開放後開始記錄。'),
      h('h3',null,'抽取機率與保底'),
      h('p',null,tiers.map((t,i)=>t+' '+rates[i]+'%').join('　')),
      h('p',null,'以上為保底前機率，每位武將等機率。單抽、十連共用計數。連續 9 抽未得 SSR 以上，下一抽至少 SSR。連續 29 抽未得 UR 以上，下一抽至少 UR。達到對應等級就重新計算。每滿 60 抽另送 1 次未收錄 SP 自選。全數集齊後每次自選可換 10 個萬用信物。'),
      h('h3',null,'重複卡與故事'),
      h('p',null,'同武將同等級重複卡依序換成 1、2、3、5、10 個專屬信物。該武將 5 種卡集滿後，重複卡改發萬用信物。卡冊可用 5 個信物加 1 點情義，或 10 個換一種造型。'),
      h('p',null,'每 5 抽加送 1 張未收錄名場面。集滿 6 張後每 5 抽改送 1 個萬用信物。每幕首次答對得 1 枚令。'),
      h('p',null,'收藏卡不影響戰力，出戰名單、結義與覺醒試煉依原規則。招賢令不能購買，沒有期限。',ctx.cloud?'進度依帳號同步。':'本機展示不會同步。')));
  }
  home();d.showModal();
}
