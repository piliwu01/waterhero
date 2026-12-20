import {expect,it} from 'vitest'
import {key,school} from './cloudFixture'
import {Duel} from '../src/arena/duel'

const team={ids:['linchong','wusong','huarong','bu','ma','jun'],pos:[9,49,89,12,52,92].map((y,i)=>({x:10+5*i,y}))}
function fixture(close:(fn:()=>void)=>void){
  const db=school();close(db.close)
  return async (id:string,op:string,params:object={},status=200)=>{
    const res=await db.serve(id,new Request('https://game.test/api/arena',{method:'POST',
      headers:{origin:'https://game.test','x-waterhero':'1','content-type':'application/json'},
      body:JSON.stringify({key:key(id),op,team,...params})}))
    const body=await res.json()
    expect(res.status,body.error).toBe(status)
    return body
  }
}
it('擂臺依本人與班級篩選，預設不開放防守，不能查到帳號',async({onTestFinished})=>{
  const call=fixture(onTestFinished)
  await call('','list',{},401);await call('a','list',{key:key('b')},403)
  for(const id of ['t','u']){
    await call(id,'save',{},403)
    expect((await call(id,'start',{target:0})).quiz).toHaveLength(5)
  }
  expect((await call('a','list')).peers).toEqual([])
  expect((await call('b','save')).defense).toEqual(team)
  const list=await call('a','list')
  expect(list.peers).toHaveLength(1)
  expect(JSON.stringify(list)).not.toContain(key('b'))
  const target=list.peers[0].number
  expect((await call('c','list')).peers).toEqual([])
  await call('c','start',{target},409)
  await call('b','start',{target},409)
  expect((await call('b','hide')).defense).toBeNull()
  await call('a','start',{target},409)
})
it('不接受不合法陣容、座標、軍令與別人的戰局，重送不會重複記錄',async({onTestFinished})=>{
  const call=fixture(onTestFinished)
  await call('a','save',{team:{...team,ids:Array(6).fill('wusong')}},400)
  await call('a','save',{team:{...team,pos:Array(6).fill({x:99,y:10})}},400)
  await call('b','save')
  const target=(await call('a','list')).peers[0].number
  const {ticket,match,quiz}=await call('a','start',{target})
  const choices=quiz.map((q:{answer:number})=>q.answer)
  const payload={ticket,choices,actions:[[0,'assault']],score:0,outcome:5}
  await call('b','finish',payload,409)
  await call('a','finish',{...payload,actions:[[0,'heal']]},400)
  const duel=new Duel({...match,score:5});duel.order('assault')
  while(!duel.done)duel.tick()
  const result=await call('a','finish',payload)
  expect(result.score).toBe(5);expect(result.outcome).toBe(duel.result)
  expect(await call('a','finish',payload)).toEqual(result)
  for(const id of ['a','b'])expect((await call(id,'list')).log).toEqual([result])
  expect((await call('c','list')).log).toEqual([])
})
