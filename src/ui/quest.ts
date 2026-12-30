import { dueTime, LORE, NO_UNIT, QUEST_REWARD, QUEST_SIZES, questPool, questStats, unitsOf, type MyQuest, type QuestInfo, type QuestReply, type QuestReport, type QuestSheet } from '../core/quest';
import type { Question } from '../core/quiz';
import type { CloudSync } from '../save/cloud';
import type { QuestStaff, Student } from '../save/protocol';
import { recordWrong } from '../save/save';
import { Rng } from '../core/rng';
import { layOptions, type Layout } from '../core/options';
import { asset, h, icon } from './dom';
import type { LobbyCtx } from './lobby';
import { coverMusic } from './music';
import './cloudDesk.css';
import './quest.css';

const clock = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayText = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short' });
const isoDay = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const reason = (e: unknown) => (e instanceof Error ? e.message : '連線暫時中斷，請重試。');
const button = (label: string, onclick: () => void, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);
const picture = (q: { image?: string }) => (q.image ? h('img', { src: asset(q.image), alt: '題目附圖' }) : null);

/** 江山圖功能列的按鈕，學生顯示未完成的密令數。 */
export function questEntry(ctx: LobbyCtx, cloud: CloudSync, refresh: () => void) {
  const badge = h('small', { hidden: true });
  const count = (list: MyQuest[]) => {
    const n = list.filter((q) => q.work.first === undefined).length;
    badge.textContent = String(n);
    badge.hidden = !n;
    entry.classList.toggle('waiting', n > 0);
  };
  const entry = h('button', { class: 'quest-open', onclick: () => (ctx.teacher ? questDesk(cloud, ctx.questions) : questBoard(ctx, cloud, refresh, count)) },
    icon('books'), '軍師密令', badge);
  if (!ctx.teacher) void cloud.request<MyQuest[]>({ op: 'quests' }).then(count).catch(() => { /* 點開時會再讀一次並顯示原因 */ });
  return entry;
}

function frame(title: string, cls: string) {
  const message = h('p', { role: 'status' }), panel = h('div', { class: 'cd-panel' });
  const dialog = h('dialog', { class: 'cd quest ' + cls, 'aria-label': title },
    h('header', null, h('h2', null, title), button('關閉', () => dialog.close())), message, panel);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, message, panel };
}

