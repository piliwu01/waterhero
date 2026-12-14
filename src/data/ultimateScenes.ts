// 台詞為遊戲原創。三音依序為引子、亮相、收勢，單位為 Hz。
export const SCENES = {
  wusong: ['酒壯英雄膽，接我五招！','#ff882e','tiger',[147,220,110]],
  luzhishen: ['灑家這一喝，群山也要醒！','#f7b735','quake',[110,165,82]],
  likui: ['哥哥莫慌，鐵牛來也！','#ff5146','whirl',[130,196,98]],
  yangzhi: ['校場之上，見個高低！','#65bfff','slash',[220,330,147]],
  shixiu: ['跟緊我，前頭白楊樹下轉！','#8dd854','leaf',[294,370,440]],
  xiezhen: ['兄弟同心，哪座牢關得住！','#f2a34d','whirl',[175,262,131]],
  linchong: ['風雪再大，也擋不住我！','#86dfff','snow',[330,494,659]],
  qinming: ['雷霆過處，烈火燎原！','#ff532e','fire',[123,247,98]],
  huyanzhuo: ['烏騅踏雪，誰敢攔路！','#a8b8ff','snow',[196,294,392]],
  guansheng: ['回軍救援？遲了！','#43d6a5','slash',[165,247,123]],
  suochao: ['頭一陣，讓我先來！','#ffb330','slash',[247,370,185]],
  dongping: ['看我雙槍並進！','#ea7ca0','double',[277,415,554]],
  ruanxiaoer: ['蘆葦一動，水軍齊出！','#58d9bd','wave',[196,262,330]],
  ruanxiaowu: ['借一陣風，送滿江火！','#ff783d','fire',[165,330,247]],
  ruanxiaoqi: ['好酒歸我，空船還你！','#47befc','wave',[262,392,330]],
  zhangshun: ['浪裡來去，誰能捉我？','#6ae6ff','wave',[220,294,440]],
  lijun: ['一聲號令，百舸爭先！','#55c3e6','wave',[294,392,587]],
  zhangheng: ['夜深了，該咱們上場！','#8a9aff','whirl',[147,294,196]],
  songjiang: ['眾兄弟，隨我破莊！','#ffd054','flag',[262,330,523]],
  wuyong: ['此局，早在我掌中。','#c29aff','stars',[370,494,740]],
  gongsunsheng: ['雲起芒碭，雷落九天！','#b48aff','bolt',[98,294,74]],
  huarong: ['雁過長空，弦響雲開！','#6bd2ff','volley',[392,587,784]],
  yanqing: ['主人莫急，小乙在此！','#79edcb','volley',[349,523,698]],
  daizong: ['八百里路，轉眼便到！','#45dfc6','wind',[330,440,660]],
  shiqian: ['噓，這一趟可沒白跑！','#ffe565','coin',[494,659,988]],
  andaoquan: ['有我在，諸位安心！','#71ed99','heal',[349,440,523]],
} as const;

export type SceneId = keyof typeof SCENES;
export type Motif = typeof SCENES[SceneId][2];
