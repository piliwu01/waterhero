export const COMBOS = [
  {id:'rush', pair:['wusong','luzhishen'], name:'龍虎雙煞', effect:'兩人突進，各造成 150% 傷害，擊退前排敵人'},
  {id:'storm', pair:['linchong','qinming'], name:'風火連營', effect:'兩人各對全場敵軍造成 120% 傷害'},
  {id:'plan', pair:['songjiang','wuyong'], name:'運籌帷幄', effect:'本波額外獲得 40 點軍令'},
  {id:'wind', pair:['likui','daizong'], name:'神行旋風', effect:'全隊攻速提高 60%，持續 6 秒'},
  {id:'aim', pair:['huarong','yanqing'], name:'百步穿楊', effect:'兩人各造成 250% 傷害，優先狙擊頭目'},
] as const;
export type Combo = typeof COMBOS[number];

export const ROARS:Record<string,string> = {
  tiger:'嗷——！這座山岡，誰也休想過！',
  zhubiao:'莊門還在，祝家就沒有輸！',
  huyan:'連環馬，合陣再衝！',
  gaoqiu:'水陸齊進，今日定要踏平梁山！',
  wuyanguang:'列陣！讓他們見識太乙混天象陣！',
  tianhu:'想取威勝，先過我這一關！',
  wangqing:'擂鼓！隨我殺出重圍！',
  fangla:'清溪深處，便是決勝之地！',
};
