type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null> & { class?: string };

/** 建立元素的小工具：h('div', { class: 'x', onclick: fn }, '文字', child) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (c instanceof Node) el.append(c);
    else el.append(...iconize(String(c)));
  }
  return el;
}

export const asset = (path: string) => /^(https:\/\/|data:image\/)/i.test(path)?path:`${import.meta.env.BASE_URL}${path}`;

// ── 像素圖示：文字裡的表情符號自動換成 Codex 畫的圖示（public/assets/ui/icons/）──
const EMOJI_ICON: Record<string, string> = {
  '🏯': 'gate', '💰': 'silver', '👥': 'army', '🔄': 'reroll', '🔥': 'streak',
  '🏪': 'shop', '📜': 'books', '❓': 'rules', '📖': 'tianshu', '📝': 'wrongbook',
  '🔒': 'lock', '✔': 'check', '🔊': 'sound-on', '🔇': 'sound-off', '⚔': 'battle',
  '⚖': 'judge', '👹': 'boss', '🍀': 'clover', '⭐': 'star', '🎉': 'star', '⛓': 'chain',
  '🗺': 'map', '🔓': 'unlock', '🚨': 'alarm', '🔖': 'sigil', '🏳': 'zhaoan',
  '↻': 'arrow-reroll', '⇩': 'arrow-down', '⟳': 'arrow-rotate', '←': 'back', '▶▶': 'speed', '🔔': 'bell',
};
const EMOJI_RE = new RegExp(`(${Object.keys(EMOJI_ICON).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})\uFE0F?`, 'u');

/** 一個像素圖示（name 是 public/assets/ui/icons/ 裡的檔名）。 */
export function icon(name: string, cls = ''): HTMLImageElement {
  const src = name === 'bell' ? asset('assets/ui/bell.png') : asset(`assets/ui/icons/${name}.png`);
  const img = document.createElement('img');
  img.className = `ic ic-${name}${cls ? ' ' + cls : ''}`;
  img.src = src;
  img.alt = '';
  img.draggable = false;
  return img;
}

/** 把字串裡的表情符號換成圖示，回傳文字與圖片節點。 */
export function iconize(text: string): Node[] {
  if (!EMOJI_RE.test(text)) return [document.createTextNode(text)];
  const out: Node[] = [];
  let rest = text;
  for (let m = EMOJI_RE.exec(rest); m; m = EMOJI_RE.exec(rest)) {
    if (m.index) out.push(document.createTextNode(rest.slice(0, m.index)));
    out.push(icon(EMOJI_ICON[m[1]]));
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) out.push(document.createTextNode(rest));
  return out;
}

/** 短暫提示訊息 */
export function toast(msg: string, ms = 2200) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  // 同時有多則時往下排，不互相蓋住。
  let list = document.querySelector('.toasts');
  if (!list) document.body.append((list = h('div', { class: 'toasts' })));
  list.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, ms);
}

/** 對話框；回傳關閉函式 */
export function modal(content: Node, opts: { closable?: boolean } = {}): () => void {
  const back = h('div', { class: 'modal-back' });
  const box = h('div', { class: 'modal', role: 'dialog' }, content);
  back.append(box);
  const close = () => back.remove();
  if (opts.closable) back.addEventListener('click', (e) => e.target === back && close());
  document.body.append(back);
  return close;
}
