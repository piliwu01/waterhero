import {h,toast} from './dom';
import type {CloudSync} from '../save/cloud';
import type {Entry,Student,Report,StaffAction} from '../save/protocol';
import {HERO_BY_ID} from '../data/heroes';
import {tales} from '../data/tales';
import {tiers} from '../core/recruit';
import {studyDesk} from './studyDesk';
import type {Question} from '../core/quiz';
import './cloudDesk.css';

const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const text=(e:unknown)=>e instanceof Error?e.message:'連線暫時中斷，請重試。';
const button=(label:string,onclick:()=>void,cls='')=>h('button',{type:'button',class:cls,onclick},label);
export function ledger(rows:Entry[]){
  const body=h('div',{class:'ledger'});
  if(!rows.length)body.append(h('p',null,'還沒有雲端紀錄。'));
  for(const r of rows){
    body.append(h('article',null,h('div',null,h('time',null,clock.format(r.time)),h('b',null,r.label),
      h('span',null,'招賢令 '+(r.change>0?'+':'')+r.change+'　餘 '+r.balance)),
      r.reason?h('p',null,r.reason):null,
      r.pulls?h('div',null,...r.pulls.map(p=>h('span',{class:'tier-'+p.tier},
        p.tier+' '+HERO_BY_ID[p.id].name+(p.guarantee?'・保底':'')+(p.repeat?(p.wild?'・萬用':'・信物')+' +'+p.tokens:'・新卡'),
        p.story?'・'+tales.find(t=>t.id===p.story)?.title:'',p.extraWild?'・萬用 +1':''))):null));
  }
  return body;
}
export function cloudTools(cloud:CloudSync,teacher:boolean,region:HTMLElement,refresh:()=>void,questions:Question[]){
  const state=button('同步中',async()=>{await cloud.syncOrReload();refresh()},'cloud-state');
  state.title='更新雲端進度';
  cloud.listen(label=>{
    state.textContent=label;
    state.classList.toggle('warn',label==='版本衝突'||label==='待同步');
    refresh();
  });
  region.append(h('div',{class:'cloud-tools'},state,teacher?button('學習報告',()=>studyDesk(cloud,questions),'study-open'):null,teacher?button('獎勵管理',()=>desk(cloud),'vault-open'):null));
  void cloud.refresh().catch(e=>toast(text(e),4500));
}

