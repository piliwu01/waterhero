import type {Album} from './recruit';
import type {SaveData} from '../save/save';

export const missions=[
  ['captain','建立寨主',1],['answer','完成第一次作答',1],['spin','首次招到兵將',1],
  ['deploy','布陣後開戰',1],['win','首次守住一波',2],['gallery','查看好漢圖鑑',1],
  ['draw','完成首次招賢',1],
] as const;
export type Task=typeof missions[number][0];
export type GuideState={seen:string[];done:Task[];skip:boolean};
export function guideState(save:SaveData,key:string){
  return (save.guides??={})[key]??={seen:[],done:[],skip:false};
}

// 雲端只接受已知項目。教學可重看，完成的任務不回退。
export function mergeGuide(old:GuideState|undefined,input:GuideState|undefined):GuideState{
  const done=missions.map(([id])=>id).filter(id=>old?.done.includes(id)||Array.isArray(input?.done)&&input.done.includes(id));
  const pages=Array.isArray(input?.seen)?input.seen.filter(id=>typeof id==='string'&&/^[a-zA-Z]{1,24}$/.test(id)):[];
  return {seen:[...new Set([...(old?.seen??[]),...pages])].slice(0,80),done,skip:typeof input?.skip==='boolean'?input.skip:!!old?.skip};
}

export function awardGuide(save:SaveData,key:string,a:Album,log:(name:string)=>void){
  const guide=save.guides?.[key];
  if(!guide)return;
  function give(id:string,label:string,n:number){
    if(a.claims.includes('guide:'+id))return;
    a.claims.push('guide:'+id);a.tickets+=n;
    log('新手任務・'+label);
  }
  for(const [id,label,n] of missions){
    if(!guide.done.includes(id))continue;
    if(id==='captain'&&!save.captains?.[key]||id==='draw'&&!a.total)continue;
    give(id,label,n);
  }
  if(missions.every(([id])=>a.claims.includes('guide:'+id)))give('all','全部完成',2);
}
