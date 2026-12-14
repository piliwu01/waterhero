import JSZip from 'jszip';
import {parseBankRows,type RawRow,type Problem} from '../core/bank';

function nodes(root:Document|Element|undefined,tag:string){
  return root?Array.from(root.getElementsByTagNameNS('*',tag)):[];
}
const attr=(el:Element,name:string)=>el.getAttribute(name)??'';
const ref=(el:Element,key='id')=>el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships',key)||attr(el,'r:'+key);
const text=(el:Element)=>nodes(el,'t').map(t=>t.textContent).join('');
async function picture(file:JSZip.JSZipObject){
  const bm=await createImageBitmap(await file.async('blob'));
  const k=Math.min(1,1600/Math.max(bm.width,bm.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(k*bm.width));canvas.height=Math.max(1,Math.round(k*bm.height));
  const g=canvas.getContext('2d')!;
  g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);
  g.drawImage(bm,0,0,canvas.width,canvas.height);bm.close();
  return canvas.toDataURL('image/webp',.88);
}

export async function readWorkbook(file:File){
  if(!/\.xlsx$/i.test(file.name)||file.size>24*1024*1024)throw Error('請選擇 24 MB 以內的 .xlsx 檔。');
  const zip=await JSZip.loadAsync(file);
  async function xml(path:string){
    const f=zip.file(path);
    if(!f)return;
    const doc=new DOMParser().parseFromString(await f.async('string'),'application/xml');
    if(nodes(doc,'parsererror').length)throw Error('Excel 工作表損壞，請另存為 .xlsx 後重試。');
    return doc;
  }
  async function links(path:string){
    const index=path.lastIndexOf('/')+1;
    const doc=await xml(path.slice(0,index)+'_rels/'+path.slice(index)+'.rels');
    const map=new Map<string,string>();
    for(const r of nodes(doc,'Relationship')){
      if(attr(r,'TargetMode')==='External')continue;
      map.set(attr(r,'Id'),decodeURIComponent(new URL(attr(r,'Target'),'https://xlsx.local/'+path).pathname.slice(1)));
    }
    return map;
  }
  // Excel 365 儲存格圖片由 metadata 對應到 richData，再找實際圖檔。
  const richPath='xl/richData/richValueRel.xml';
  const rr=await links(richPath);
  const targets=nodes(await xml(richPath),'rel').map(el=>rr.get(ref(el)));
  const structures=nodes(await xml('xl/richData/rdrichvaluestructure.xml'),'s').map(el=>
    Math.max(0,nodes(el,'k').findIndex(k=>attr(k,'n')==='_rvRel:LocalImageIdentifier')));
  const rich=nodes(await xml('xl/richData/rdrichvalue.xml'),'rv').map(el=>
    targets[Number(nodes(el,'v')[structures[+attr(el,'s')]??0]?.textContent)]);
  const md=await xml('xl/metadata.xml');
  const rvb=nodes(md,'rvb').map(el=>+attr(el,'i'));
  const vm=nodes(nodes(md,'valueMetadata')[0],'bk').map(el=>{
    const v=Number(nodes(el,'rc')[0]?.getAttribute('v'));return rvb[v]??v;
  });
  const strings=nodes(await xml('xl/sharedStrings.xml'),'si').map(text);
  const wb='xl/workbook.xml',parts=await links(wb);
  const rows:RawRow[]=[],errors:Problem[]=[];
  let found=false;
  for(const tab of nodes(await xml(wb),'sheet')){
    const sheet=attr(tab,'name'),path=parts.get(ref(tab));
    if(!path||sheet==='填寫說明')continue;
    const images=new Map<number,string[]>();
    function add(n:number,p:string){images.set(n,[...images.get(n)??[],p])}
    for(const drawing of (await links(path)).values()){
      if(!drawing.includes('/drawings/')||!drawing.endsWith('.xml'))continue;
      const refs=await links(drawing),doc=await xml(drawing);
      for(const a of [...nodes(doc,'oneCellAnchor'),...nodes(doc,'twoCellAnchor')]){
        const blip=nodes(a,'blip')[0],row=nodes(nodes(a,'from')[0],'row')[0];
        if(blip&&row)add(Number(row.textContent)+1,refs.get(ref(blip,'embed'))??'');
      }
    }
    let headers:Map<string,string>|undefined;
    for(const row of nodes(await xml(path),'row')){
      const n=+attr(row,'r'),cells=new Map<string,string>();
      for(const cell of nodes(row,'c')){
        const t=attr(cell,'t'),v=nodes(cell,'v')[0]?.textContent??'';
        let val=t==='inlineStr'?text(cell):t==='s'?strings[+v]??'':v;
        if(attr(cell,'vm')){
          const k=+attr(cell,'vm')-1;add(n,rich[vm[k]??k]??'');val='';
        }
        cells.set(attr(cell,'r').replace(/\d/g,''),val.trim());
      }
      if(!headers){
        const names=[...cells.values()];
        if(['題目','選項A','選項B','選項C','選項D','答案'].every(s=>names.includes(s))){headers=cells;found=true}
        continue;
      }
      const values:Record<string,string>=Object.create(null);
      for(const [key,name] of headers)values[name]=cells.get(key)??'';
      const r:RawRow={sheet,rowNumber:n,values};
      if(['待審','範例','停用','暫停','REVIEW'].includes(values.狀態?.toUpperCase())){rows.push(r);continue}
      const pics=images.get(n)??[];
      const invalid=(reason:string)=>errors.push({sheet,rowNumber:n,reason});
      if(pics.length>1||(pics.length&&values.圖片)){invalid('每題只可放一張圖或一個網址。');continue}
      if(pics.length){
        try{r.image=await picture(zip.file(pics[0])!)}catch{invalid('無法讀取附圖，請改貼 PNG 或 JPG。');continue}
      }else if(values.圖片&&!/^https:\/\/\S+$/.test(values.圖片)){invalid('請使用完整的 https 圖片網址。');continue}
      else if(!values.圖片&&['A','B','C','D'].some(k=>/^[（(][A-DＡ-Ｄ][）)]$/.test(values['選項'+k]))){invalid('選項只有代號，請附上選項圖。');continue}
      rows.push(r);
    }
  }
  if(!found)throw Error('找不到題庫表頭，請確認有題目、選項 A 至 D、答案欄。');
  const result=parseBankRows(rows,s=>s);
  // 與原有匯入工具使用同一組題目識別碼，保留錯題紀錄。
  await Promise.all(result.questions.map(async q=>{
    const bytes=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(q.id));
    q.id=Array.from(new Uint8Array(bytes).slice(0,6),n=>n.toString(16).padStart(2,'0')).join('');
  }));
  result.skipped.push(...errors);
  return result;
}
