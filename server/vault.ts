import {awardGuide,mergeGuide} from '../src/core/onboarding';
import {freshSave,type SaveData} from '../src/save/save';
import {album,chooseSP,drawCards,earnAnswer,earnReview,exchange,milestone,solveTale,tiers,type Album} from '../src/core/recruit';
import {RaidError} from '../src/core/raid';
import {HERO_BY_ID,INITIAL_HEROES} from '../src/data/heroes';
import {HALL} from '../src/data/hall';
import {looks} from '../src/core/collection';
import {tales} from '../src/data/tales';
import {validRun} from '../src/core/resume';
import {beatsBest} from '../src/core/endless';
import {Quests} from './quest';
import {weekOf,WEEKLY_ID} from '../src/core/weekly';
import type {Question} from '../src/core/quiz';
import type {Command,Entry,Order,Snapshot,StudyRow} from '../src/save/protocol';

export function ensure(value:unknown,message='資料格式不正確。',status=400):asserts value {
  if(!value)throw new RaidError(message,status);
}
const number=(n:unknown,max=10000000)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const hero=(id:string)=>typeof id==='string'&&Object.hasOwn(HERO_BY_ID,id);
const volume=(v:number)=>number(v,8)&&v>=1;
const union=<T>(a:T[]=[],b:T[]=[])=>[...new Set([...a,...b])];
const list=<T>(a:T[],ok:(v:T)=>boolean)=>Array.isArray(a)&&a.every(ok)&&new Set(a).size===a.length;
const map=(x:unknown)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const known=(id:string)=>tales.some(t=>t.id===id);
const validKey=(k:string)=>!['__proto__','prototype','constructor'].includes(k);
function validateLegacy(a:Album){
  ensure(map(a)&&[a.total,a.tickets,a.choices,a.wild].every(n=>number(n))&&number(a.sinceSSR,9)&&number(a.sinceUR,29)&&number(a.correct,9)&&number(a.corrections,4));
  ensure(number(a.tickets,10000)&&number(a.total,100000)&&a.choices<=Math.floor(a.total/60)&&list(a.claims,k=>typeof k==='string')&&list(a.tales,known)&&list(a.solved,t=>a.tales.includes(t)));
  ensure([a.cards,a.tokens,a.skins,a.equipped].every(m=>map(m)&&Object.keys(m).every(hero)));
  ensure(Object.values(a.cards).every(ts=>list(ts,t=>tiers.includes(t)))&&Object.values(a.tokens).every(n=>number(n,10*a.total))&&number(a.wild,11*a.total));
  ensure(Object.values(a.skins).every(ls=>list(ls,l=>l==='rare'||l==='heaven')));
  ensure(Object.entries(a.equipped).every(([id,l])=>a.skins[id]?.includes(l)));
  ensure(Array.isArray(a.last)&&a.last.length<=10&&a.last.every(p=>hero(p.id)&&tiers.includes(p.tier)&&a.cards[p.id]?.includes(p.tier)));
  ensure(Object.values(a.cards).flat().length<=a.total+Math.floor(a.total/60));
}

