import {Duel,roster,commands,type Squad,type Match,type Action} from '../src/arena/duel'
import {ensure,type VaultStorage} from './vault'

interface RequestData {
  op:'list'|'save'|'hide'|'start'|'finish'
  key:string
  team:Squad
  target:number
  ticket:string
  choices:number[]
  actions:Action[]
}
export interface ArenaInput {
  actor:string;group:string;cmd:RequestData;answers?:number[]
}
function team(s:Squad):Squad{
  ensure(Array.isArray(s?.ids)&&s.ids.length===6&&new Set(s.ids.slice(0,3)).size===3)
  ensure(s.ids.every((id,i)=>(i<3?roster:['bu','ma','jun','shui']).includes(id)))
  ensure(Array.isArray(s.pos)&&s.pos.length===6&&s.pos.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=4&&p.x<=43&&p.y>=6&&p.y<=94))
  return {ids:s.ids,pos:s.pos.map(({x,y})=>({x,y}))}
}
interface Member {actor:string;seq:number;payload:string}
interface Pending {ticket:string;expires:number;target:string;answers:number[];match:Match}
const nickname=(n:number)=>'好漢 '+String(n).padStart(3,'0')
export class Arena{
  constructor(private db:VaultStorage){
    const {sql}=db
    sql.exec("CREATE TABLE IF NOT EXISTS arena_players(seq INTEGER PRIMARY KEY,actor TEXT UNIQUE,grp TEXT,payload TEXT DEFAULT '',pending TEXT DEFAULT '',updated INTEGER DEFAULT 0)")
    sql.exec('CREATE INDEX IF NOT EXISTS arena_class ON arena_players(grp,updated)')
    sql.exec('CREATE TABLE IF NOT EXISTS arena_reports(seq INTEGER PRIMARY KEY,actor TEXT,ticket TEXT,payload TEXT,UNIQUE(actor,ticket))')
  }
  run({actor,group,cmd,answers}:ArenaInput){
    const sql=this.db.sql,now=Date.now()
    const rows=(q:string,...args:(string|number)[])=>[...sql.exec(q,...args)] as unknown as Member[]
    let result:unknown
    this.db.transactionSync(()=>{
      sql.exec('INSERT OR IGNORE INTO arena_players(actor,grp) VALUES (?,?)',actor,group)
      // 換班時撤下舊防守與未完成挑戰，避免由新班讀到舊班對手。
      sql.exec("UPDATE arena_players SET grp=?,payload='',pending='' WHERE actor=? AND grp<>?",group,actor,group)
      const me=rows('SELECT seq,payload FROM arena_players WHERE actor=?',actor)[0]
      const active="grp=? AND actor<>? AND payload<>'' AND updated>?"
      const filter=[group,actor,now-30*86400000]
      if(cmd.op==='save'||cmd.op==='hide'){
        ensure(group,'只有已分班的學生可以登錄防守。',403)
        me.payload=cmd.op==='hide'?'':JSON.stringify(team(cmd.team))
        sql.exec('UPDATE arena_players SET payload=?,updated=? WHERE actor=?',me.payload,now,actor)
      }
      if(['save','hide','list'].includes(cmd.op)){
        const peers=group?rows('SELECT seq,payload FROM arena_players WHERE '+active+' ORDER BY seq',...filter):[]
        result={name:nickname(me.seq),enabled:!!group,defense:me.payload?JSON.parse(me.payload):null,
          peers:peers.map(r=>({number:r.seq,name:nickname(r.seq),team:JSON.parse(r.payload)})),
          log:rows('SELECT payload FROM arena_reports WHERE actor=? ORDER BY seq DESC LIMIT 10',actor).map(r=>JSON.parse(r.payload))}
        return
      }
      if(cmd.op==='start'){
        ensure(group&&Number.isSafeInteger(cmd.target)&&answers?.length===5)
        const target=rows('SELECT actor,seq,payload FROM arena_players WHERE seq=? AND '+active,cmd.target,...filter)[0]
        ensure(target,'對手已撤下防守，請重新選擇。',409)
        const ticket=crypto.randomUUID(),seed=crypto.getRandomValues(new Uint32Array(1))[0]
        const match:Match={...team(cmd.team),foe:JSON.parse(target.payload),seed,op:target.seq%3,
          attacker:nickname(me.seq),name:nickname(target.seq),score:0,actions:[]}
        const pending:Pending={match,answers,ticket,target:target.actor,expires:now+1800000}
        sql.exec('UPDATE arena_players SET pending=? WHERE actor=?',JSON.stringify(pending),actor)
        result={ticket,match}
        return
      }
      ensure(cmd.op==='finish'&&typeof cmd.ticket==='string'&&cmd.ticket.length===36)
      const previous=rows('SELECT payload FROM arena_reports WHERE actor=? AND ticket=?',actor,cmd.ticket)[0]
      if(previous){result=JSON.parse(previous.payload);return}
      const raw=rows('SELECT pending AS payload FROM arena_players WHERE actor=?',actor)[0].payload
      const p:Pending=raw&&JSON.parse(raw)
      ensure(p&&p.ticket===cmd.ticket&&p.expires>now,'挑戰已過期或在別處重新開戰。',409)
      ensure(rows('SELECT seq FROM arena_players WHERE actor=? AND grp=?',p.target,group).length,'對手已換班。',409)
      ensure(Array.isArray(cmd.choices)&&cmd.choices.length===5&&cmd.choices.every(i=>Number.isInteger(i)&&i>=0&&i<=3))
      ensure(Array.isArray(cmd.actions)&&cmd.actions.length<=3&&cmd.actions.every(a=>Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&typeof a[1]==='string'&&Object.hasOwn(commands,a[1])))
      // 只接受答題選項與軍令時點，伺服器以同一套戰鬥規則重新判定。
      const match={...p.match,score:p.answers.filter((v,i)=>v===cmd.choices[i]).length,actions:cmd.actions}
      const duel=new Duel(match)
      let index=0
      while(!duel.done&&duel.frame<1800){
        while(cmd.actions[index]?.[0]===duel.frame)ensure(duel.order(cmd.actions[index++][1]))
        duel.tick()
      }
      ensure(index===cmd.actions.length&&duel.done)
      result={...match,outcome:duel.result}
      for(const who of [actor,p.target]){
        sql.exec('INSERT INTO arena_reports(actor,ticket,payload) VALUES (?,?,?)',who,p.ticket,JSON.stringify(result))
        sql.exec('DELETE FROM arena_reports WHERE actor=? AND seq NOT IN (SELECT seq FROM arena_reports WHERE actor=? ORDER BY seq DESC LIMIT 10)',who,who)
      }
      sql.exec("UPDATE arena_players SET pending='' WHERE actor=?",actor)
    })
    return result
  }
}
