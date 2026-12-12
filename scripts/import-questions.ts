// 題庫匯入：npm run import
// 讀取「題庫/」資料夾內所有 .xlsx，輸出 public/questions.json，嵌入圖片輸出到 public/qimg/。
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { BOSSES } from '../src/data/enemies';
import { questionVolume } from '../src/core/quiz';
import { VOLUMES } from '../src/data/volumes';
import { isBankHeader, parseRows, type RawRow } from './lib/parse-bank';

const BANK_DIR = '題庫';
const OUT = 'public/questions.json';
const IMG_DIR = 'public/qimg';

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

const resolve = (base: string, target: string) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
};
const relsPath = (part: string) => {
  const i = part.lastIndexOf('/');
  return `${part.slice(0, i)}/_rels/${part.slice(i + 1)}.rels`;
};
async function readRels(zip: JSZip, part: string): Promise<Record<string, string>> {
  const f = zip.file(relsPath(part));
  if (!f) return {};
  const xml = await f.async('string');
  const out: Record<string, string> = {};
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1];
    const target = /Target="([^"]+)"/.exec(m[0])?.[1];
    if (id && target) out[id] = resolve(part, target);
  }
  return out;
}

/**
 * 自己從 xlsx 抽出嵌入圖片（exceljs 讀不了部分程式產生的圖片格式），
 * 回傳「工作表名稱 → (Excel 列號 → 圖片檔路徑)」，並把圖片相關部分移除後交給 exceljs 讀儲存格。
 */
async function extractImages(buf: Buffer): Promise<{ cleaned: Buffer; images: Map<string, Map<number, { data: Buffer; ext: string }>> }> {
  const zip = await JSZip.loadAsync(buf);
  const images = new Map<string, Map<number, { data: Buffer; ext: string }>>();
  const wbXml = await zip.file('xl/workbook.xml')!.async('string');
  const wbRels = await readRels(zip, 'xl/workbook.xml');
  for (const m of wbXml.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(m[0])?.[1];
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1];
    if (!name || !rid || !wbRels[rid]) continue;
    const sheetPart = wbRels[rid];
    const sheetRels = await readRels(zip, sheetPart);
    const rowMap = new Map<number, { data: Buffer; ext: string }>();
    for (const target of Object.values(sheetRels)) {
      if (!/drawings\/[^/]+\.xml$/.test(target) || !zip.file(target)) continue;
      const dxml = await zip.file(target)!.async('string');
      const drels = await readRels(zip, target);
      for (const a of dxml.matchAll(/<(?:\w+:)?(?:oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/(?:\w+:)?(?:oneCellAnchor|twoCellAnchor)>/g)) {
        const row = /<(?:\w+:)?from>[\s\S]*?<(?:\w+:)?row>(\d+)</.exec(a[0])?.[1];
        const embed = /r:embed="([^"]+)"/.exec(a[0])?.[1];
        if (row === undefined || !embed || !drels[embed]) continue;
        const excelRow = Number(row) + 1;
        const media = zip.file(drels[embed]);
        if (!media || rowMap.has(excelRow)) continue;
        rowMap.set(excelRow, { data: await media.async('nodebuffer'), ext: drels[embed].split('.').pop()!.toLowerCase() });
      }
      zip.remove(target);
    }
    images.set(name, rowMap);
    // 移除工作表對圖片的參照
    const sxml = await zip.file(sheetPart)!.async('string');
    zip.file(sheetPart, sxml.replace(/<(?:\w+:)?drawing\b[^>]*\/>/g, ''));
    const relFile = zip.file(relsPath(sheetPart));
    if (relFile) {
      const rx = await relFile.async('string');
      zip.file(relsPath(sheetPart), rx.replace(/<Relationship\b[^>]*drawings\/[^>]*\/>/g, ''));
    }
  }
  return { cleaned: await zip.generateAsync({ type: 'nodebuffer' }), images };
}

export async function readWorkbook(path: string): Promise<RawRow[]> {
  const { cleaned, images } = await extractImages(readFileSync(path));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(cleaned as unknown as ExcelJS.Buffer);
  const rows: RawRow[] = [];
  for (const ws of wb.worksheets) {
    if (ws.name === '填寫說明') continue;
    const headerRow = ws.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (c, col) => (headers[col] = cellText(c.value).trim()));
    if (!isBankHeader(headers)) continue;
    // 嵌入圖片：左上角落在哪一列，就是那一題的圖
    const imagesByRow = new Map<number, string>();
    for (const [row, img] of images.get(ws.name) ?? []) {
      const ext = img.ext === 'jpeg' ? 'jpg' : img.ext;
      const name = createHash('sha1').update(img.data).digest('hex').slice(0, 12) + '.' + ext;
      mkdirSync(IMG_DIR, { recursive: true });
      writeFileSync(join(IMG_DIR, name), img.data);
      imagesByRow.set(row, `qimg/${name}`);
    }
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const values: Record<string, string> = {};
      headers.forEach((h, col) => h && (values[h] = cellText(row.getCell(col).value)));
      rows.push({ sheet: `${basename(path)}／${ws.name}`, rowNumber, values, image: imagesByRow.get(rowNumber) });
    });
  }
  return rows;
}

async function main() {
  const files = readdirSync(BANK_DIR).filter((f) => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
  if (!files.length) {
    console.error(`「${BANK_DIR}/」資料夾裡沒有 .xlsx 題庫檔`);
    process.exit(1);
  }
  rmSync(IMG_DIR, { recursive: true, force: true });
  const rows: RawRow[] = [];
  for (const f of files) rows.push(...(await readWorkbook(join(BANK_DIR, f))));
  const { questions, skipped, warnings } = parseRows(rows);
  mkdirSync('public', { recursive: true });
  writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), count: questions.length, questions }));

  const byDiff = { 易: 0, 中: 0, 難: 0 };
  for (const q of questions) byDiff[q.difficulty]++;
  const byVol = new Map<number, number>();
  for (const q of questions) byVol.set(questionVolume(q), (byVol.get(questionVolume(q)) ?? 0) + 1);
  const lore = questions.filter((q) => q.type?.trim() === '典故');

  console.log(`讀取 ${files.length} 個檔案：${files.join('、')}`);
  console.log(`匯入 ${questions.length} 題（易 ${byDiff.易}、中 ${byDiff.中}、難 ${byDiff.難}），圖片題 ${questions.filter((q) => q.image).length} 題`);
  console.log(`不限卷 ${byVol.get(0) ?? 0} 題；` + VOLUMES.map((v) => `${v.name} ${byVol.get(v.id) ?? 0} 題`).join('、'));
  const bossNames = Object.values(BOSSES).map((b) => b.name);
  console.log(`典故題 ${lore.length} 題` + (lore.length ? '：' + bossNames.map((n) => `${n} ${lore.filter((q) => q.unit === n).length}`).join('、') : ''));
  for (const q of lore) if (!bossNames.includes(q.unit ?? '')) console.log(`  ⚠ 典故題的單元「${q.unit}」不是魔王名，會當一般題出`);
  if (skipped.length) {
    console.log(`略過 ${skipped.length} 題：`);
    for (const s of skipped) console.log(`  ${s.sheet} 第 ${s.rowNumber} 列：${s.reason}`);
  }
  if (warnings.length) {
    console.log(`提醒 ${warnings.length} 項：`);
    for (const w of warnings) console.log(`  ${w.sheet} 第 ${w.rowNumber} 列：${w.reason}`);
  }
  console.log(`已輸出 ${OUT}`);
}

if (process.argv[1] && basename(process.argv[1]).startsWith('import-questions')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
