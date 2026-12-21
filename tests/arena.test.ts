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
  for(let i=0;i<10;i++){
    const lose=await attack('b',weak,first.reign)
    expect((await lose()).outcome).toBe(-1)
    await lose()
  }
  expect((await call('a','list')).rings[0]).toMatchObject({defenses:10,best:10,streak:10})
  const replace=await attack('b',['wuyong','huarong','linchong','ma','ma','ma'],first.reign)
  expect((await replace()).outcome).toBe(1)
  expect((await call('b','list')).rings[0]).toMatchObject({mine:true,breaker:true,slayer:true,streak:0})
  const changed=await call('a','list')
  expect(changed.weekly[0]).toEqual({name:list.name,wins:1,holds:10})
  expect((await call('c','list')).weekly).toEqual([])
  expect(changed.loss.report.attacker).toBe(changed.rings[0].name)
  expect((await call('a','news')).lost).toBe(true)
  await call('a','ack',{reign:first.reign})
  expect((await call('a','news')).lost).toBe(true)
  await call('a','ack',{reign:changed.loss.reign})
  expect((await call('a','news')).lost).toBe(false)
  expect((await call('a','retire')).rings[0].breaker).toBe(true)
  expect((await call('b','retire')).rings[0].reign).toBe('')
})

it('奇境依帳號續玩，舊分頁不能重複結算，同一局只接受伺服器抽出的祕笈',async({onTestFinished})=>{
  const call=fixture(onTestFinished)
  const act=(action:string,rev:number,params:object={},status=200)=>call('a','realm',{action,rev,...params},status)
  const first=(await act('new',0)).state
  expect(first.team).toHaveLength(3)
  expect(first.routes[4]).toEqual(['mid'])
  expect(first.routes[9]).toEqual(['final'])
  expect((await call('b','realm',{action:'load'})).state).toBeNull()
  await act('settle',1,{},400)
  await act('route',1,{index:0})
  const {quiz,state}=await act('quiz',2)
  expect(quiz).toHaveLength(3)
  expect(state.answers).toBeUndefined()
  const choices=quiz.map((q:{answer:number})=>q.answer)
  await act('answer',2,{choices},409)
  const battle=(await act('answer',3,{choices})).state
  expect(battle.score).toBe(3)
  expect((await act('load',0)).state).toEqual(battle)
  const reward=(await act('settle',4)).state
  expect(new Set(reward.offer).size).toBe(3)
  await act('settle',4,{},409)
  await act('pick',5,{index:3},400)
  const next=(await act('pick',5,{index:1})).state
  expect(next.levels[reward.offer[1]]).toBe(1)
  expect(next.floor).toBe(2)
  expect((await act('new',6)).state.best).toBe(1)
})

it('奇境分支含商店、休息、奇遇與隱王，能完成十層並保留紀錄',async({onTestFinished})=>{
  const call=fixture(onTestFinished)
  const fixed=vi.spyOn(crypto,'getRandomValues').mockImplementation(a=>a)
  onTestFinished(()=>fixed.mockRestore())
  let rev=0
  const step=async(action:string,params:object={})=>{
    const result=await call('a','realm',{action,rev,...params})
    rev=result.state.rev
    return result
  }
  let {state}=await step('new')
  const visited:string[]=[]
  for(let floor=1;floor<=10;floor++){
    const paths=state.routes[floor-1]
    const branch=paths.findIndex((v:string)=>v!=='battle'&&(v!=='shop'||state.coins>=30))
    const index=branch<0?paths.indexOf('battle'):branch
    visited.push(paths[index])
    state=(await step('route',{index})).state
    if(state.phase==='quiz'){
      const {quiz}=await step('quiz')
      await step('answer',{choices:quiz.map((q:{answer:number})=>q.answer)})
      state=(await step('settle')).state
    }
    if(state.phase==='reward'){
      const id=state.offer[0],before=state.levels[id]
      state=(await step('pick',{index:0})).state
      expect(state.levels[id]).toBe(Math.min(3,before+(paths[index]==='hidden'?2:1)))
    }
    expect(state.phase,visited.join(',')).toBe(floor===10?'won':'map')
  }
  expect(visited).toEqual(expect.arrayContaining(['rest','mystery','hidden','shop','elite','mid','final']))
  expect((await step('new')).state.best).toBe(10)
})
