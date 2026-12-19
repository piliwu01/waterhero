/** 故事卡的像素佈景。僅使用本檔的固定圖元，不插入外部文字。 */
const temple=`<path fill="#432828" d="M0 28h50v38H0z"/><path fill="#a24429" d="M2 25h8v40H2zM39 25h7v40h-7zM13 34h23v31H13z"/>
<path fill="#222638" d="M0 11h31l5 5 6 4 8 3 7-2-3 8H0z"/><path fill="#f0fcff" d="M0 9h31l8 7 10 4 8-1v4l-9 2-13-5-5-4H0z"/>
<path fill="#ffe9ac" d="M16 39h7v10h-7zM26 39h7v10h-7z"/><path fill="#fff6de" d="M0 63h26v4h16v6H0z"/>`;
const willow=`<path fill="#482e25" d="M30 8h7v18l-3 6v18l5 6 10 4v4H37l-4 5h-6l2-7-13 3-4-3 12-6 2-21-10-12v-5l11 6z"/>
<path fill="#916128" d="M29 24h4v8h-2v21l-6 5h-3l6-9z"/>
<path fill="#15483c" d="M0 7h12V2h37v5h11v11h-8v18h-4V17h-6v22h-3V21H19v12h-3V19H9v24H6V22H0z"/>
<path fill="#6c9b39" d="M0 5h16V1h28v4h9v5H39v5H27v-5H12v6H0z"/>`;
const lantern=`<path fill="#5a2026" d="M-4 1h8v3h-8zM-6 4H6v3h2v10H5v3H-5v-3h-3V7h2z"/>
<path fill="#e34c20" d="M-5 5H5v2h2v8H5v3H-5v-3h-2V7h2z"/>
<path fill="#ffb336" d="M-3 6h5v11h-5zM-4 19h8v2h-8zM-1 21h2v5h-2z"/>`;
const pot=`<path fill="#2b1920" d="M-6 0H6v3H4v3h4v3h2v11H7v3H-7v-3h-3V9h2V6h4V3h-2z"/><path fill="#844124" d="M-4 6h8v3h3v9H4v2H-5v-2h-2V9h3z"/><path fill="#d33a20" d="M-6 0H6v3H-6zM0 7l6 6-6 6-6-6z"/><path fill="#ffbe53" d="M-1 11h2v4h-2z"/>`;
const at=(x:number,y:number,p:string)=>'<g transform="translate('+x+' '+y+')">'+p+'</g>';
// 遠景樹冠、垂枝及銅釘，沿用 160 × 80 的像素網格。
const leaves=Array.from({length:44},(_,i)=>{
  const x=i*17%59,y=(i*i*17+3*i)%18;
  const color=['#336442','#55852e','#86a139','#aaba4c'][i%4];
  return '<path fill="'+color+'" d="M'+x+' '+y+'h5v2h-3v2h-5v-2h3z"/>';
}).join('');
const vines=[4,9,13,19,39,43,51,54,58].map(x=>{
  const len=7+x*13%23;
  return '<path stroke="#29492d" fill="none" d="M'+x+' 11v'+len+'"/>'+
    Array.from({length:Math.floor(len/3)},(_,k)=>'<path fill="'+(k%2?'#689232':'#92ab43')+'" d="M'+x+' '+(12+3*k)+'h'+(k%2?-2:2)+'v3h1v-1z"/>').join('');
}).join('');
const pieces:Record<string,string>={
  snow:temple+'<path fill="#553326" d="M19 38h1v12h-1zM29 38h1v12h-1zM15 43h19v1H15zM2 27h41v4H2z"/><path fill="#ffe68e" d="M12 26h24v2H12zM20 54h2v2h-2zM25 54h2v2h-2z"/><path fill="#90afca" d="M0 65h35v2H0zM0 69h42v2H0z"/>'+ Array.from({length:90},(_,i)=>'<rect x="'+(i*73%160)+'" y="'+(i*i*13%79)+'" width="2" height="1" fill="#fff"/>').join(''),
  lantern:'<path fill="none" stroke="#39182a" stroke-width="2" d="M0 0L80 10 160 0"/>'+[12,46,80,114,148].map(x=>at(x,9-Math.abs(80-x)/9,lantern)).join(''),
  gifts:at(77,46,pot)+at(91,51,pot)+at(69,55,pot),
  willow:at(4,5,willow+vines+leaves),
  tiger:'<path fill="#45251a" d="M77 27h4v35h-4zM65 30h28v16H65z"/><path fill="#ffdf95" d="M67 32h24v12H67z"/><path fill="#8a341c" d="M72 34h3v7h-3zM78 34h3v8h-3zM84 34h3v6h-3z"/>',
  forest:[1,9,75,145,155].map((x,i)=>at(x,0,'<path fill="#241c18" d="M0 0h6v54l4 6H-3l3-7V35l-9-11h4l5 6z"/><path fill="#563924" d="M1 0h2v53H1z"/><path fill="#233927" d="M-19 0h39v'+(10+4*i)+'h-39z"/>'+at(-20,-4,leaves))).join('')
};
export function scenery(id:string){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 80" shape-rendering="crispEdges">'+pieces[id]+'</svg>';
  return 'data:image/svg+xml,'+encodeURIComponent(svg);
}
