import ExcelJS from 'exceljs';
const book=new ExcelJS.Workbook();
const sheet=book.addWorksheet('題庫',{views:[{state:'frozen',ySplit:1}]});
sheet.addRow(['題號','題目','選項A','選項B','選項C','選項D','答案','解析','單元','題型','難易度','出處','狀態','圖片']);
sheet.addRow([1,'「景陽岡打虎」的主角是誰？','林沖','武松','宋江','吳用','B','武松在景陽岡徒手打虎。','','文意理解','易','水滸傳','範例','']);
[9,46,18,18,18,18,9,42,16,16,12,20,12,45].forEach((width,i)=>sheet.getColumn(i+1).width=width);
const help=book.addWorksheet('填寫說明');
help.getColumn(1).width=105;
for(const line of ['水滸英雄・梁山守寨　｜　全校共用題庫','沿用《取經 81 難》的 14 欄格式，每列一題。請保留題庫工作表第一列表頭。','必填題目、選項 A 至 D 和答案。四個選項不可重複，答案請填 A 至 D 或 1 至 4。','難易度填易、中、難，預設為中。解析會顯示在答題回饋及錯題本。','狀態為範例、待審、停用、暫停或 REVIEW 會略過。修改範例後請清空狀態。','同列可貼入一張 PNG 或 JPG、放在儲存格內，或填寫 https 圖片網址，請擇一使用。','確認套用後會替換全校題庫。單人關卡保留水滸典故，已開房的討伐沿用原題。'])help.addRow([line]);
for(const ws of [sheet,help])ws.eachRow((row,n)=>{
 row.height=n===1?34:46;
 row.eachCell(c=>{c.font={name:'Microsoft JhengHei',size:12,bold:n===1,color:{argb:n===1?'FFFFE6A6':'FF17343A'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:n===1?'FF183B40':n%2?'FFFFF4DB':'FFE3EEEE'}};c.alignment={vertical:'middle',wrapText:true,indent:1}});
});
await book.xlsx.writeFile('public/waterhero-template.xlsx');
