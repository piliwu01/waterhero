// 規格中的所有數字集中在這裡，調整平衡只改這個檔案與各資料檔。
export const C = {
  questionsPerWave: 5,
  battleReadiness: [0.3, 0.6, 0.8, 1, 1.2, 1.5], // 依本波答對題數索引
  answerSeconds: 60,
  // 答題賺銀兩：答對依難度給錢，答錯給該題的 30%；每波另有保底收入
  economy: {
    correct: { 易: 8, 中: 10, 難: 15 } as Record<string, number>,
    wrongRatio: 0.3,
    basePerWave: 4,
    startSilver: 0,
    spinCost: 8, // 每波第 1 轉的價格
    spinCostStep: 3, // 之後每轉加價，下一波重置
  },
  streakForToken: 3, // 每連對 3 題（3、6、9…）給 1 張重轉令
  // 連對士氣：連續答對越多題，答對的銀兩越多；答錯或超時歸零（不扣錢）
  morale: [
    { streak: 3, mult: 1.2, name: '士氣高昂' },
    { streak: 5, mult: 1.5, name: '勢如破竹' },
  ],

  gateHp: 20,
  // 一般敵兵數值隨波次提高：第 w 波（0 起算）倍率 = base + perWave × w；魔王不受影響
  waveRamp: { base: 0.25, perWave: 0.34 },
  wavesPerVolume: 6,
  midBossWave: 2, // 第 3 波

  slot: {
    // troop＝兵符（四陣營平均分配）；wild＝帥旗，可當任何陣營湊連線
    weights: { troop: 58, hero: 18, wild: 4, silver: 15, book: 5 }, // 2026-12-10：取消落空格、加英雄格
    rarity: { common: 60, elite: 30, legend: 10 },
    silverPerCell: 1,
    lineSilver: 1,
    overflowSilver: 3, // 場上滿員、小兵出不了場時，每名改發的銀兩
    pityAfter: 2,
    nudgesPerWave: 1, // 每波免費微移次數（把一直行往下推一格） // 連續 3 轉沒召喚到武將，下一轉保證出一條連線
  },

  // 陣營羈絆：場上存活的同陣營「不同」武將數達 2／3／4 位，啟動對應階段
  synergy: {
    thresholds: [2, 3, 4],
    values: { bu: [0.1, 0.2, 0.3], ma: [0.15, 0.3, 0.5], shui: [0.15, 0.3, 0.5], jun: [0.05, 0.1, 0.15] },
  },

  // 審判波：第 4 波。軍團波以人數施壓，單兵較弱。
  /** 我方全軍覆沒扣幾點城防（2026-12-12 起敵兵不衝寨門，城防＝命數） */
  wipePenalty: 7,
  judgment: {
    wave: 3,
    countMult: 1, // 2026-12-12 起審判波直接在卷資料裡排成「軍團波」10～16 人，不再自動加倍
    gapMult: 1,
    atkMult: 1, // 審判波＝軍團波：人多，不再另加攻擊
    scaleMult: 0.5, // 軍團波的兵單兵較弱（血量、攻擊都按這個倍率），靠人數壓境
    reward: { silver: 25, reroll: 2 },
  },

  army: {
    starCopies: [1, 2, 4], // ★、★★、★★★ 所需張數（重複召喚同一武將就吸收 1 張）
    starMult: 1.6,
    fieldCap: 5, // 未指定獨立名額時，獨立戰鬥模擬沿用的合計上限
    generalCap: 3,
    soldierCap: 3,
    power: 2, // 場上人少，武將的攻擊與血量倍率（小兵不加）
  },

  // 天書：拉霸累計轉到這些次數時三選一，整卷有效（一卷約可轉 40 次）
  // 對三本都不滿意，可以答一題加考題，答對就重抽（每次三選一限 1 次）
  // tianWeight：第 i 次三選一時，天罡級天書的抽中權重（地煞級為 1）；第一次不會出現天罡級
  tianshu: { every: 4, offers: 3, xushiDiscount: 3, tianWeight: [0, 0.7, 1.2, 1.8, 2.5] },


  // 兵符召喚的小兵（整卷留隊）
  soldiers: {
    bu: { name: '步兵', atk: 6, hp: 60, interval: 1.0, range: 4 },
    ma: { name: '騎兵', atk: 5, hp: 85, interval: 1.0, range: 4 },
    shui: { name: '水兵', atk: 4, hp: 45, interval: 1.2, range: 20 },
    jun: { name: '弓弩手', atk: 4, hp: 40, interval: 1.2, range: 30 },
  },
  speed: { bu: 9, ma: 13, shui: 8, jun: 7 }, // 我方移動速度（戰場單位／秒）

  shop: { offers: 3 },

  // 每波結算獎勵：守城獎金（看寨門這波掉多少）＋戰功（看擊倒多少敵兵，魔王不算）
  waveReward: { flawless: 2, minor: 1, minorMax: 1, killsPerSilver: 8, elite: 1 },

  // 練兵（商店）：花銀兩讓某陣營小兵整卷變強，每級攻擊與血量 +25%
  barracks: { prices: [10, 16, 24], perLv: 0.25 },

  // 緊急敲鐘：戰鬥中也能拉霸，出的兵直接上場。比布陣時貴，每波限次
  emergency: { surcharge: 4, perWave: 2 },

  // 印記：重複召喚（吸收）或合併武將時，有機率得到一個被動印記，可疊加
  sigil: { chance: 0.25, maxPerHero: 4 },

  // 招安令（商店）：花銀兩指定招募一位已解鎖的好漢，每波限 1 次，價格依稀有度
  recruit: { price: { common: 18, elite: 24, legend: 32 } as Record<string, number> },

  // 錢袋篇：每波結束，身上剩下的銀兩每 10 兩生 2 兩利息（最多 8 兩）
  purse: { per: 10, gain: 2, max: 8 },

  battle: {
    dt: 1 / 30,
    gateX: 0,
    deployX: 2, // 我方從寨門前出發
    placeMaxX: 39, // 布陣可擺放的最右邊（畫面寬 42% 處）
    spawnX: 100,
    ambushX: 55,
    graceSeconds: 1.5, // 開戰後敵兵稍晚出現
    maxSeconds: 120,
    weaknessBonus: 0.3,
    rowTol: 8, // 上下差距在這範圍內才算同一橫列，才能互相攻擊（y 是 0～100）
    frontGap: 4, // 隱形前線：敵我最前面的人至少隔幾格（近戰剛好打得到，誰都不會越過對方）
    meleeGap: 5, // 近戰雙方隔開幾格開打（2026-12-18 由 8 縮短，讓兩軍貼身接戰、略有重疊）
    chaseBack: 20, // 好漢最多往崗位後方（寨門方向）追幾格去打溜過去的敵人
    // 自由 2D 混戰（2026-12-18）：y 在畫面上較扁，算距離時乘這個比例換成 x 格
    yScale: 0.3,
    band: 20, // 隱形前線與橫掃類招式看上下多少範圍內的敵人
    bossBand: 30, // 頭目身形大，上下差距扣掉這段才算距離
    bodyGap: 4.5, // 同陣營彼此至少隔開多遠，避免疊成一團
    meleeSlack: 2, // 近戰圍攻時，被擠到側邊的人多這幾格也打得到
    pack: 3, // 敵兵幾隻一群湧入
    packWindow: 2.5, // 原定出場時間在這段秒數內的編成同一群
    mixHp: 1.1, // 混戰集火較快，敵兵血量再乘這個倍率拉回原本難度
  },

  unitTypeMult: { common: 1, elite: 1.3, legend: 1.6 },
} as const;
