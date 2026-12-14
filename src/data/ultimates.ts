// ★★★ 絕技：好漢升到三星才學會，每波戰鬥發動一次。
// 典故取自《水滸傳》原著；效果歸成 8 類，戰鬥程式依 kind 與參數套用。

/** 效果類型：震地、旋擊、重擊、連珠、天降、激勵、回春、奇計 */
export type UltKind = 'quake' | 'whirl' | 'strike' | 'volley' | 'sky' | 'rally' | 'heal' | 'trick';

export const ULT_KIND_NAME: Record<UltKind, string> = {
  quake: '震地', whirl: '旋擊', strike: '重擊', volley: '連珠', sky: '天降', rally: '激勵', heal: '回春', trick: '奇計',
};

export interface Ultimate {
  heroId: string;
  id: string;
  name: string;
  /** 原著典故（一句） */
  story: string;
  /** 效果說明（給學生看） */
  desc: string;
  kind: UltKind;
  /** 戰鬥程式用的細項 */
  mode: string;
  /** 傷害倍率（相對一般攻擊）、段數、目標數、持續秒數、加成 */
  power?: number;
  hits?: number;
  targets?: number;
  secs?: number;
  bonus?: number;
}

type Def = [heroId: string, id: string, name: string, story: string, desc: string, kind: UltKind, mode: string, p?: Partial<Pick<Ultimate, 'power' | 'hits' | 'targets' | 'secs' | 'bonus'>>];

