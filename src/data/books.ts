import type { Book } from './types';

export const BOOKS: Book[] = [
  { id: 'haste', name: '神行法', desc: '本波全隊攻速 +20%', price: 12 },
  { id: 'repair', name: '修寨令', desc: '寨門回復 3 點城防', price: 9 },
  { id: 'focus', name: '激將法', desc: '攻擊最強的武將本波攻擊 +50%', price: 12 },
  { id: 'armor', name: '鐵甲陣', desc: '本波全軍血量 +30%', price: 15 },
  { id: 'rally', name: '聚義令', desc: '本波拉霸價格回到起價', price: 12 },
  { id: 'slow', name: '疑兵計', desc: '本波敵兵移速 −20%', price: 12 },
];

export const BOOK_BY_ID: Record<string, Book> = Object.fromEntries(BOOKS.map((b) => [b.id, b]));
