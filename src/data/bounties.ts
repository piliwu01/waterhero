// 每卷開場的懸賞令：魔王（大張）與第 6 波頭目（角落小張）的名號與罪狀。
// 罪狀依《水滸傳》原著改寫；花斑豹為遊戲原創角色。

export interface Wanted {
  /** 綽號或身分 */
  title: string;
  /** 罪狀（一兩句） */
  crime: string;
}

export const WANTED: Record<string, Wanted> = {
  tiger: { title: '景陽岡大蟲', crime: '盤踞陽穀縣景陽岡，接連傷了二三十條大漢性命。官府限期捕捉，過往客商只准午時結伴過岡。' },
  leopard: { title: '岡上惡豹', crime: '跟著大蟲出沒山林，專撲落單的行人。（遊戲原創）' },
  zhubiao: { title: '祝家莊三少爺', crime: '與李家莊、扈家莊結盟，扣押時遷，揚言踏平梁山、活捉晁蓋與宋江。' },
  husanniang: { title: '一丈青', crime: '扈家莊大小姐，使日月雙刀與紅綿套索，陣前活捉矮腳虎王英。' },
  huyan: { title: '雙鞭將', crime: '奉高太尉之命征討梁山，擺下連環馬陣，殺得梁山人馬大敗。' },
  hantao: { title: '百勝將', crime: '呼延灼麾下先鋒，挺一條棗木槊衝鋒陷陣。' },
  gaoqiu: { title: '殿帥府太尉', crime: '原是東京浪子，靠一腳好蹴鞠得寵。陷害林沖，又親率大軍征討梁山。' },
  liumenglong: { title: '水軍統制', crime: '奉高俅之命率領戰船，攻打梁山泊水寨。' },
};
