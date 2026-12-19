export interface Tale {
  id:string; title:string; cast:string[]; place:string; story:string;
  question:string; options:string[]; answer:number; why:string;
}

// 依《水滸傳》改寫。卡片以穩定的 id 存檔，排序可調整。
export const tales:Tale[]=[
  {id:'snow',title:'風雪山神廟',cast:['linchong'],place:'plain',
    story:'大雪壓倒了草料場的草屋，林沖只好到山神廟借宿。他用大石抵住廟門。半夜，三個放火的人推不開門，便在簷下談起陷害他的計畫。',
    question:'作者安排「大石抵門」，對後面的情節有什麼作用？',options:['讓林沖能用大石撲滅火勢','使三人在門外說出真相','暗示草屋會被石頭壓倒'],answer:1,why:'抵門是伏筆。三人進不了廟，林沖才得以隔門聽見陰謀。'},
  {id:'tiger',title:'景陽岡打虎',cast:['wusong','tiger'],place:'jingyang',
    story:'猛虎一撲、一掀、一剪，武松接連閃過。等老虎氣勢稍減，他才掄起哨棒。誰知一棒打在枯樹上，棒斷了，他便按住虎頭，揮拳猛打。',
    question:'武松連續三次「閃」開，最能看出他哪一面？',options:['臨危仍能看準時機','醉得認不出老虎','只想逃回酒店'],answer:0,why:'先閃避以消耗猛虎的銳氣，再找機會反擊，寫出勇力之外的機敏。'},
  {id:'willow',title:'倒拔垂楊柳',cast:['luzhishen'],place:'liangshan',
    story:'菜園裡的烏鴉叫個不停，眾人想搬梯子拆巢。魯智深走到柳樹下，脫去外衣，腰一挺，竟將整棵樹連根拔起。眾人驚得一齊拜倒。',
    question:'先寫眾人要搬梯子，主要用了哪種手法？',options:['借景抒情','首尾呼應','以常人的做法反襯魯智深的神力'],answer:2,why:'常人只想拆巢，魯智深卻拔起整棵樹，兩種做法形成強烈對比。'},
  {id:'gifts',title:'智取生辰綱',cast:['wuyong','yangzhi'],place:'plain',
    story:'楊志押送生辰綱，最怕有人在酒裡動手腳。黃泥岡上，吳用等人扮成棗客，先當眾買酒喝，又借搶酒、奪瓢的機會下藥，讓軍漢們放下戒心。',
    question:'棗客先當眾喝酒，為什麼能取信軍漢？',options:['證明酒價便宜','讓人誤以為桶裡的酒都安全','讓楊志認出吳用'],answer:1,why:'親眼看到有人喝了無事，軍漢便把先前的安全誤推到後來的酒。'},
  {id:'forest',title:'大鬧野豬林',cast:['luzhishen','linchong'],place:'jingyang',
    story:'押送林沖的兩名公差把他綁在樹上，舉起水火棍。樹後忽然飛出一條禪杖，將棍子隔開。原來魯智深放心不下，一路暗中跟隨。',
    question:'讀者先見禪杖，後知救人者是誰，有何效果？',options:['先製造懸念，再揭示救援者','交代禪杖的製造過程','表示林沖早已安排救兵'],answer:0,why:'先寫動作再揭曉人物，使危急中的轉折更有張力。'},
  {id:'lantern',title:'元夜鬧東京',cast:['likui','yanqing'],place:'zhujiazhuang',
    story:'元宵夜裡，東京街上燈火如晝。宋江等人入城另有打算，李逵卻按捺不住性子，鬧得人聲鼎沸。眾人只得趁亂脫身。',
    question:'若要表現李逵的急躁，哪一句最貼近這段描寫？',options:['他等到眾人離去才開口。','他低聲商量好撤退的路線。','旁人還未說完，他已拍案跳起。'],answer:2,why:'「還未」和「已」把反應之快寫出來，用動作刻畫性格。'},
];