// ── 學生 ──
function questBoard(ctx: LobbyCtx, cloud: CloudSync, refresh: () => void, count: (list: MyQuest[]) => void) {
  const { dialog, message, panel } = frame('軍師密令', 'quest-board');
  coverMusic(dialog, 'menu');
  dialog.addEventListener('close', () => void cloud.request<MyQuest[]>({ op: 'quests' }).then(count).catch(() => { /* 數字下次開啟時更新 */ }));

  async function home() {
    message.textContent = '讀取密令…';
    panel.replaceChildren();
    try {
      const list = await cloud.request<MyQuest[]>({ op: 'quests' });
      count(list);
      message.textContent = list.length ? `期限內完成得招賢令 ${QUEST_REWARD.done} 枚，期限內全對再得 ${QUEST_REWARD.perfect} 枚。做完可以重做，老師會看到首次與最佳成績。`
        : '目前沒有老師指派的密令。';
      panel.replaceChildren(...list.map((q) => {
        const { work } = q, late = Date.now() > q.due, going = work.picks.length > 0 && work.picks.length < q.size;
        const state = work.first !== undefined ? `首次 ${work.first} / ${q.size}　最佳 ${work.best} / ${q.size}${work.late ? '　補交' : ''}`
          : going ? `已答 ${work.picks.length} / ${q.size} 題` : late ? '已過期限，仍可補交' : '尚未開始';
        return h('article', { class: 'quest-card' + (work.first === undefined ? ' todo' : '') },
          h('div', null, h('b', null, q.title), h('span', null, `${q.size} 題　${dayText.format(q.due)} 截止`), h('span', null, state)),
          button(going ? '接著做' : work.first === undefined ? '開始' : '重做', () => void open(q.id, work.first !== undefined && !going), 'gold'));
      }));
    } catch (e) { fail(e, () => void home()); }
  }
  function fail(e: unknown, again: () => void) {
    message.textContent = reason(e);
    panel.replaceChildren(h('div', { class: 'cd-row' }, button('重試', again), button('返回列表', () => void home())));
  }

  async function open(id: string, again: boolean) {
    message.textContent = '讀取題目…';
    panel.replaceChildren();
    try { ask(await cloud.request<QuestSheet>({ op: 'questOpen', quest: id, again })); }
    catch (e) { fail(e, () => void open(id, again)); }
  }

  /** 同一輪重開順序不變，重做時換新順序，每位學生不同。 */
  const layout = (sheet: QuestSheet, pos: number): Layout =>
    layOptions({ ...sheet.items[pos], explanation: sheet.marks[pos]?.explanation }, [sheet.info.id, ctx.recordKey, sheet.work.round, pos].join('/'));

  function ask(sheet: QuestSheet) {
    const pos = sheet.marks.length, q = sheet.items[pos];
    if (!q) return finish(sheet, 0);
    message.textContent = `${sheet.info.title}　第 ${pos + 1} / ${sheet.items.length} 題${sheet.work.round > 1 ? '（重做）' : ''}`;
    const feedback = h('div', { class: 'quest-why', 'aria-live': 'polite' });
    let busy = false;
    const { slots, letter } = layout(sheet, pos);
    const options = slots.map((s) => button(s.letter + '　' + s.text, () => void send(s.i), 'quest-option'));
    async function send(choice: number) {
      if (busy) return;
      busy = true;
      options.forEach((b) => { b.disabled = true; });
      feedback.textContent = '送出中…';
      let reply: QuestReply;
      try { reply = await cloud.request<QuestReply>({ op: 'questAnswer', quest: sheet.info.id, round: sheet.work.round, pos, choice }); }
      catch (e) {
        // 重送同一題不會重複計分。
        feedback.replaceChildren(h('p', null, reason(e)), h('div', { class: 'cd-row' }, button('重新送出', () => { busy = false; void send(choice); }), button('返回列表', () => void home())));
        return;
      }
      const { mark } = reply;
      if (!mark.ok) { recordWrong(ctx.save, [q.id]); ctx.persist(); refresh(); }
      if (reply.reward) void cloud.refresh().then(refresh).catch(() => { /* 下次同步會補上餘額 */ });
      if (!dialog.open) return;
      sheet.marks.push(mark);
      sheet.work = reply.work;
      options.forEach((b, k) => { const { i } = slots[k]; if (i === mark.answer) b.classList.add('right'); else if (i === mark.pick) b.classList.add('miss'); });
      const last = sheet.marks.length === sheet.items.length;
      const next = button(last ? '看成績' : '下一題', () => (last ? finish(sheet, reply.reward) : ask(sheet)), 'gold quest-next');
      feedback.replaceChildren(h('b', null, mark.ok ? '答對了！' : '正解是 ' + letter(mark.answer) + '，已收進錯題本。'),
        ...(mark.explanation ? [h('p', null, '解析　' + layout(sheet, pos).why)] : []), next);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    }
    panel.replaceChildren(...[h('p', { class: 'quest-text' }, q.text), picture(q), ...options, feedback].filter((x) => x !== null));
    panel.scrollTop = 0;
  }

  function finish(sheet: QuestSheet, reward: number) {
    const n = sheet.items.length, score = sheet.marks.filter((m) => m.ok).length, { work } = sheet;
    message.textContent = sheet.info.title + '　完成';
    panel.replaceChildren(h('div', { class: 'quest-score' }, h('strong', null, `${score} / ${n}`),
      h('span', null, `首次 ${work.first}　最佳 ${work.best}`),
      reward ? h('span', null, icon('tianshu'), '招賢令 +' + reward) : work.late ? h('span', null, '已過期限，成績有記錄，不發招賢令。') : null,
      work.best < n && Date.now() <= sheet.info.due && work.paid < QUEST_REWARD.done + QUEST_REWARD.perfect ? h('span', null, `期限內全對，再得招賢令 ${QUEST_REWARD.perfect} 枚。`) : null),
      ...sheet.items.map((q, i) => h('details', { class: 'study-item' },
        h('summary', null, h('b', { class: sheet.marks[i].ok ? 'ok' : 'ng' }, `${i + 1}　${sheet.marks[i].ok ? '答對' : '答錯'}`), q.text.length > 40 ? q.text.slice(0, 40) + '…' : q.text),
        h('p', null, q.text), picture(q),
        h('ol', { type: 'A' }, ...layout(sheet, i).slots.map(({ i: k, text }) => h('li', { class: k === sheet.marks[i].answer ? 'right' : '' }, text + (k === sheet.marks[i].answer ? '（正解）' : k === sheet.marks[i].pick ? '（你的答案）' : '')))),
        sheet.marks[i].explanation ? h('p', null, '解析　' + layout(sheet, i).why) : null)),
      h('div', { class: 'cd-row' }, button('返回列表', () => void home(), 'gold')));
    panel.scrollTop = 0;
  }
  void home();
}

