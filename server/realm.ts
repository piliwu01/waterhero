import {Expedition} from '../src/realm/battle'
import {roster} from '../src/arena/duel'
import {Rng} from '../src/core/rng'
import {ensure,type VaultStorage} from './vault'
import type {ArenaInput} from './arena'

interface Run{
 rev:number;best:number;floor:number;team:string[];levels:number[];vital:number;coins:number
 phase:'map'|'quiz'|'fight'|'reward'|'won'|'lost'
 routes:string[][];node:string;seed:number;score:number;offer:number[];message:string;answers?:number[]
}
export function realm(db:VaultStorage,{actor,cmd,answers}:ArenaInput){
 const sql=db.sql
 sql.exec('CREATE TABLE IF NOT EXISTS arena_realm(actor TEXT PRIMARY KEY,payload TEXT)')
 let result:unknown
 db.transactionSync(()=>{
  const raw=[...sql.exec('SELECT payload FROM arena_realm WHERE actor=?',actor)][0]?.payload
  let s:Run=raw&&JSON.parse(String(raw))
  const rev=s?.rev??0
  const state=()=>s?{...s,answers:undefined}:null
  if(cmd.action==='load'){result={state:state()};return}
  ensure(cmd.rev===rev,'其他分頁已更新奇境，請重新讀取。',409)
  const random=new Rng(crypto.getRandomValues(new Uint32Array(1))[0])
  const index=cmd.index??-1
  ensure(Number.isInteger(index))
  function next(){
   s.best=Math.max(s.best,s.floor)
   if(s.floor===10){s.phase='won';return}
   s.floor++;s.phase='map';s.offer=[]
  }
  function offer(){
   s.phase='reward'
   s.offer=random.shuffle(s.levels.map((_,i)=>i).filter(i=>s.levels[i]<3))
   // 有機會強化已學會的招式。
   const known=s.offer.find(i=>s.levels[i])
   if(known!==undefined&&random.chance(.6))s.offer=[known,...s.offer.filter(i=>i!==known)]
   s.offer.length=3
  }
  switch(cmd.action){
   case 'new':{
    const side=random.shuffle(['rest','mystery','shop','elite','rest','mystery','hidden'])
    s={rev,best:s?.best??0,floor:1,team:random.shuffle([...roster]).slice(0,3),levels:Array(24).fill(0),
     coins:0,vital:100,phase:'map',seed:0,score:0,offer:[],node:'',message:'三位好漢結伴入山，每戰先答 3 題。選一條路出發！',
     routes:Array.from({length:10},(_,i)=>i===9?['final']:i===4?['mid']:i===0?['battle']:random.shuffle(['battle',side.pop()!]))}
    break
   }
   case 'route':{
    ensure(s?.phase==='map')
    const node=s.routes[s.floor-1][index]
    ensure(node)
    s.node=node
    if(node==='rest'){
     s.vital=100;s.message='在松林歇腳，全隊體力回滿。';next()
    }else if(node==='shop'){
     ensure(s.coins>=30,'銀兩不足。')
     s.coins-=30;s.message='付了 30 兩，挑一本祕笈。';offer()
    }else if(node==='mystery'){
     if(random.chance(.5)){s.message='石壁上刻著失傳絕學！';offer()}
     else{s.coins+=45;s.vital=Math.max(30,s.vital-15);s.message='穿越荊棘找到 45 兩，體力減少 15 點，最低保留 30。';next()}
    }else s.phase='quiz'
    break
   }
   case 'quiz':
    ensure(s?.phase==='quiz'&&answers?.length===3)
    s.answers=answers;break
   case 'answer':
    ensure(s?.phase==='quiz'&&s.answers&&Array.isArray(cmd.choices)&&cmd.choices.length===3&&cmd.choices.every(i=>Number.isInteger(i)&&i>=0&&i<4))
    s.score=s.answers.filter((v,i)=>cmd.choices[i]===v).length
    delete s.answers
    s.seed=random.int(0x100000000);s.phase='fight';break
   case 'settle':{
    ensure(s?.phase==='fight')
    const b=new Expedition(s)
    for(let i=0;i<4000&&!b.done;i++){b.step();b.drainEvents()}
    ensure(b.done)
    if(b.endReason!=='cleared'){
     s.phase='lost';s.message=b.timedOut?'未能及時破陣。':'全軍覆沒，這趟奇境到此為止。';break
    }
    const bonus=s.node==='hidden'?80:s.node==='elite'?50:20
    s.coins+=bonus
    const health=b.heroes.slice(0,3).reduce((n,h)=>n+Math.max(0,h.hp/h.maxHp),0)/3
    s.vital=Math.min(100,Math.round(health*100)+25+s.score*4)
    s.message='破陣成功！獲得 '+bonus+' 兩，休整後體力 '+s.vital+'%。'
    if(s.floor===10)next()
    else offer()
    break
   }
   case 'pick':{
    ensure(s?.phase==='reward'&&s.offer[index]!==undefined)
    const id=s.offer[index]
    s.levels[id]+=Math.min(3-s.levels[id],s.node==='hidden'?2:1)
    s.message='祕笈已裝備，選擇下一條路。';next();break
   }
   default:ensure(false)
  }
  s.rev=rev+1
  sql.exec('INSERT OR REPLACE INTO arena_realm VALUES (?,?)',actor,JSON.stringify(s))
  result={state:state()}
 })
 return result
}
