import type { Question } from '../src/core/quiz';
import { RaidError } from '../src/core/raid';

export const MAX_BYTES=8*1024*1024;
export interface Bank {version:string; questions:Question[]}
export interface BankStorage {
  sql:{exec(query:string,...bindings:(string|number)[]):Iterable<{part:string}>};
  transactionSync(fn:()=>void):void;
}

// SQLite 的單列有大小限制。分段寫入，同一筆交易才會替換舊題庫。
export function saveBank(store:BankStorage,bank:Bank){
  const text=JSON.stringify(bank);
  store.transactionSync(()=>{
    const db=store.sql;
    db.exec('CREATE TABLE IF NOT EXISTS quiz_bank (seq INTEGER PRIMARY KEY, part TEXT NOT NULL)');
    db.exec('DELETE FROM quiz_bank');
    for(let i=0;i<text.length;){
      let end=Math.min(i+64000,text.length);
      if(end<text.length && /[\uD800-\uDBFF]/.test(text[end-1]))end--;
      db.exec('INSERT INTO quiz_bank VALUES (?,?)',i,text.slice(i,end));
      i=end;
    }
  });
}
export function readBank(store:BankStorage):Bank|undefined{
  const db=store.sql;
  if(!Array.from(db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='quiz_bank'")).length)return;
  const raw=Array.from(db.exec('SELECT part FROM quiz_bank ORDER BY seq'),row=>row.part).join('');
  return JSON.parse(raw);
}
export function validateBank(input:unknown):Question[]{
  if(!Array.isArray(input)||!input.length||input.length>3000)throw new RaidError('請匯入 1 至 3000 題。');
  const ids=new Set<string>();
  const valid=(s:unknown)=>typeof s==='string' && s.length<=32767 && s.trim().length>0;
  return input.map((q,i)=>{
    if(!q||typeof q.id!=='string'||!/^[a-f0-9]{12}$/.test(q.id)||ids.has(q.id)||
      !valid(q.text)||!Array.isArray(q.options)||q.options.length!==4||!q.options.every(valid)||
      new Set(q.options).size!==4||![0,1,2,3].includes(q.answer)||!['易','中','難'].includes(q.difficulty)||
      ['unit','type','source','explanation'].some(k=>q[k]!==undefined&&!valid(q[k]))||
      (q.image!==undefined && (typeof q.image!=='string'||!(/^(?:https:\/\/[^\s]+|data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*)$/.test(q.image))))){
      throw new RaidError('第 '+(i+1)+' 題的格式錯誤或題目重複。');
    }
    ids.add(q.id);
    const {id,text,options,answer,difficulty,unit,type,source,explanation,image}=q;
    return {id,text,options,answer,difficulty,unit,type,source,explanation,image};
  });
}