const DEFS: Def[] = [
  // 步軍
  ['wusong', 'jiangMenShen', '醉打蔣門神', '武松替施恩出頭，一路喝酒到快活林，醉中用「玉環步、鴛鴦腳」打倒蔣門神。', '對前方敵人連打 5 下，每下 150%', 'strike', 'combo', { power: 1.5, hits: 5 }],
  ['luzhishen', 'wutaiShan', '大鬧五台山', '魯智深在五台山出家，喝醉後打壞山門金剛，鬧得全寺不得安寧。', '全場敵人暈眩 1.5 秒（魔王 0.5 秒）', 'quake', 'stunAll', { secs: 1.5 }],
  ['likui', 'jiangzhouRescue', '江州劫法場', '宋江在江州被押上法場，李逵掄雙斧從茶坊樓上跳下，殺開一條血路。', '周圍敵人連受 4 次 80% 傷害', 'whirl', 'spin', { power: 0.8, hits: 4 }],
  ['yangzhi', 'beijingDuel', '北京鬥武', '楊志在大名府校場和索超比武，大戰五十回合不分勝負，梁中書讓兩人都升了官。', '對全場最強的敵人一擊 400%', 'strike', 'strongest', { power: 4 }],
  ['shixiu', 'panTuoRoad', '探盤陀路', '石秀扮成樵夫潛入祝家莊，問出「見白楊樹就轉彎」的走法，宋江大軍才走得出盤陀路。', '8 秒內全隊攻擊 +30%', 'rally', 'teamAtk', { secs: 8, bonus: 0.3 }],
  ['xiezhen', 'jailBreak', '雙越獄', '解珍、解寶射虎卻被毛太公誣陷入獄，顧大嫂、孫立劫牢救出兄弟。', '周圍敵人連受 3 次 100% 傷害', 'whirl', 'spin', { power: 1, hits: 3 }],
  // 馬軍
  ['linchong', 'snowNightLiangshan', '雪夜上梁山', '林沖被逼得走投無路，雪夜投奔梁山。', '本波林沖攻擊 +50%、攻速 +30%', 'rally', 'selfRage', { bonus: 0.5 }],
  ['qinming', 'rubbleField', '夜走瓦礫場', '宋江派人假扮秦明燒了青州城外村莊，秦明回城被拒、家眷遇害，只好上梁山。', '全場火焰，3 秒內每秒灼燒 60%', 'sky', 'fire', { power: 0.6, secs: 3 }],
  ['huyanzhuo', 'snowHoofSteed', '踢雪烏騅', '呼延灼的寶馬踢雪烏騅是皇帝御賜，日行千里。', '向前衝鋒，撞擊一整排敵人 200%', 'whirl', 'charge', { power: 2 }],
  ['guansheng', 'weiZhao', '圍魏救趙', '關勝提議不直接救大名府，改攻梁山，逼宋江回兵。', '直取最後排的敵人，一擊 300%', 'strike', 'rearmost', { power: 3 }],
  ['suochao', 'eastFieldDuel', '東郭爭功', '索超外號「急先鋒」，在東郭校場搶著出陣比武。', '開戰第一擊 500%', 'strike', 'firstStrike', { power: 5 }],
  ['dongping', 'twinSpearBreak', '雙槍破陣', '董平人稱「英勇雙槍將」，守東平府時親自出城迎戰梁山。', '雙槍連刺 6 下，每下 70%', 'volley', 'combo', { power: 0.7, hits: 6 }],
  // 水軍
  ['ruanxiaoer', 'reedAmbush', '蘆葦蕩伏兵', '何濤率官兵到石碣村抓人，三阮藏在蘆葦蕩裡伏擊。', '8 秒內水軍攻擊 +50%', 'rally', 'shuiAtk', { secs: 8, bonus: 0.5 }],
  ['ruanxiaowu', 'burnBoats', '火燒官船', '三阮放出火船，燒掉何濤的官船。', '全場火焰，3 秒內每秒灼燒 50%（戰船加倍）', 'sky', 'fire', { power: 0.5, secs: 3, bonus: 2 }],
  ['ruanxiaoqi', 'stealWine', '倒船偷御酒', '朝廷招安送來御酒，阮小七偷喝後換成村酒。', '翻覆一艘敵船：300% 並暈眩 2 秒（沒有船就打最強敵人）', 'strike', 'capsize', { power: 3, secs: 2 }],
  ['zhangshun', 'sinkSeaEel', '鑿漏海鰍船', '高俅造大海鰍船攻打梁山，張順潛水鑿漏船底。', '所有水師戰船受到 250%（沒有船就打最強 2 名敵人 150%）', 'strike', 'allShips', { power: 2.5 }],
  ['lijun', 'taihuOath', '太湖小結義', '李俊在太湖結交費保等四位好漢，結為兄弟。', '10 秒內全隊攻速 +30%', 'rally', 'teamSpeed', { secs: 10, bonus: 0.3 }],
  ['zhangheng', 'nightRaid', '夜劫水寨', '張橫想立功，獨自夜劫關勝的營寨。', '瞬間衝到敵陣後方，周圍敵人 150%', 'whirl', 'raid', { power: 1.5 }],
  // 軍師營
  ['songjiang', 'zhuVillage', '三打祝家莊', '宋江兩次攻打祝家莊失敗，第三次裡應外合才打下來。', '寨門 +1，10 秒內全隊攻擊 +25%', 'rally', 'teamAtkGate', { secs: 10, bonus: 0.25 }],
  ['wuyong', 'trickLu', '智賺玉麒麟', '吳用扮成算命先生，用藏頭詩把盧俊義騙上梁山。', '讓 2 名敵人倒戈，替梁山打 6 秒（魔王不受影響）', 'trick', 'charm', { targets: 2, secs: 6 }],
  ['gongsunsheng', 'mangdangShan', '芒碭山降魔', '公孫勝在芒碭山用法術破了樊瑞的妖法，收服混世魔王。', '全場落下 3 道雷，每道 200%', 'sky', 'thunder', { power: 2, targets: 3 }],
  ['huarong', 'qingfengFort', '大鬧清風寨', '花榮在清風寨門口一箭射中門神的骨朵頭，嚇退劉高的兵。', '對最強的 5 名敵人各射一箭 200%', 'volley', 'arrows', { power: 2, targets: 5 }],
  ['yanqing', 'arrowRescue', '冷箭救主', '盧俊義被押解途中差點被害，燕青從林中放冷箭射倒兩個公差。', '血量最低的隊友回滿血，再狙擊 2 名敵人 200%', 'heal', 'rescue', { power: 2, targets: 2 }],
  ['daizong', 'swiftJourney', '神行八百里', '戴宗將甲馬縛在腿上，施展神行法，為梁山傳送急信。', '8 秒內全隊攻速 +40%', 'rally', 'teamSpeed', { secs: 8, bonus: 0.4 }],
  ['shiqian', 'stealRooster', '祝家店偷雞', '時遷在祝家店偷了報曉公雞來吃，引發三打祝家莊。', '本波額外 +15 兩銀子', 'trick', 'silver', { bonus: 15 }],
  ['andaoquan', 'cureSongjiang', '神醫救宋江', '宋江背上長了毒瘡，張順請來安道全，才救回性命。', '全隊回復 50% 血量', 'heal', 'teamHeal', { bonus: 0.5 }],
];

export const ULTIMATES: Record<string, Ultimate> = Object.fromEntries(
  DEFS.map(([heroId, id, name, story, desc, kind, mode, p]) => [heroId, { heroId, id, name, story, desc, kind, mode, ...p }]),
);

export function ultOf(heroId: string): Ultimate {
  const u = ULTIMATES[heroId];
  if (!u) throw new Error(`缺少絕技：${heroId}`);
  return u;
}
