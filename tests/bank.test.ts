import {it,expect,describe} from 'vitest';
import {validateBank,readBank,saveBank,type BankStorage} from '../server/bank';
import {parseRows} from '../scripts/lib/parse-bank';
import { DatabaseSync } from 'node:sqlite';

const row={sheet:'測試',rowNumber:2,values:{題目:'作者是誰？',選項A:'甲',選項B:'乙',選項C:'丙',選項D:'丁',答案:'2',難易度:'易'}};
const q=parseRows([row]).questions[0];
describe('全校共用題庫',()=>{
  it('略過 81 難的待審、示範和停用題',()=>{
    const result=parseRows(['待審','review','範例','停用','暫停',''].map(狀態=>({...row,values:{...row.values,狀態}})));
    expect(result.skipped).toHaveLength(5);
    expect(result.questions).toEqual([q]);
  });
  it('拒絕空題庫、無效選項、錯誤答案和不支援的圖片',()=>{
    for(const data of [[],[q,q],[{...q,answer:4}],[{...q,options:['a','b','c','a']}],[{...q,image:'http://example.com/a.png'}]])
      expect(()=>validateBank(data)).toThrow();
    expect(validateBank([{...q,image:'https://example.com/a.png'}])[0].answer).toBe(1);
  });
  it('分段保存大題庫，替換後不殘留前版資料',()=>{
    const db=new DatabaseSync(':memory:');
    const storage:BankStorage={
      sql:{exec:(sql,...args)=>db.prepare(sql).all(...args) as {part:string}[]},
      transactionSync:fn=>{db.exec('BEGIN');fn();db.exec('COMMIT')}
    };
    try{
      expect(readBank(storage)).toBeUndefined();
      const bank={version:'a',questions:[{...q,image:'data:image/png;base64,'+'a'.repeat(180000)}]};
      saveBank(storage,bank);expect(readBank(storage)).toEqual(bank);
      const next={version:'b',questions:[q]};
      saveBank(storage,next);expect(readBank(storage)).toEqual(next);
    }finally{db.close()}
  });
});
