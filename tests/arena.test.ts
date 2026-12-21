import {expect,it,vi} from 'vitest'
import {key,school} from './cloudFixture'
import {Duel,formation} from '../src/arena/duel'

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

it('三臺分班、勝者原陣守擂、重送與同時挑戰不重複換主、連勝及卸任',async({onTestFinished})=>{
  const call=fixture(onTestFinished)
  const fixed=vi.spyOn(crypto,'getRandomValues').mockImplementation(a=>a)
  onTestFinished(()=>fixed.mockRestore())
  const attack=async(id:string,ids:string[],reign='')=>{
    const squad={ids,pos:formation(ids)}
    const {ticket,quiz}=await call(id,'start',{ring:0,reign,target:0,team:squad})
    const payload={ticket,choices:quiz.map((q:{answer:number})=>q.answer),actions:[[60,'assault'],[220,'assault'],[390,'assault']]}
    return ()=>call(id,'finish',payload)
  }
  const ids=team.ids
  await call('t','start',{ring:0,target:0,reign:''},400)
  await call('a','start',{ring:3,target:0,reign:''},400)
  const a=await attack('a',ids),b=await attack('b',ids)
  const win=await a()
  expect(win.outcome).toBe(1)
  expect(await a()).toEqual(win)
  expect((await b()).message).toContain('不換主')
  const list=await call('a','list'),first=list.rings[0]
  expect(list.rings).toHaveLength(3)
  expect(first.mine).toBe(true)
  expect(first.team).toEqual({ids,pos:formation(ids)})
  expect((await call('c','list')).rings[0].reign).toBe('')
  const nextView=(await call('b','list')).rings[0]
  expect(nextView).toMatchObject({name:list.name,mine:false,team:first.team})
  const next=await call('b','start',{ring:0,reign:nextView.reign,target:0})
  expect(next.match.foe).toEqual(first.team)
  await call('a','start',{ring:1,target:0,reign:''},409)
  await call('b','start',{ring:0,target:0,reign:''},409)
  const weak=['songjiang','wuyong','gongsunsheng','jun','jun','jun']
  for(let i=0;i<3;i++){
    const lose=await attack('b',weak,first.reign)
    expect((await lose()).outcome).toBe(-1)
    await lose()
  }
  expect((await call('a','list')).rings[0]).toMatchObject({defenses:3,best:3,streak:3})
  const replace=await attack('b',['wuyong','huarong','linchong','ma','ma','ma'],first.reign)
  expect((await replace()).outcome).toBe(1)
  expect((await call('b','list')).rings[0]).toMatchObject({mine:true,breaker:true,streak:0})
  expect((await call('a','retire')).rings[0].breaker).toBe(true)
  expect((await call('b','retire')).rings[0].reign).toBe('')
})
