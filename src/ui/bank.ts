import { api } from './account';
import { h, asset } from './dom';
import type { Question } from '../core/quiz';

interface Status {version:string;count:number}
export function manageBank(){
  const dialog=h('dialog',{class:'school bank','aria-label':'題庫管理'});
  const close=h('button',{onclick:()=>dialog.close()},'關閉');
  const body=h('section',{class:'school-body'});
  const status=h('div',{role:'status'},'正在讀取全校題庫…');
  const actions=h('div',{class:'actions'});
  const preview=h('div');
  const file=h('input',{type:'file',accept:'.xlsx',hidden:true});
  const choose=h('button',{onclick:()=>file.click()},'選擇 Excel');
  const restore=h('button',{onclick:()=>confirmBank()},'恢復內建題庫');
  let current:Status,busy=false;
  function lock(value:boolean){
    busy=value;
    file.disabled=choose.disabled=restore.disabled=close.disabled=value;
  }
  dialog.oncancel=e=>{if(busy)e.preventDefault()};
  dialog.onclose=()=>dialog.remove();
  function show(data:Status){
    current=data;
    status.textContent='全校使用中　'+(data.version==='builtin'?'內建':'老師匯入')+'題庫 · '+data.count+' 題';
    actions.replaceChildren(choose,h('a',{href:asset('waterhero-template.xlsx'),download:'水滸題庫範本.xlsx'},'下載範本'));
    if(data.version!=='builtin')actions.append(restore);
  }
  function error(e:unknown){
    return h('p',{role:'alert',class:'issues'},e instanceof Error?e.message:'無法完成操作，請重試。');
  }
  function confirmBank(questions?:Question[]){
    const cancel=h('button',{onclick:()=>{notice.remove();lock(false)}},'取消');
    const apply=h('button',{class:'primary',onclick:async()=>{
      cancel.disabled=apply.disabled=true;
      apply.textContent='套用中…';
      try{
        const next=await api<Status>('bank',{action:questions?'replace':'restore',version:current.version,questions});
        show(next);
        preview.replaceChildren(h('p',{role:'status'},'全校題庫已更新。下次進入關卡或新開討伐房間時生效。'));
        body.scrollTop=0;
      }catch(e){notice.replaceChildren(error(e))}
      finally{lock(false)}
    }},'確認套用');
    const notice=h('div',{class:'sample'},h('strong',null,'確定以'+(questions?questions.length+' 題':'內建題庫')+'替換全校目前的題庫？'),
      '現有題庫會被覆蓋，已開始的關卡與討伐不受影響。',h('div',{class:'actions'},cancel,apply));
    lock(true);
    preview.prepend(notice);
    cancel.focus();
    notice.scrollIntoView({block:'start'});
  }
  file.onchange=async()=>{
    const selected=file.files?.[0];if(!selected||busy)return;
    lock(true);file.value='';
    preview.replaceChildren(h('p',{role:'status'},'正在檢查題目與圖片…'));
    try{
      const {readWorkbook}=await import('./workbook');
      const {questions,skipped,warnings}=await readWorkbook(selected);
      preview.replaceChildren(h('strong',null,selected.name),
        h('p',null,'可用 '+questions.length+' 題（含圖 '+questions.filter(q=>q.image).length+' 題） · 略過 '+skipped.length+' 列 · 提醒 '+warnings.length+' 列'));
      if(skipped.length||warnings.length)preview.append(h('details',{class:'issues',open:!questions.length},
        h('summary',null,'查看略過原因與提醒'),...[...skipped,...warnings].map(p=>h('p',null,p.sheet+' 第 '+p.rowNumber+' 列　'+p.reason))));
      if(!questions.length){preview.append(h('p',null,'沒有可用題目，請修改後重新選檔。'));return}
      if(questions.length>3000||new Blob([JSON.stringify(questions)]).size>8*1024*1024-256){
        preview.append(h('p',{class:'issues'},'請將題庫縮減至 3000 題以內，含圖片的匯入資料不可超過 8 MB。'));return;
      }
      const sample=h('div',{class:'sample'});
      let index=0;
      function draw(){
        const q=questions[index];
        sample.replaceChildren(h('strong',null,'預覽 '+(index+1)+' / '+questions.length+'　'+q.difficulty),
          h('p',null,q.text),q.image?h('img',{src:q.image,alt:'題目附圖',referrerpolicy:'no-referrer'}):'',
          ...q.options.map((v,i)=>h('div',null,'ABCD'[i]+'　'+v)),
          h('strong',null,'正解 '+ 'ABCD'[q.answer]),q.explanation??'');
      }
      draw();
      preview.append(h('div',{class:'actions'},
        h('button',{onclick:()=>{index=(index+questions.length-1)%questions.length;draw()}},'上一題'),
        h('button',{onclick:()=>{index=(index+1)%questions.length;draw()}},'下一題'),
        h('button',{class:'primary',onclick:()=>{if(!busy)confirmBank(questions)}},'套用全校題庫')),sample);
    }catch(e){preview.replaceChildren(error(e))}
    finally{lock(false)}
  };
  body.append(status,h('p',null,'可直接使用《取經 81 難》的 .xlsx 檔。答案填 A 至 D 或 1 至 4，每題可附一張圖。範例、待審及停用列會略過。'),
    h('p',null,'單人闖關另保留 8 題水滸典故。新開的討伐使用匯入題目。'),file,actions,preview);
  dialog.append(h('header',null,'題庫管理',close),body);
  document.body.append(dialog);dialog.showModal();
  void api<Status>('bank',{action:'status'}).then(show).catch(e=>status.replaceChildren(error(e)));
}
