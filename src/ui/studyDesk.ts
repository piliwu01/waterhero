import { studyClass } from '../core/learning';
import type { Question } from '../core/quiz';
import type { CloudSync } from '../save/cloud';
import type { Student, StudyRow } from '../save/protocol';
import { asset, h } from './dom';

const TOP = 20;
const CHUNK = 100;
const day = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const text = (e: unknown) => (e instanceof Error ? e.message : '連線暫時中斷，請重試。');
const button = (label: string, onclick: () => void, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);

/** 老師的班級學習報告：最常錯的題目與每位學生的待訂正題數。 */
export function studyDesk(cloud: CloudSync, questions: Question[]) {
  const message = h('p', { role: 'status' }, '正在讀取班級名單…');
  const panel = h('div', { class: 'cd-panel' });
  const cls = h('select', { 'aria-label': '選擇班級' });
  const again = button('更新', () => void load());
  const dialog = h('dialog', { class: 'cd study', 'aria-label': '學習報告' },
    h('header', null, h('h2', null, '學習報告'), button('關閉', () => dialog.close())),
    h('div', { class: 'cd-row' }, cls, again), message, panel);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();

  let students: Student[] = [];
  let turn = 0;
  cls.onchange = () => void load();

  function card(q: Question, note: string, names?: string[]) {
    return h('details', { class: 'study-item' },
      h('summary', null, h('b', null, note), q.text.length > 60 ? q.text.slice(0, 60) + '…' : q.text),
      h('p', null, q.text),
      q.image ? h('img', { src: asset(q.image), alt: '題目附圖' }) : null,
      h('ol', { type: 'A' }, ...q.options.map((o, i) => h('li', { class: i === q.answer ? 'right' : '' }, o + (i === q.answer ? '（正解）' : '')))),
      q.explanation ? h('p', null, '解析　' + q.explanation) : null,
      names ? h('details', null, h('summary', null, '查看答錯的學生'), h('p', null, names.join('、'))) : null);
  }

  async function load() {
    const mine = ++turn;
    const group = students.filter((s) => s.className === cls.value);
    message.textContent = '讀取中…';
    panel.replaceChildren();
    try {
      const rows: StudyRow[] = [];
      for (let i = 0; i < group.length; i += CHUNK) {
        rows.push(...await cloud.request<StudyRow[]>({ op: 'study', targets: group.slice(i, i + CHUNK).map((s) => s.key) }));
      }
      if (mine !== turn || !dialog.open) return;
      show(group, rows);
    } catch (e) {
      if (mine !== turn) return;
      message.textContent = text(e);
      panel.replaceChildren(button('重新讀取', () => void load()));
    }
  }

  function show(group: Student[], rows: StudyRow[]) {
    const { missed, pupils, retired } = studyClass(rows, questions);
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const nameOf = new Map(group.map((s) => [s.key, s.name]));
    const active = rows.filter((r) => r.updated).length;
    message.textContent = '統計闖關、擂臺與奇境中答錯、還沒訂正完成的題目，不含全班討伐。同一題連續訂正 2 次就會移除。';
    const detail = h('div', { class: 'study-pupil' });
    const order = [...group].sort((a, b) => pupils.get(b.key)!.ids.length - pupils.get(a.key)!.ids.length || pupils.get(b.key)!.times - pupils.get(a.key)!.times);
    const pick = (s: Student) => {
      const own = pupils.get(s.key)!, wrong = byKey.get(s.key)!.wrong;
      detail.replaceChildren(h('h3', null, s.name + '的待訂正題目'),
        ...own.ids.map((id) => card(questions.find((q) => q.id === id)!, `錯 ${wrong[id]} 次`)));
      detail.scrollIntoView({ block: 'start' });
    };
    panel.replaceChildren(
      h('div', { class: 'cd-stats' }, ...[`全班 ${group.length} 人`, `已有紀錄 ${active} 人`, `待訂正 ${missed.length} 題`].map((x) => h('strong', null, x))),
      h('h3', null, '全班最常錯的題目'),
      ...(missed.length ? missed.slice(0, TOP).map((m) => card(m.question, `${m.students.length} 人・共 ${m.times} 次`, m.students.map((k) => nameOf.get(k)!)))
        : [h('p', null, '目前沒有待訂正的題目。')]),
      missed.length > TOP ? h('p', null, `只列出前 ${TOP} 題，另有 ${missed.length - TOP} 題。`) : '',
      retired ? h('p', null, `另有 ${retired} 題屬於已更換的題庫，不列入統計。`) : '',
      h('h3', null, '學生狀況'),
      h('div', { class: 'study-table' }, h('table', null,
        h('tr', null, ...['學生', '待訂正', '答錯次數', '訂正過', '通關', '最近更新'].map((x) => h('th', null, x))),
        ...order.map((s) => {
          const r = byKey.get(s.key)!, own = pupils.get(s.key)!;
          return h('tr', null,
            h('td', null, own.ids.length ? button(s.name, () => pick(s)) : s.name),
            ...(r.updated ? [`${own.ids.length} 題`, `${own.times} 次`, `${r.reviewed} 題`, `${r.cleared} / 8 卷`, day.format(r.updated)] : ['－', '－', '－', '－', '尚無紀錄']).map((x) => h('td', null, x)));
        }))),
      detail);
    panel.scrollTop = 0;
  }

  async function init() {
    try {
      students = await cloud.request<Student[]>({ op: 'students' });
      const classes = [...new Set(students.map((s) => s.className))].sort((a, b) => a.localeCompare(b, 'zh-TW', { numeric: true }));
      cls.replaceChildren(...classes.map((c) => h('option', { value: c }, c)));
      if (!classes.length) { message.textContent = '目前沒有學生名單。'; return; }
      await load();
    } catch (e) {
      message.textContent = text(e);
      panel.replaceChildren(button('重新讀取', () => void init()));
    }
  }
  void init();
}
