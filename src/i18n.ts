// İki dilli arayüz: L('türkçe', 'english') o anki dile göre birini döndürür.
export type Lang = 'en' | 'tr';
let cur: Lang = 'en';
export const setLang = (l: Lang) => { cur = l; document.documentElement.lang = l; };
export const getLang = () => cur;
export const L = (tr: string, en: string) => (cur === 'tr' ? tr : en);
export const pct = (n: number) => (cur === 'tr' ? `%${n}` : `${n}%`);
export const q = (s: string) => (cur === 'tr' ? `“${s}”` : `“${s}”`);
