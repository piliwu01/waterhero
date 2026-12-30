import {keepsOrder} from '../src/core/options';
import {QUEST_MAX,dueTime,markQuest,newWork,type MyQuest,type QuestInfo,type QuestMark,type QuestReply,type QuestReport,type QuestSheet,type QuestWork} from '../src/core/quest';
import type {Question} from '../src/core/quiz';
import type {QuestCommand} from '../src/save/protocol';
import {ensure,type VaultStorage} from './vault';

type Saved=QuestInfo & {owner:string};
/** 老師指派任務。題目在發布時整份留存，日後更換題庫也不影響已發布的密令。 */
export class Quests {
  constructor(private sql:VaultStorage['sql']){
    sql.exec('CREATE TABLE IF NOT EXISTS quests (seq INTEGER PRIMARY KEY,id TEXT UNIQUE,owner TEXT,payload TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS quest_classes (cls TEXT,quest TEXT,PRIMARY KEY(cls,quest))');
    sql.exec('CREATE TABLE IF NOT EXISTS quest_items (quest TEXT,pos INTEGER,payload TEXT NOT NULL,PRIMARY KEY(quest,pos))');
    sql.exec('CREATE TABLE IF NOT EXISTS quest_work (quest TEXT,player TEXT,payload TEXT NOT NULL,PRIMARY KEY(quest,player))');
  }
  private rows<T>(query:string,...args:(string|number)[]){
    return [...this.sql.exec(query,...args)].map(r=>JSON.parse(r.payload) as T);
  }
  private find(id:string){
    ensure(typeof id==='string');
    const quest=this.rows<Saved>('SELECT payload FROM quests WHERE id=?',id)[0];
    ensure(quest,'找不到這道密令。',404);
    return quest;
  }
  private items(id:string){return this.rows<Question>('SELECT payload FROM quest_items WHERE quest=? ORDER BY pos',id)}
  private work(id:string,player:string){
    return this.rows<QuestWork>('SELECT payload FROM quest_work WHERE quest=? AND player=?',id,player)[0]??newWork();
  }
  run(cmd:QuestCommand,actor:string,cls:string,pay:(n:number,label:string)=>void,questions:Question[]=[]):unknown{
    const now=Date.now(),view=({owner:_,...info}:Saved):QuestInfo=>info;
    if(cmd.op==='questMake'){
      const title=typeof cmd.title==='string'?cmd.title.trim():'',due=dueTime(cmd.due);
      ensure(title&&title.length<=30,'請填寫 30 字以內的密令名稱。');
      ensure(due>now&&due<now+200*86400000,'截止日期需在今天之後、200 天以內。');
      ensure(questions.length>0&&questions.length<=QUEST_MAX,'每道密令限 1 至 '+QUEST_MAX+' 題。');
      ensure(typeof cmd.batch==='string'&&/^[\w-]{16,80}$/.test(cmd.batch));
      const old=this.rows<Saved>('SELECT payload FROM quests WHERE id=?',cmd.batch)[0];
      if(old){ensure(old.owner===actor);return view(old)}
      const quest:Saved={id:cmd.batch,owner:actor,title,classes:cmd.classes,size:questions.length,due,created:now,closed:false};
      this.sql.exec('INSERT INTO quests(id,owner,payload) VALUES (?,?,?)',quest.id,actor,JSON.stringify(quest));
      for(const c of cmd.classes)this.sql.exec('INSERT INTO quest_classes VALUES (?,?)',c,quest.id);
      questions.forEach((q,i)=>{
        const text=JSON.stringify(q);
        ensure(new TextEncoder().encode(text).length<1500000,'第 '+(i+1)+' 題的附圖過大，請換一題。');
        this.sql.exec('INSERT INTO quest_items VALUES (?,?,?)',quest.id,i,text);
      });
      return view(quest);
    }
    if(cmd.op==='questList')return this.rows<Saved>('SELECT payload FROM quests WHERE owner=? ORDER BY seq DESC LIMIT 60',actor).map(view);
    if(cmd.op==='questReport'||cmd.op==='questClose'){
      const quest=this.find(cmd.quest);
      ensure(quest.owner===actor,'只有發布的老師能查看或收回。',403);
      if(cmd.op==='questClose'){
        quest.closed=!!cmd.closed;
        this.sql.exec('UPDATE quests SET payload=? WHERE id=?',JSON.stringify(quest),quest.id);
        return view(quest);
      }
      const rows=[...this.sql.exec('SELECT player,payload FROM quest_work WHERE quest=?',quest.id)] as unknown as {player:string;payload:string}[];
      const report:QuestReport={info:view(quest),questions:this.items(quest.id),rows:rows.map(r=>({key:r.player,work:JSON.parse(r.payload)}))};
      return report;
    }
    if(cmd.op==='quests'){
      if(!cls)return [];
      return this.rows<Saved>('SELECT q.payload AS payload FROM quests q JOIN quest_classes c ON c.quest=q.id WHERE c.cls=? ORDER BY q.seq DESC LIMIT 30',cls)
        .filter(q=>!q.closed).map((q):MyQuest=>({...view(q),work:this.work(q.id,actor)}));
    }
    const quest=this.find(cmd.quest);
    ensure(cls&&quest.classes.includes(cls),'這道密令不是指派給你的班級。',403);
    ensure(!quest.closed,'老師已收回這道密令。',409);
    const items=this.items(quest.id),work=this.work(quest.id,actor);
    const store=()=>{this.sql.exec('INSERT OR REPLACE INTO quest_work VALUES (?,?,?)',quest.id,actor,JSON.stringify(work))};
    const mark=(i:number):QuestMark=>({pick:work.picks[i],ok:work.picks[i]===items[i].answer,answer:items[i].answer,explanation:items[i].explanation});
    if(cmd.op==='questOpen'){
      // 整份答完才能重做，避免半途重來洗掉首次成績。
      if(cmd.again&&work.picks.length===items.length){work.round++;work.picks=[];store()}
      const sheet:QuestSheet={info:view(quest),work,items:items.map(({answer:_,explanation:_why,...q},i)=>({...q,fixed:keepsOrder(items[i])})),marks:work.picks.map((_,i)=>mark(i))};
      return sheet;
    }
    ensure(cmd.round===work.round&&Number.isInteger(cmd.pos)&&cmd.pos>=0&&cmd.pos<=work.picks.length&&cmd.pos<items.length,'進度已在其他裝置更新，請重新開啟密令。',409);
    // 回應遺失時重送同一題，只回報已記錄的結果。
    if(cmd.pos<work.picks.length)return {mark:mark(cmd.pos),work,reward:0} satisfies QuestReply;
    ensure([0,1,2,3].includes(cmd.choice),'請選擇答案。');
    const reward=markQuest(work,items.map(q=>q.answer),cmd.choice,quest.due,now);
    store();
    if(reward)pay(reward,'軍師密令・'+quest.title);
    return {mark:mark(cmd.pos),work,reward} satisfies QuestReply;
  }
}