function desk(cloud:CloudSync){
  const panel=h('div',{class:'cd-panel'}),message=h('p',{role:'status'},'正在讀取班級名單…');
  const close=button('關閉',()=>dialog.close());
  const dialog=h('dialog',{class:'cd','aria-label':'教師獎勵管理'},h('header',null,h('h2',null,'獎勵管理'),close),message,panel);
  let sending=false,view=0;
  dialog.oncancel=e=>{if(sending)e.preventDefault()};
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);dialog.showModal();
  const cls=h('select',{'aria-label':'選擇班級'});
  const filter=h('input',{type:'search',placeholder:'搜尋姓名或帳號','aria-label':'搜尋學生'});
  const names=h('div',{class:'cd-names'}),chosen=new Set<string>();
  const amount=h('input',{type:'number',min:1,max:100,step:1,value:1,'aria-label':'每人枚數'});
  const reason=h('input',{maxlength:60,placeholder:'例如：閱讀挑戰、補發招賢令','aria-label':'發放原因'});
  const preview=button('確認名單',confirmBatch,'gold');
  let students:Student[]=[];
  const full=(s:Student)=>s.className+'　'+s.name+'（'+s.username+'）';
  function visible(){
    return students.filter(s=>(!cls.value||s.className===cls.value)&&full(s).toLowerCase().includes(filter.value.trim().toLowerCase()));
  }
  function count(){
    preview.disabled=!chosen.size||chosen.size>50;
    preview.textContent='確認名單（'+chosen.size+' 人）';
  }
  function list(){
    const rows=visible();
    names.replaceChildren(...rows.map(s=>{
      const check=h('input',{type:'checkbox',checked:chosen.has(s.key),'aria-label':'選取 '+full(s)});
      check.onchange=()=>{if(check.checked)chosen.add(s.key);else chosen.delete(s.key);count()};
      return h('div',null,h('label',null,check,full(s)),button('查卡冊',()=>report(s)));
    }));
    if(!rows.length)names.append(h('p',null,'沒有符合的學生。'));
    count();
  }
  function home(){
    view++;
    message.textContent='勾選學生發放或補發招賢令。每批最多 50 人，每人 1～100 枚。';
    panel.replaceChildren(h('div',{class:'cd-row'},cls,filter,button('選取目前名單',()=>{
      if(visible().length>50){message.textContent='超過 50 人，請先選班級或縮小搜尋範圍。';return}
      chosen.clear();visible().forEach(s=>chosen.add(s.key));list();
    }),button('清除勾選',()=>{chosen.clear();list()})),names,
      h('div',{class:'cd-row'},h('label',null,'每人 ',amount,' 枚'),reason,preview));
    list();
  }
  cls.onchange=()=>{chosen.clear();filter.value='';list()};
  filter.oninput=list;
  async function report(s:Student,before?:number){
    const seq=++view;
    message.textContent=full(s);
    panel.replaceChildren(button('返回名單',home),h('p',null,'讀取中…'));
    try{
      const r=await cloud.request<Report>({op:'report',target:s.key,before});
      if(seq!==view||!dialog.open)return;
      const a=r.book;
      const cards=Object.entries(a.cards);
      panel.replaceChildren(button('返回名單',home),
        h('p',null,r.updated?'最近更新 '+clock.format(r.updated)+'（台北時間）':'尚無雲端紀錄，首次啟用可領 10 枚。'),
        h('div',{class:'cd-stats'},...['招賢令 '+a.tickets,'累計 '+a.total+' 抽','收藏 '+cards.flatMap(([,v])=>v).length+' / 130','名場面 '+a.tales.length+' / 6','通關 '+r.cleared.length+' 卷'].map(x=>h('strong',null,x))),
        h('details',null,h('summary',null,'查看武將卡冊與名場面'),...cards.map(([id,owned])=>h('p',null,HERO_BY_ID[id].name+'　'+tiers.filter(x=>owned.includes(x)).join('、')+'　信物 '+(a.tokens[id]??0))),
          ...tales.filter(t=>a.tales.includes(t.id)).map(t=>h('p',null,t.title+(a.solved.includes(t.id)?'・已答對':'')))),
        h('h3',null,'招賢與獎勵紀錄'),ledger(r.history),h('div',{class:'cd-row'},
          before?button('回最新',()=>report(s)):null,r.history.length===20?button('更早紀錄',()=>report(s,r.history.at(-1)!.seq)):null));
      panel.scrollTop=0;
    }catch(e){message.textContent=text(e);panel.replaceChildren(button('返回名單',home))}
  }
  function confirmBatch(){
    const n=amount.valueAsNumber;
    if(!Number.isInteger(n)||n<1||n>100||!reason.value.trim()||chosen.size<1||chosen.size>50){
      message.textContent='請選擇 1～50 人，輸入每人 1～100 枚的整數與發放原因。';return;
    }
    const batch:Extract<StaffAction,{op:'grant'}>={op:'grant',targets:[...chosen],amount:n,reason:reason.value.trim(),batch:crypto.randomUUID()};
    review(batch);
  }
  const pendingKey='waterhero.grant.'+cloud.key;
  type Grant=Extract<StaffAction,{op:'grant'}>;
  function review(batch:Grant,retry=false){
    const people=students.filter(s=>batch.targets.includes(s.key));
    message.textContent=retry?'上一批尚未確認。使用相同編號重試不會重複發放。':'請核對領取人與數量，送出後即入帳。';
    const send=button(retry?'核對並重試':'確認發放',async()=>{
      if(sending)return;
      if(people.length!==batch.targets.length){message.textContent='名單有異動，請重新選取。';return}
      sending=close.disabled=panel.inert=true;
      try{
        try{sessionStorage.setItem(pendingKey,JSON.stringify(batch))}catch{/* 分頁內仍保留批次 */}
        const result=await cloud.request<{repeated:boolean}>(batch);
        try{sessionStorage.removeItem(pendingKey)}catch{/* 重送同編號仍會去重 */}
        chosen.clear();reason.value='';home();
        message.textContent=(result.repeated?'已確認先前入帳，沒有重複發放。':'發放完成。')+people.length+' 人，每人 '+batch.amount+' 枚。';
      }catch(e){send.textContent='核對並重試';message.textContent=text(e)+' 請用原批次重試。'}
      finally{sending=close.disabled=panel.inert=false}
    },'gold');
    panel.replaceChildren(h('h3',null,people.length+' 人 × '+batch.amount+' 枚　共 '+people.length*batch.amount+' 枚'),
      h('p',null,'原因　'+batch.reason),h('div',{class:'cd-names'},...people.map(s=>h('p',null,full(s)))),
      h('div',{class:'cd-row'},button('返回名單',()=>{try{sessionStorage.removeItem(pendingKey)}catch{}home()}),send));
  }
  async function init(){
    try{
      students=await cloud.request<Student[]>({op:'students'});
      cls.replaceChildren(h('option',{value:''},'全部班級'),...Array.from(new Set(students.map(x=>x.className)),x=>h('option',{value:x},x)));
      home();
      try{const saved=sessionStorage.getItem(pendingKey);if(saved)review(JSON.parse(saved),true)}catch{/* 仍可查詢發放紀錄 */}
    }catch(e){message.textContent=text(e);panel.replaceChildren(button('重新讀取',init))}
  }
  void init();
}