// ── 老師 ──
function questDesk(cloud: CloudSync, questions: Question[]) {
  const { dialog, message, panel } = frame('軍師密令', 'quest-desk');
  let students: Student[] = [], classes: string[] = [];

  function fail(e: unknown, again: () => void) {
    message.textContent = reason(e);
    panel.replaceChildren(button('重試', again));
  }
  async function home(note = '') {
    message.textContent = note || '讀取中…';
    panel.replaceChildren();
    try {
      if (!students.length) {
        students = await cloud.request<Student[]>({ op: 'students' });
        classes = [...new Set(students.map((s) => s.className))].filter((c) => c !== '未分班').sort((a, b) => a.localeCompare(b, 'zh-TW', { numeric: true }));
      }
      const list = await cloud.request<QuestInfo[]>({ op: 'questList' });
      if (!dialog.open) return;
      message.textContent = note || (list.length ? '點「看成績」查看完成名單與各題答對率。' : '還沒有發布過密令。');
      panel.replaceChildren(h('div', { class: 'cd-row' }, button('＋ 發布新密令', compose, 'gold')),
        ...list.map((q) => h('article', { class: 'quest-card' + (q.closed ? ' closed' : '') },
          h('div', null, h('b', null, q.title), h('span', null, q.classes.join('、')), h('span', null, `${q.size} 題　${dayText.format(q.due)} 截止${q.closed ? '　已收回' : Date.now() > q.due ? '　已截止' : ''}`)),
          button('看成績', () => void report(q.id)))));
    } catch (e) { fail(e, () => void home()); }
  }

  function compose() {
    message.textContent = '選班級、單元與題數，抽好題目再確認發布。全班寫同一份題目。';
    const check = (value: string, label: string, on: boolean, draws = true) => {
      const input = h('input', { type: 'checkbox', value, checked: on });
      if (draws) input.onchange = redraw;
      return h('label', null, input, label);
    };
    const values = (box: HTMLElement) => [...box.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
    const units = unitsOf(questions);
    // 內建題庫沒有單元，只需要選難易度。
    const plain = units.every(([u]) => u === NO_UNIT || u === LORE);
    const title = h('input', { maxlength: 30, placeholder: '例如：第三課複習', 'aria-label': '密令名稱' });
    const due = h('input', { type: 'date', 'aria-label': '截止日期', min: isoDay(Date.now()), max: isoDay(Date.now() + 199 * 86400000), value: isoDay(Date.now() + 7 * 86400000) });
    const size = h('select', { 'aria-label': '題數' }, ...QUEST_SIZES.map((n) => h('option', { value: n, selected: n === 10 }, n + ' 題')));
    const cls = h('div', { class: 'quest-checks', 'aria-label': '班級' }, ...classes.map((c) => check(c, c, false, false)));
    const unit = h('div', { class: 'quest-checks', 'aria-label': '單元' }, ...units.map(([u, n]) => check(u, (plain && u === NO_UNIT ? '國文題庫' : u) + `（${n}）`, plain && u === NO_UNIT)));
    const level = h('div', { class: 'quest-checks', 'aria-label': '難易度' }, ...['易', '中', '難'].map((d) => check(d, d, true)));
    const info = h('p'), sheet = h('div');
    let picked: Question[] = [];
    let batch = crypto.randomUUID();
    const pool = () => questPool(questions, values(unit), values(level));
    const publish = button('發布密令', () => void send(), 'gold');
    const draw = button('抽題', () => { picked = new Rng().shuffle(pool()).slice(0, +size.value); preview(); });
    size.onchange = redraw;
    function redraw() { picked = []; preview(); }
    function preview() {
      const n = pool().length;
      draw.textContent = picked.length ? '全部重抽' : '抽題';
      draw.disabled = !n;
      publish.disabled = !picked.length;
      info.textContent = `符合條件 ${n} 題` + (n < +size.value ? `，不足 ${size.value} 題，會全部選入。` : '。');
      sheet.replaceChildren(...picked.map((q, i) => {
        const swap = button('換一題', () => {
          const rest = pool().filter((x) => !picked.includes(x));
          if (!rest.length) { message.textContent = '沒有其他符合條件的題目可換。'; return; }
          picked[i] = new Rng().pick(rest);
          preview();
        });
        return h('div', { class: 'quest-pick' }, h('details', { class: 'study-item' },
          h('summary', null, h('b', null, `${i + 1}　${q.difficulty}`), q.text.length > 50 ? q.text.slice(0, 50) + '…' : q.text),
          h('p', null, q.text), picture(q),
          h('ol', { type: 'A' }, ...q.options.map((o, k) => h('li', { class: k === q.answer ? 'right' : '' }, o + (k === q.answer ? '（正解）' : ''))))), swap);
      }));
    }
    async function send() {
      const chosen = values(cls);
      if (!title.value.trim() || !chosen.length || !(dueTime(due.value) > Date.now())) {
        message.textContent = '請填寫密令名稱、至少選一個班級，截止日期不能早於今天。';
        return;
      }
      const cmd: QuestStaff = { op: 'questMake', title: title.value.trim(), classes: chosen, ids: picked.map((q) => q.id), due: due.value, batch };
      panel.inert = true;
      message.textContent = '發布中…';
      try {
        const made = await cloud.request<QuestInfo>(cmd);
        await home(`已發布「${made.title}」給 ${made.classes.join('、')}。學生回江山圖就會看到。`);
      } catch (e) {
        message.textContent = reason(e);
        // 伺服器明確拒絕才換新編號；斷線時沿用原編號，避免重複發布。
        if ((e as { status?: number }).status) batch = crypto.randomUUID();
      } finally { panel.inert = false; }
    }
    panel.replaceChildren(h('div', { class: 'cd-row' }, title, h('label', null, '截止 ', due), size),
      h('h3', null, '班級'), cls, h('h3', null, '單元'), unit, h('h3', null, '難易度'), level, info,
      h('div', { class: 'cd-row' }, button('返回', () => void home()), draw, publish), sheet);
    preview();
  }

  async function report(id: string) {
    message.textContent = '讀取成績…';
    panel.replaceChildren();
    try { show(await cloud.request<QuestReport>({ op: 'questReport', quest: id })); }
    catch (e) { fail(e, () => void report(id)); }
  }
  function show(r: QuestReport) {
    const { info } = r, works = new Map(r.rows.map((x) => [x.key, x.work]));
    const group = students.filter((s) => info.classes.includes(s.className));
    const done = group.flatMap((s) => { const w = works.get(s.key); return w?.first !== undefined ? [w] : []; });
    const mean = (f: (w: (typeof done)[number]) => number) => (done.length ? Math.round(100 * done.reduce((n, w) => n + f(w), 0) / done.length / info.size) + '%' : '－');
    message.textContent = `${info.title}　${info.classes.join('、')}　${clock.format(info.due)} 截止${info.closed ? '（已收回）' : ''}`;
    const many = info.classes.length > 1;
    const order = [...group].sort((a, b) => a.className.localeCompare(b.className, 'zh-TW', { numeric: true }) || a.username.localeCompare(b.username, 'zh-TW', { numeric: true }));
    const toggle = button(info.closed ? '重新開放' : '收回密令', async () => {
      if (!info.closed && !confirm('收回後學生看不到這道密令，成績仍保留。確定收回？')) return;
      toggle.disabled = true;
      try { r.info = await cloud.request<QuestInfo>({ op: 'questClose', quest: info.id, closed: !info.closed }); show(r); }
      catch (e) { message.textContent = reason(e); toggle.disabled = false; }
    });
    const stats = questStats({ ...r, rows: r.rows.filter((x) => group.some((s) => s.key === x.key)) }).map((s, i) => ({ ...s, i })).sort((a, b) => b.wrong - a.wrong);
    panel.replaceChildren(h('div', { class: 'cd-row' }, button('返回列表', () => void home()), button('更新', () => void report(info.id)), toggle),
      h('div', { class: 'cd-stats' }, ...[`完成 ${done.length} / ${group.length} 人`, '首次答對率 ' + mean((w) => w.first!), '最佳答對率 ' + mean((w) => w.best)].map((x) => h('strong', null, x))),
      h('h3', null, '學生成績'),
      h('div', { class: 'study-table' }, h('table', null,
        h('tr', null, ...[...(many ? ['班級'] : []), '學生', '首次', '最佳', '完成時間'].map((x) => h('th', null, x))),
        ...order.map((s) => {
          const w = works.get(s.key);
          const cells = w?.first !== undefined ? [`${w.first} / ${info.size}`, `${w.best} / ${info.size}`, clock.format(w.done) + (w.late ? '（補交）' : '')]
            : ['－', '－', w?.picks.length ? `已答 ${w.picks.length} 題` : '未開始'];
          return h('tr', { class: w?.first === undefined ? 'missing' : '' }, ...[...(many ? [s.className] : []), s.name, ...cells].map((x) => h('td', null, x)));
        }))),
      h('h3', null, '各題首次作答（答錯多的在前）'),
      ...stats.map((s) => h('details', { class: 'study-item' },
        h('summary', null, h('b', null, `第 ${s.i + 1} 題　${s.total ? Math.round(100 * (s.total - s.wrong) / s.total) + '% 答對' : '尚無作答'}`), s.question.text.length > 50 ? s.question.text.slice(0, 50) + '…' : s.question.text),
        h('p', null, s.question.text), picture(s.question),
        h('ol', { type: 'A' }, ...s.question.options.map((o, k) => h('li', { class: k === s.question.answer ? 'right' : '' }, `${o}　${s.picks[k]} 人${k === s.question.answer ? '（正解）' : ''}`))),
        s.question.explanation ? h('p', null, '解析　' + s.question.explanation) : null)));
    panel.scrollTop = 0;
  }
  void home();
}
