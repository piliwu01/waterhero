import {api} from '../ui/account';
import {toast} from '../ui/dom';
import {album} from '../core/recruit';
import {freshSave,type SaveData,type StorageLike} from './save';
import type {Command,Credit,Order,Snapshot,QuestCommand,StaffAction} from './protocol';

type Pending=Extract<Command,{op:'save'}>;
const uuid=()=>crypto.randomUUID();
const call=<T>(cmd:Command)=>api<T>('cloud',cmd);
const failure=(e:unknown)=>e instanceof Error?e.message:'連線中斷，請重新整理。';

export function legacyPart(old:SaveData,key:string,shared:boolean){
  const {captains,albums,siegeRecords,guides:_,runs:_runs,...rest}=old;
  const personal=albums?.['player:'+key];
  const s:SaveData=shared?structuredClone(rest):freshSave();
  if(captains?.[key])s.captains={[key]:captains[key]};
  if(personal)s.albums={['player:'+key]:personal};
  if(siegeRecords?.[key])s.siegeRecords={[key]:siegeRecords[key]};
  return s;
}
export class CloudSync {
  private revision=0;
  private serial=0;
  private queue:Pending[]=[];
  private sending?:Promise<void>;
  private blocked=false;
  private ordering=false;
  private retry=0;
  private status='已同步';
  private onStatus=(_s:string)=>{};
  private readonly pendingKey:string;
  private readonly mark:string;
  constructor(readonly key:string,readonly save:SaveData,private storage:StorageLike){
    this.pendingKey='waterhero.pending.'+key;
    this.mark='waterhero.import.'+key;
  }
  listen(fn:(s:string)=>void){this.onStatus=fn;fn(this.status)}
  private show(s:string){this.status=s;this.onStatus(s)}
  private remember(){
    try{
      if(this.queue.length)sessionStorage.setItem(this.pendingKey,JSON.stringify(this.queue));
      else sessionStorage.removeItem(this.pendingKey);
    }catch{/* 無法使用分頁暫存時仍直接寫入雲端 */}
  }
  private accept(s:Snapshot){
    this.revision=s.revision;this.serial=s.serial;
    if(!this.queue.length)Object.assign(album(this.save,this.key),album(s.save,this.key));
  }
  private conflict():never{
    this.blocked=true;
    this.show('版本衝突');
    throw Error('另一台裝置已有新進度。為防止覆蓋，請回江山圖點「版本衝突」重新載入。');
  }
  async connect(old:SaveData){
    let state=await call<Snapshot>({key:this.key,op:'load'});
    let pending:Pending[]=[];
    try{pending=JSON.parse(sessionStorage.getItem(this.pendingKey)||'[]')}catch{/* 沒有暫存 */}
    for(const item of pending){
      if(item.key!==this.key||item.op!=='save')continue;
      const latest=await call<Snapshot>(item);
      if(latest.conflict){
        if(!confirm('另一台裝置有更新的進度。載入雲端版本並保留本分頁未同步的備份？'))throw Error('未覆蓋任一份進度。');
        sessionStorage.setItem(this.pendingKey+'.backup',JSON.stringify(pending));break;
      }
      state=latest;
    }
    this.remember();
    const key=this.key;
    if(!this.storage.getItem(this.mark)){
      const owners=new Set([...Object.keys(old.captains??{}),...Object.keys(old.albums??{}).map(k=>k.slice(7)),...Object.keys(old.siegeRecords??{})]);
      const mine=owners.has(key);
      const unscoped=old.cleared.length||old.merit||Object.keys(old.hall).length||Object.keys(old.wrongBook).length||old.collection||old.records;
      const owner=this.storage.getItem('waterhero.import.owner');
      const shared=!!unscoped&&(!owner||owner===key)&&(mine||!owners.size)&&confirm('舊版關卡、裝備、聚義廳與錯題本曾由這台裝置共用。確定這些進度屬於你，並要匯入目前帳號嗎？若使用共用平板或無法確認，請按取消，只帶入自己的卡冊、寨主與死守紀錄。');
      if(mine||shared){
        const device=this.storage.getItem(this.mark+'.device')||uuid();
        this.storage.setItem(this.mark+'.device',device);
        try{
          state=await call<Snapshot>({op:'import',key,revision:state.revision,device,legacy:legacyPart(old,key,shared)});
        }catch(e){
          if((e as {status?:number}).status!==400||!confirm('舊資料無法移轉。是否保留本機原檔，這次只載入雲端進度？下次登入會再次嘗試移轉。'))throw e;
          return this.start(state);
        }
        if(state.conflict)throw Error('帳號另有更新，請重新登入後移轉。');
        if(shared)this.storage.setItem('waterhero.import.owner',key);
        toast('舊進度已移轉，其他裝置的招賢令不重複累加。',4800);
      }
      this.storage.setItem(this.mark,'1');
    }
    this.start(state);
  }
  private start(state:Snapshot){
    Object.assign(this.save,state.save);
    this.accept(state);
    window.addEventListener('online',()=>this.retrySave());
    window.addEventListener('beforeunload',e=>{
      if(this.queue.length||this.ordering){e.preventDefault();e.returnValue=true}
    });
  }
  private retrySave(){void this.flush().catch(()=>{})}
  persist(credit?:Credit){
    if(this.blocked)return false;
    const {albums:_,...data}=this.save;
    this.queue.push({key:this.key,nonce:uuid(),op:'save',revision:this.revision+this.queue.length,
      save:structuredClone(data),credits:credit?[credit]:[]});
    this.remember();this.show('同步中');
    this.retrySave();return true;
  }
  flush():Promise<void>{
    if(this.blocked)return Promise.reject(Error('其他裝置已更新。請重新載入雲端存檔。'));
    if(!this.queue.length)return Promise.resolve();
    if(this.sending)return this.sending;
    clearTimeout(this.retry);
    this.sending=this.drain().finally(()=>{this.sending=undefined});
    return this.sending;
  }
  private async drain(){
    try{
      while(this.queue.length){
        const s=await call<Snapshot>(this.queue[0]);
        if(s.conflict)this.conflict();
        this.queue.shift();this.remember();this.accept(s);
      }
      this.show('已同步');
    }catch(e){
      if(!this.blocked){
        if(this.status!=='待同步')toast('存檔尚未同步，請保持分頁開啟。',4000);
        this.show('待同步');
        this.retry=window.setTimeout(()=>this.retrySave(),12000);
      }else toast(failure(e),6000);
      throw e;
    }
  }
  async refresh(){
    if(this.ordering)throw Error('正在處理招賢操作，請稍候。');
    await this.flush();
    const s=await call<Snapshot>({key:this.key,op:'load'}).catch(e=>{if(!this.blocked&&!this.queue.length)this.show('待同步');throw e});
    if(this.queue.length||this.ordering||s.serial<this.serial)return;
    if(s.revision!==this.revision)this.conflict();
    this.accept(s);this.show('已同步');
  }
  async syncOrReload(){
    try{
      if(!this.blocked)await this.refresh();
      else this.conflict();
      toast('雲端進度已更新');
    }catch(e){
      if(!this.blocked){toast(failure(e));return}
      if(confirm('要重新載入最新的雲端進度嗎？未同步的進度會保留在這個分頁的備份中。')){
        if(this.queue.length)sessionStorage.setItem(this.pendingKey+'.backup',JSON.stringify(this.queue));
        this.queue=[];this.remember();location.reload();
      }
    }
  }
  async order(order:Order){
    if(this.ordering)throw Error('上一筆操作尚在處理。');
    this.ordering=true;
    try{
      await this.flush();
      const cmd:Command={key:this.key,op:'order',order,revision:this.revision,serial:this.serial,nonce:uuid()};
      this.show('同步中');
      // 網路回應遺失時只能重送原編號，不另開一筆。
      let s:Snapshot;
      try{s=await call<Snapshot>(cmd)}catch(e){
        if((e as {status?:number}).status&&Number((e as {status?:number}).status)<500)throw e;
        try{s=await call<Snapshot>(cmd)}catch{
          this.show('待同步');
          throw Error('無法確認是否入帳。請先關閉招賢再開啟，查看招賢紀錄。');
        }
      }
      if(s.revision!==this.revision&&(s.conflict||order.kind!=='exchange'||order.item!=='tie'))this.conflict();
      this.accept(s);
      if(s.conflict)throw Error('卡冊或招賢令已更新，這次沒有扣令。請確認餘額後再操作。');
      const c=this.save.captains?.[this.key],fresh=s.save.captains?.[this.key];
      if(c&&fresh)Object.assign(c,fresh);
    }finally{
      this.ordering=false;
      if(!this.blocked&&this.status==='同步中')this.show('已同步');
    }
  }
  request<T>(action:StaffAction|QuestCommand|{op:'history';before?:number}){
    return call<T>({...action,key:this.key});
  }
}