// 一般存檔不接受卡冊或其他帳號欄位，貨幣和卡片只能由雲端操作改動。
function progress(s:SaveData,key:string):SaveData{
  ensure(map(s)&&s.version===1&&list(s.unlocked,hero)&&list(s.cleared,volume)&&number(s.merit));
  ensure(map(s.hall)&&HALL.every(h=>number(s.hall[h.id]??0,h.costs.length)));
  ensure(map(s.wrongBook)&&Object.entries(s.wrongBook).every(([k,n])=>validKey(k)&&number(n)));
  for(const dict of [s.reviewStreaks,s.reviewClaimed])if(dict)ensure(map(dict)&&Object.entries(dict).every(([k,v])=>validKey(k)&&typeof v==='boolean'));
  if(s.raidAwards)ensure(list(s.raidAwards,x=>typeof x==='string'));
  if(s.records)ensure(map(s.records)&&Object.entries(s.records).every(([k,r])=>volume(+k)&&number(r.best,5)&&list(r.earned,f=>['perfect','intact','duelist'].includes(f))));
  const c=s.captains?.[key],r=s.siegeRecords?.[key],col=s.collection;
  if(c){
    ensure(typeof c.name==='string'&&c.name.length<=32&&number(c.coat,5)&&number(c.merit)&&map(c.ties)&&map(c.memories)&&list(c.sworn,hero));
    ensure(Object.entries(c.ties).every(([id,n])=>hero(id)&&number(n,12)));
    if(c.trials)ensure(map(c.trials)&&Object.entries(c.trials).every(([id,n])=>hero(id)&&number(n)));
    if(c.seals)ensure(list(c.seals,volume));
    if(c.banner!=null)ensure(volume(c.banner));
  }
  if(r)ensure(number(r.wave)&&number(r.correct)&&number(r.asked));
  if(col){
    ensure(list(col.gear,hero)&&map(col.owned)&&map(col.wearing));
    ensure(Object.entries(col.owned).every(([id,l])=>hero(id)&&list(l,x=>Object.hasOwn(looks,x))));
    ensure(Object.entries(col.wearing).every(([id,l])=>hero(id)&&Object.hasOwn(looks,l)));
  }
  // 續玩進度只影響本人的一局，格式不對就捨棄，不擋住其他進度存檔。
  const mine=s.runs?.[key];
  const runs=Object.fromEntries(map(mine)?Object.entries(mine!).filter(([v,x])=>(volume(+v)||+v===WEEKLY_ID)&&validRun(x)):[]);
  return {version:1,unlocked:union(INITIAL_HEROES,s.unlocked),cleared:s.cleared,merit:s.merit,hall:s.hall,wrongBook:s.wrongBook,
    reviewStreaks:s.reviewStreaks,reviewClaimed:s.reviewClaimed,raidAwards:s.raidAwards,records:s.records,collection:col,
    captains:c?{[key]:c}:{},runs:{[key]:runs},siegeRecords:r?{[key]:r}:{}};
}
function mergeProgress(s:SaveData,x:SaveData,k:string){
  s.unlocked=union(s.unlocked,x.unlocked);s.cleared=union(s.cleared,x.cleared);
  s.raidAwards=union(s.raidAwards,x.raidAwards);
  s.reviewClaimed={...x.reviewClaimed,...s.reviewClaimed};
  for(const [id,n] of Object.entries(x.wrongBook))s.wrongBook[id]=Math.max(s.wrongBook[id]||0,n);
  for(const h of HALL)s.hall[h.id]=Math.max(s.hall[h.id]||0,x.hall[h.id]||0);
  for(const [id,other] of Object.entries(x.records??{})){
    const card=(s.records??={})[+id]??=other;
    card.best=Math.max(card.best,other.best);card.earned=union(card.earned,other.earned);
  }
  if(x.collection){
    const target=s.collection??=x.collection;
    target.gear=union(target.gear,x.collection.gear);target.banner||=x.collection.banner;
    for(const [id,l] of Object.entries(x.collection.owned))target.owned[id]=union(target.owned[id],l);
  }
  const old=x.captains?.[k],best=x.siegeRecords?.[k];
  if(best&&beatsBest(best,s.siegeRecords?.[k]))(s.siegeRecords??={})[k]=best;
  if(old){
    const c=(s.captains??={})[k]??=old;
    c.merit=Math.max(c.merit,old.merit);c.sworn=union(c.sworn,old.sworn);c.seals=union(c.seals,old.seals);
    c.memories={...old.memories,...c.memories};
    for(const [id,n] of Object.entries(old.ties))c.ties[id]=Math.max(c.ties[id]||0,n);
    for(const [id,n] of Object.entries(old.trials??{}))(c.trials??={})[id]=Math.max(c.trials[id]||0,n);
  }
}
function mergeCards(a:Album,b:Album){
  for(const [id,ts] of Object.entries(b.cards))a.cards[id]=union(a.cards[id],ts);
  for(const [id,ls] of Object.entries(b.skins))a.skins[id]=union(a.skins[id],ls);
  a.tales=union(a.tales,b.tales);a.solved=union(a.solved,b.solved);a.claims=union(a.claims,b.claims.filter(x=>!x.startsWith('guide:')));
}
interface Profile extends Snapshot { migrated?:boolean;wave?:string;hits?:number;started?:boolean }
type Row={payload:string;seq:number;rev:number};
export interface VaultStorage {
  sql:{exec(query:string,...args:(string|number)[]):Iterable<Row>};
  transactionSync(fn:()=>void):void;
}
function applyOrder(s:SaveData,k:string,o:Order,log:(name:string,pulls?:boolean)=>void){
  const a=album(s,k);
  switch(o.kind){
    case 'draw':
      ensure(drawCards(a,o.count).length,'招賢令不足或抽取數量錯誤。');
      log(o.count===1?'單抽':'十連抽',true);break;
    case 'choose':
      ensure(hero(o.id)&&chooseSP(a,o.id),'無自選機會或已收藏。');log('SP 自選',true);break;
    case 'wild':
      ensure(a.choices>0&&Object.keys(HERO_BY_ID).every(id=>a.cards[id]?.includes('SP')));
      a.choices--;a.wild+=10;log('自選換萬用信物');break;
    case 'solve':
      ensure(solveTale(a,o.id,o.choice),'未收錄、答案有誤或已領取。');log('典故挑戰');break;
    case 'exchange':
      ensure(hero(o.id)&&['rare','heaven','tie'].includes(o.item)&&exchange(a,s.captains?.[k],o.id,o.item),'無法兌換，請確認信物及收藏。');
      log(HERO_BY_ID[o.id].name+(o.item==='tie'?'・情義 +1':'・'+looks[o.item][0]));break;
    case 'wear':
      ensure(hero(o.id));
      if(o.item==='off')delete a.equipped[o.id];
      else {ensure(a.skins[o.id]?.includes(o.item));a.equipped[o.id]=o.item}
      break;
    default:throw new RaidError('未知卡冊操作。');
  }
}

