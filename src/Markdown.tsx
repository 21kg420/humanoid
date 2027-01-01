import { ReactNode } from 'react';
// Küçük ve güvenli bir Markdown çizici: HTML kullanmaz, sadece React öğeleri üretir.
function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|(?<![\p{L}\p{N}])_[^_\s][^_]*_(?![\p{L}\p{N}]))|(\[[^\]]+\]\(https:\/\/[^)\s]+\))/gu;
  let last = 0, m: RegExpExecArray | null, k = key;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (m[1]) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k++}>{inline(t.slice(2, -2), k * 100)}</strong>);
    else if (m[3]) out.push(<em key={k++}>{inline(t.slice(1, -1), k * 100)}</em>);
    else { const mm = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/.exec(t)!; out.push(<a key={k++} href={mm[2]} target="_blank" rel="noreferrer">{mm[1]}</a>); }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export default function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0, k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const buf: string[] = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; blocks.push(<pre key={k++}><code>{buf.join('\n')}</code></pre>); continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) { const L = Math.min(h[1].length + 2, 6); const H = `h${L}` as any; blocks.push(<H key={k++}>{inline(h[2])}</H>); i++; continue; }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d+[.)]/.test(l); const items: ReactNode[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items.push(<li key={items.length}>{inline(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>); i++; }
      blocks.push(ordered ? <ol key={k++}>{items}</ol> : <ul key={k++}>{items}</ul>); continue;
    }
    if (/^>\s?/.test(l)) { const buf: string[] = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); blocks.push(<blockquote key={k++}>{inline(buf.join(' '))}</blockquote>); continue; }
    if (!l.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|>\s?|\s*([-*•]|\d+[.)])\s+)/.test(lines[i])) buf.push(lines[i++]);
    blocks.push(<p key={k++}>{buf.flatMap((b, j) => (j ? [<br key={'b' + j} />, ...inline(b, j * 1000)] : inline(b)))}</p>);
  }
  return <div className="md">{blocks}</div>;
}
