import {realm} from './realm'
import {Duel,roster,commands,enemies,formation,type Squad,type Match,type Action} from '../src/arena/duel'
import {ensure,type VaultStorage} from './vault'

interface RequestData {
  op:'list'|'save'|'hide'|'start'|'finish'|'retire'|'realm'|'news'|'ack'
  action?:string;index?:number;rev?:number
  ring?:number
  reign?:string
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
interface Pending {ticket:string;expires:number;target:string;answers:number[];match:Match;reign?:string}
interface Champion {name:string;team:Squad;reign:string;defenses:number;streak:number;best:number;breaker:boolean;slayer?:boolean}
function initial(i:number):Champion{
  const ids=enemies[i].slice(2)
  return {name:enemies[i][0],team:{ids,pos:formation(ids)},reign:'',defenses:0,streak:0,best:0,breaker:false}
}
const nickname=(n:number)=>'好漢 '+String(n).padStart(3,'0')
export class Arena{
  constructor(private db:VaultStorage){
    const {sql}=db
    sql.exec('CREATE TABLE IF NOT EXISTS arena_news(actor TEXT PRIMARY KEY,grp TEXT,payload TEXT)')
    sql.exec('CREATE TABLE IF NOT EXISTS arena_week(grp TEXT,actor TEXT,week INTEGER,wins INTEGER,holds INTEGER,PRIMARY KEY(grp,actor))')
    sql.exec("CREATE TABLE IF NOT EXISTS arena_players(seq INTEGER PRIMARY KEY,actor TEXT UNIQUE,grp TEXT,payload TEXT DEFAULT '',pending TEXT DEFAULT '',updated INTEGER DEFAULT 0)")
    sql.exec('CREATE INDEX IF NOT EXISTS arena_class ON arena_players(grp,updated)')
    sql.exec('CREATE TABLE IF NOT EXISTS arena_reports(seq INTEGER PRIMARY KEY,actor TEXT,ticket TEXT,payload TEXT,UNIQUE(actor,ticket))')
    sql.exec('CREATE TABLE IF NOT EXISTS arena_rings(grp TEXT,slot INTEGER,actor TEXT UNIQUE,payload TEXT NOT NULL,PRIMARY KEY(grp,slot))')
  }
  run({actor,group,cmd,answers}:ArenaInput){
    if(cmd.op==='realm')return realm(this.db,{actor,group,cmd,answers})
    const sql=this.db.sql,now=Date.now()
    // 台北時間每週一零時重算。
    const week=Math.floor((now+8*3600000-4*86400000)/604800000)
    function credit(who:string,win:number){
      sql.exec(`INSERT INTO arena_week VALUES (?,?,?,?,?) ON CONFLICT(grp,actor) DO UPDATE SET
        wins=excluded.wins+CASE WHEN week=excluded.week THEN wins ELSE 0 END,
        holds=excluded.holds+CASE WHEN week=excluded.week THEN holds ELSE 0 END,week=excluded.week`,group,who,week,win,1-win)
    }
    const rows=(q:string,...args:(string|number)[])=>[...sql.exec(q,...args)] as unknown as Member[]
    let result:unknown
    this.db.transactionSync(()=>{
      const news=rows('SELECT payload FROM arena_news WHERE actor=? AND grp=?',actor,group)[0]
      const loss=news?JSON.parse(news.payload):null
      if(cmd.op==='news'){result={lost:!!loss};return}
      if(cmd.op==='ack'){
        if(loss&&loss.reign===cmd.reign)sql.exec('DELETE FROM arena_news WHERE actor=?',actor)
        result={ok:true};return
      }
      sql.exec('DELETE FROM arena_news WHERE actor=? AND grp<>?',actor,group)
      sql.exec('INSERT OR IGNORE INTO arena_players(actor,grp) VALUES (?,?)',actor,group)
      sql.exec('DELETE FROM arena_rings WHERE actor=? AND grp<>?',actor,group)
      // 換班時撤下舊防守與未完成挑戰，避免由新班讀到舊班對手。
      sql.exec("UPDATE arena_players SET grp=?,payload='',pending='' WHERE actor=? AND grp<>?",group,actor,group)
      const me=rows('SELECT seq,payload FROM arena_players WHERE actor=?',actor)[0]
      const active="grp=? AND actor<>? AND payload<>'' AND updated>?"
      const filter=[group,actor,now-30*86400000]
      if(cmd.op==='retire')sql.exec('DELETE FROM arena_rings WHERE actor=?',actor)
      const rings=rows('SELECT actor,slot AS seq,payload FROM arena_rings WHERE grp=?',group)
      const owned=rings.find(r=>r.actor===actor)
      const crown=(slot:number)=>{
        const row=rings.find(r=>r.seq===slot)
        const holder:Champion=row?JSON.parse(row.payload):initial(slot)
        return {holder,owner:row?.actor||''}
      }
      const standings=()=>enemies.map((_,slot)=>({...crown(slot).holder,mine:owned?.seq===slot}))
      if(cmd.op==='save'||cmd.op==='hide'){
        ensure(group,'只有已分班的學生可以登錄防守。',403)
        me.payload=cmd.op==='hide'?'':JSON.stringify(team(cmd.team))
        sql.exec('UPDATE arena_players SET payload=?,updated=? WHERE actor=?',me.payload,now,actor)
      }
      if(['save','hide','list','retire'].includes(cmd.op)){
        const peers=group?rows('SELECT seq,payload FROM arena_players WHERE '+active+' ORDER BY seq',...filter):[]
        const weekly=([...sql.exec(`SELECT p.seq,w.wins,w.holds FROM arena_week w JOIN arena_players p
          ON p.actor=w.actor AND p.grp=w.grp WHERE w.grp=? AND w.week=?
          ORDER BY w.wins+w.holds DESC,w.holds DESC,p.seq LIMIT 10`,group,week)] as unknown as {seq:number;wins:number;holds:number}[])
          .map(r=>({name:nickname(Number(r.seq)),wins:r.wins,holds:r.holds}))
        result={loss,weekly,name:nickname(me.seq),enabled:!!group,rings:standings(),defense:me.payload?JSON.parse(me.payload):null,
          peers:peers.map(r=>({number:r.seq,name:nickname(r.seq),team:JSON.parse(r.payload)})),
          log:rows('SELECT payload FROM arena_reports WHERE actor=? ORDER BY seq DESC LIMIT 10',actor).map(r=>JSON.parse(r.payload))}
        return
      }
      if(cmd.op==='start'){
        ensure(group&&Number.isSafeInteger(cmd.target)&&answers?.length===5)
        let foe:Squad,name:string,op:number,defender:string
        if(cmd.ring!==undefined){
          ensure(Number.isInteger(cmd.ring)&&cmd.ring>=0&&cmd.ring<enemies.length)
          ensure(!owned,'每人只能占一臺，請先卸任。',409)
          const {holder,owner}=crown(cmd.ring)
          ensure(cmd.reign===holder.reign,'擂主已更換，請返回擂臺更新名單。',409)
          foe=holder.team;name=holder.name;op=cmd.ring;defender=owner
        }else{
          const target=rows('SELECT actor,seq,payload FROM arena_players WHERE seq=? AND '+active,cmd.target,...filter)[0]
          ensure(target,'對手已撤下防守，請重新選擇。',409)
          foe=JSON.parse(target.payload);name=nickname(target.seq);op=target.seq%3;defender=target.actor
        }
        const ticket=crypto.randomUUID(),seed=crypto.getRandomValues(new Uint32Array(1))[0]
        const match:Match={...team(cmd.team),foe,seed,op,ring:cmd.ring,
          attacker:nickname(me.seq),name,score:0,actions:[]}
        const pending:Pending={match,answers,ticket,target:defender,expires:now+1800000,reign:cmd.reign}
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
      if(p.target)ensure(rows('SELECT seq FROM arena_players WHERE actor=? AND grp=?',p.target,group).length,'對手已換班。',409)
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
      // 讀取、重算、換主和寫入戰報均在同一交易，舊挑戰不能蓋掉新擂主。
      let message='',throne:Champion|undefined,fallen=''
      if(match.ring!==undefined){
        const slot=match.ring,{holder,owner}=crown(slot)
        if(holder.reign!==p.reign||owner!==p.target||owned){
          message='擂主已更換，本場只留戰報，不換主。'
        }else if(duel.result>0){
          const winner:Champion={...initial(slot),team:team(match),name:match.attacker,
            reign:crypto.randomUUID(),breaker:holder.streak>=3,slayer:holder.streak>=10}
          credit(actor,1);throne=winner;fallen=owner
          sql.exec('DELETE FROM arena_news WHERE actor=?',actor)
          sql.exec('INSERT OR REPLACE INTO arena_rings(grp,slot,actor,payload) VALUES (?,?,?,?)',group,slot,actor,JSON.stringify(winner))
          message='恭喜登上第 '+(slot+1)+' 擂臺！已用本場陣容守擂。'+(winner.slayer?' 獲得「弒王者」！':winner.breaker?' 獲得「終結王者」！':'')
        }else{
          if(owner){
            holder.defenses++
            if(duel.result<0)credit(owner,0)
            throne=holder
            holder.streak=duel.result<0?holder.streak+1:0
            holder.best=Math.max(holder.best,holder.streak)
            sql.exec('UPDATE arena_rings SET payload=? WHERE grp=? AND slot=?',JSON.stringify(holder),group,slot)
          }
          message=(duel.result===0?'平手，':'')+holder.name+' 守住擂臺。'
        }
      }
      result={...match,outcome:duel.result,message,throne}
      if(fallen)sql.exec('INSERT OR REPLACE INTO arena_news VALUES (?,?,?)',fallen,group,JSON.stringify({reign:throne!.reign,report:result}))
      for(const who of [actor,p.target].filter(Boolean)){
        sql.exec('INSERT INTO arena_reports(actor,ticket,payload) VALUES (?,?,?)',who,p.ticket,JSON.stringify(result))
        sql.exec('DELETE FROM arena_reports WHERE actor=? AND seq NOT IN (SELECT seq FROM arena_reports WHERE actor=? ORDER BY seq DESC LIMIT 10)',who,who)
      }
      sql.exec("UPDATE arena_players SET pending='' WHERE actor=?",actor)
    })
    return result
  }
}