// 每次操作都在同一個 SQLite 交易內核對版本、更新存檔並記帳。
export class Vault {
  private quests:Quests;
  constructor(private store:VaultStorage){
    const sql=store.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS saves (player TEXT PRIMARY KEY,payload TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS receipts (player TEXT,nonce TEXT,rev INTEGER,PRIMARY KEY(player,nonce))');
    sql.exec('CREATE TABLE IF NOT EXISTS journal (seq INTEGER PRIMARY KEY,player TEXT,payload TEXT NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS entries_by_player ON journal(player,seq)');
    this.quests=new Quests(sql);
  }
  /** cls 與 questions 由 worker 查證後帶入，不採用前端送來的值。 */
  run(cmd:Command,actor:string,cls='',questions?:Question[]){
    let result:unknown;
    this.store.transactionSync(()=>{result=this.execute(cmd,actor,cls,questions)});
    return result;
  }
  private execute(cmd:Command,actor:string,cls:string,questions?:Question[]){
    const sql=this.store.sql,now=Date.now();
    function load(key:string):Profile{
      const row=[...sql.exec('SELECT payload FROM saves WHERE player=?',key)][0];
      return row?JSON.parse(row.payload):{save:freshSave(),revision:0,serial:0,updated:0};
    }
    function write(key:string,p:Profile){
      p.serial++;p.updated=now;
      const text=JSON.stringify(p);
      ensure(new TextEncoder().encode(text).length<1500000,'存檔過大，請聯繫老師。');
      sql.exec('INSERT OR REPLACE INTO saves VALUES (?,?)',key,text);
    }
    function history(key:string,before=Number.MAX_SAFE_INTEGER){
      ensure(number(before,Number.MAX_SAFE_INTEGER));
      return [...sql.exec('SELECT seq,payload FROM journal WHERE player=? AND seq<? ORDER BY seq DESC LIMIT 20',key,before)]
        .map(r=>({...JSON.parse(r.payload),seq:r.seq} as Entry));
    }
    function entry(key:string,e:Omit<Entry,'seq'|'time'>){
      sql.exec('INSERT INTO journal(player,payload) VALUES (?,?)',key,JSON.stringify({...e,time:now}));
    }
    const seen=(key:string,id:string)=>[...sql.exec('SELECT rev FROM receipts WHERE player=? AND nonce=?',key,id)][0];
    if(cmd.op==='quests'||cmd.op==='questOpen'||cmd.op==='questAnswer'||cmd.op==='questMake'||cmd.op==='questList'||cmd.op==='questReport'||cmd.op==='questClose'){
      return this.quests.run(cmd,actor,cls,(n,label)=>{
        const p=load(actor),a=album(p.save,actor);
        a.tickets+=n;
        entry(actor,{label,change:n,balance:a.tickets});
        write(actor,p);
      },questions);
    }
    if(cmd.op==='grant'){
      ensure(list(cmd.targets,k=>/^[a-f0-9]{64}$/.test(k))&&cmd.targets.length>0&&cmd.targets.length<=50);
      ensure(number(cmd.amount,100)&&cmd.amount>0&&typeof cmd.reason==='string'&&cmd.reason.trim()&&cmd.reason.length<=60);
      ensure(typeof cmd.batch==='string'&&/^[\w-]{16,80}$/.test(cmd.batch));
      const id='grant:'+cmd.batch;
      if(seen(actor,id))return {repeated:true};
      for(const key of cmd.targets){
        const p=load(key),a=album(p.save,key);
        a.tickets+=cmd.amount;
        entry(key,{label:'教師發放',change:cmd.amount,balance:a.tickets,reason:cmd.reason.trim()});
        write(key,p);
      }
      sql.exec('INSERT INTO receipts VALUES (?,?,0)',actor,id);
      entry(actor,{label:'發放給 '+cmd.targets.length+' 人',change:0,balance:album(load(actor).save,actor).tickets,reason:cmd.reason+'（每人 '+cmd.amount+' 枚）'});
      return {repeated:false};
    }
    if(cmd.op==='study'){
      ensure(list(cmd.targets,k=>/^[a-f0-9]{64}$/.test(k))&&cmd.targets.length>0&&cmd.targets.length<=100);
      return cmd.targets.map((key):StudyRow=>{
        const {save,updated}=load(key);
        return {key,wrong:save.wrongBook,reviewed:Object.keys(save.reviewClaimed??{}).length,cleared:save.cleared.length,updated};
      });
    }
    if(cmd.op==='report'){
      const p=load(cmd.target);
      const {cards,tales,solved,tickets,total,tokens}=album(p.save,cmd.target);
      return {book:{cards,tales,solved,tickets,total,tokens},cleared:p.save.cleared,updated:p.updated,history:history(cmd.target,cmd.before)};
    }
    const key=actor,p=load(key),a=album(p.save,key);
    function snapshot():Snapshot{return {save:p.save,revision:p.revision,serial:p.serial,updated:p.updated}}
    if(cmd.op==='load')return snapshot();
    if(cmd.op==='history')return history(key,cmd.before);
    if(cmd.op==='students')throw new RaidError('操作不正確。');
    const id=cmd.op==='import'?cmd.device:cmd.nonce;
    ensure(typeof id==='string'&&/^[\w-]{16,80}$/.test(id));
    const nonce=cmd.op+':'+id;
    const previous=seen(key,nonce);
    if(previous)return {...snapshot(),repeated:true,conflict:cmd.op==='save'&&p.revision!==previous.rev};
    if(cmd.revision!==p.revision||(cmd.op==='order'&&cmd.serial!==p.serial))return {...snapshot(),conflict:true};
    let balance=a.tickets;
    const log=(label:string,pulls=false)=>{
      entry(key,{label,balance:a.tickets,change:a.tickets-balance,pulls:pulls?a.last:undefined});balance=a.tickets;
    };
    if(cmd.op==='import'){
      const old=progress(cmd.legacy,key),b=cmd.legacy.albums?.['player:'+key];
      if(p.revision===0)p.save=old;else mergeProgress(p.save,old,key);
      if(b){
        validateLegacy(b);
        if(!p.migrated&&!p.started){
          const granted=a.tickets-10;
          const earned=a.claims.filter(x=>x.startsWith('guide:'));
          Object.assign(a,b);a.tickets+=granted;a.claims=union(a.claims.filter(x=>!x.startsWith('guide:')),earned);
          log('舊機移轉・最後一批',!!a.last.length);
        }else{mergeCards(a,b);log('舊機補齊收藏')}
        p.migrated=true;
      }
      p.revision++;
    }else if(cmd.op==='save'){
      const next=progress(cmd.save,key);
      ensure(Array.isArray(cmd.credits)&&cmd.credits.length<=100);
      for(const event of cmd.credits){
        switch(event.kind){
          case 'answer':{
            ensure(typeof event.wave==='string'&&event.wave.length<=100&&number(event.position,5)&&event.position>0);
            if(p.wave!==event.wave){p.wave=event.wave;p.hits=0}
            const bit=1<<(event.position-1);
            if((p.hits??0)&bit)break;
            p.hits=(p.hits??0)|bit;
            if(earnAnswer(a,p.hits===31))log('整備答題');
            break;
          }
          case 'review':
            if(p.save.wrongBook[event.question]&&earnReview(a,event.question))log('錯題訂正');
            break;
          case 'finish':
            ensure(volume(event.volume)&&next.cleared.includes(event.volume));
            if(milestone(a,'clear',event.volume))log('卷 '+event.volume+' 首通');
            if(next.records?.[event.volume]?.best===5&&milestone(a,'sss',event.volume))log('卷 '+event.volume+' SSS');
            break;
          case 'weekly':{
            // 週一前後交界打完的上一週仍算數，其餘週次不給獎勵也不擋存檔。
            const week=weekOf(now);
            if((event.week===week||event.week===week-1)&&milestone(a,'weekly',event.week))log('每週軍情');
            break;
          }
          case 'raid':
            if(milestone(a,'raid',event.room))log('班級討伐');
            break;
          default:throw new RaidError('未知獎勵來源。');
        }
      }
      if(cmd.credits.length)p.started=true;
      if(p.save.guides?.[key]||cmd.save.guides?.[key]){
        next.guides={[key]:mergeGuide(p.save.guides?.[key],cmd.save.guides?.[key])};
        awardGuide(next,key,a,log);
      }
      p.save=next;p.revision++;
    }else if(cmd.op==='order'){
      applyOrder(p.save,key,cmd.order,log);p.started=true;
      if(cmd.order.kind==='exchange'&&cmd.order.item==='tie')p.revision++;
    }else throw new RaidError('未知操作。');
    p.save.albums={['player:'+key]:a};
    write(key,p);
    sql.exec('INSERT INTO receipts VALUES (?,?,?)',key,nonce,p.revision);
    return snapshot();
  }
}
