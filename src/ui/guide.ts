import { h, icon } from './dom';
import { C } from '../data/constants';
import './school.css';

type GuidePage=[string,string,[string,string][]];
const basics:GuidePage[]=[
  ['快速上手','map',[
    ['選一卷出發','在江山圖點城寨看敵情，按「進入關卡」。用手指拖曳地圖，按「全圖」看路線，點上方卷名回到目前關卡。'],
    ['每波做三件事','先答 5 題賺銀兩，再轉石碣招兵。把兵將拖到戰場，近戰在前、弓弩手在後，按「繼續」開戰。'],
    ['守住 6 波','第 3 波迎戰中頭目，第 4 波守過審判可得銀兩和重轉令，第 6 波擊敗魔王，通關後解鎖下一卷。卷一通關後可從江山圖進入「死守梁山」，每 5 波有頭目，每 10 波擊敗魔王可選本局強化。'],
    ['回山寨變強','通關賺聚義點，到聚義廳永久升級糧倉、寨牆和教頭。點「錯題本」挑戰錯題復仇，每題初次訂正得 1 點，連續答對 2 次移除。']]],
  ['答題加成','silver',[
    ['每題 60 秒','答對易、中、難題各得 8、10、15 兩。答錯仍有 3 成，每波另有 4 兩。連對 3 題可拿 1 張重轉令。'],
    ['答得越準，全軍越強','這一波答對幾題，就用下方對應的攻擊倍率。下一波重新計算。'],
    ['魔王弱點','第 6 波第 1 題是典故題，答對即可揭露弱點。']]],
  ['布陣招兵','army',[
    ['轉石碣找連線','橫、直、斜共 8 條線，同陣營的 3 格連線就能出兵。帥旗可代替任一陣營。有好漢頭像就召喚武將，沒有就出小兵。'],
    ['差一格怎麼辦？','每波可免費按一次「微移」，把一整行向下移。連續 2 轉沒招到武將，下一轉保證連到英雄格。'],
    ['自由布陣','武將 '+C.army.generalCap+' 位、小兵 '+C.army.soldierCap+' 名。近戰預設站前排、遠程站後排，布陣區內可任意拖曳。小兵滿員再招換 '+C.slot.overflowSilver+' 兩，武將滿員可合併張數。'],
    ['銀兩可以留','每波首轉 '+C.economy.spinCost+' 兩，每轉再加 '+C.economy.spinCostStep+' 兩，下一波重置。銀兩會留下，也可以到商店用招安令指定已解鎖的好漢。']]],
  ['武將與轉職','gallery',[
    ['升星選招式','同名武將累積 2 張升二星、4 張升三星。二星時可以保留原招式或改學典故招式，選定後不能改。三星會自動施放絕技，可在好漢圖鑑點「試看絕技」。'],
    ['鎖定主力','鎖住的武將不會被吸收。重複召喚或吸收時可能獲得神力、神行、鐵布衫、破甲或回春印記，可以疊加。'],
    ['小兵也能轉職','步兵、騎兵、水兵和弓弩手練到滿級，每卷每兵種可免費選 1 名精銳轉職，保留練兵加成。下一波小兵回到原位並補滿血。'],
    ['搭配好漢','同陣營不同武將達 2、3、4 位時，步軍減傷、馬軍增傷、水軍加快攻速、軍師提升全軍攻擊。二龍山、七星聚義等組合另有加成，詳見好漢圖鑑。到圖鑑查 5 組雙人組合技，兩位同時在場且存活時，每波最多自動發動一次。']]],
  ['覺醒與奇遇','gallery',[
    ['結義試煉','情義滿 12 點，到情義簿結義。帶著好漢出戰完成個人試煉，永久獲得覺醒能力。三星還能選寒冰、烈焰、雷霆，當局有效。'],
    ['天罡附體','隨機一名存活武將覺醒 10 秒，立即額外施放一次絕技，無星級限制。'],
    ['戰場奇遇','寶箱只需點一下。洪水會推退小兵，水軍傷害提高 35%。'],
    ['絕境逆轉','每局一次，兵將全倒時觸發，與城防多寡無關。有 30 秒答題。答對全軍回復 45% 體力、無敵 3 秒並反攻。'],
    ['隱藏魔王','主線通關且整備答對率達 90%，可加賽 3 題。答對 2 題獲得專屬戰旗，回情義簿換旗。']]],
  ['守城闖關','gate',[
    ['守住城防','敵人會追擊我方部隊。全軍覆沒扣 7 點城防，歸零就失守。第 6 波須擊敗魔王。魔王半血時限時 30 秒答題，答對打斷重擊並使其暈眩 3 秒，答錯或逾時全隊受傷。'],
    ['看地形和天氣','山林利步軍，村莊利步軍與軍師，平原利騎兵，水泊利水軍。雨天弓箭射程縮短，雪天行軍變慢。'],
    ['戰況危急就敲鐘','每波最多敲鐘 2 次，花較多銀兩讓援軍直接上場。留些銀兩應急。'],
    ['天書三選一','石碣累積轉到一定次數，可從 3 本天書選 1 本，整卷有效。越到後面越容易遇見天罡級天書。']]],
  ['全班討伐','battle',[
    ['老師開房','在江山圖點「全班討伐」，選魔王和 5、10 或 15 分鐘，投影 6 位數房號。'],
    ['學生入隊','輸入房號，選 3 位好漢。全班到齊後老師按「全班開戰」。中斷時按「回到房間」。'],
    ['接力攻擊','答對才有傷害，連對可提高輸出。選「助威」並答對，自己少打 4 點，下一位答對的隊友多打 6 點，水軍或軍師助威多打 8 點。'],
    ['領取獎勵','時間內合力擊敗魔王，參戰同學開啟結算可領 3 點聚義點。']]]
];

export function howTo(){openGuide('玩法說明',basics)}

export function openGuide(heading:string,pages:GuidePage[]){
  const d=h('dialog',{class:'school guide'+(pages===basics?'':' rule-panel'),'aria-label':heading});
  const body=h('section',{class:'school-body','aria-live':'polite'});
  const count=h('span');
  let page=0;
  const tabs=pages.map(([title],i)=>h('button',{onclick:()=>show(i)},title));
  const prev=h('button',{onclick:()=>show(page-1)},'上一頁');
  const next=h('button',{onclick:()=>show(page+1)},'下一頁');
  function show(i:number){
    page=i;
    prev.disabled=!i;next.disabled=i===pages.length-1;
    count.textContent=(i+1)+' / '+pages.length;
    tabs.forEach((tab,n)=>tab.setAttribute('aria-pressed',String(n===i)));
    const [title,img,items]=pages[i];
    body.replaceChildren(h('h3',null,icon(img),title));
    items.forEach(([label,text],n)=>{
      body.append(h('p',null,h('strong',null,label),text));
      if(pages===basics&&i===1&&n===1)body.append(h('div',{class:'multipliers'},...C.battleReadiness.map((v,j)=>h('span',null,j+' 題',h('b',null,'×'+v)))));
    });
    body.scrollTop=0;
  }
  d.append(h('header',null,heading,h('button',{onclick:()=>d.close()},'關閉')),
    h('nav',{'aria-label':'說明主題'},...tabs),body,h('footer',null,prev,count,next));
  show(0);
  d.onclick=e=>{if(e.target===d)d.close()};
  d.onclose=()=>d.remove();
  document.body.append(d);d.showModal();
}
