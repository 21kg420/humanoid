import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Markdown from './Markdown';
import { COLORS, Conv, paint, Win } from './model';
import { api, Att } from './api';
import { L, pct, getLang } from './i18n';
import { useVoice, MicButton, VoiceBar } from './Voice';
import { hideBranchBlock, MsgCost, PRICES, money } from './model';

type Props = {
  conv: Conv; win: Win; demo: boolean; ctxTokens: number; priceModel?: string;
  onPatch: (p: Partial<Win>) => void; onFocus: () => void; onClose: () => void;
  onSend: (t: string, atts: Att[]) => void; onStop: () => void; onRetry: () => void; onEdit: (msgId: string, text: string) => void;
  onRename: (t: string) => void; onColor: (c: string) => void; onDelete: () => void;
  chain: Conv[]; childCount: number; branchFrom: { title: string; text: string } | null;
  onToggleExclude: (id: string) => void; onBranch: (msgId: string | null, text: string) => void; onOpenConv: (id: string) => void;
  onStartMerge: () => void; onSplit: () => void; onBrief: () => void; onConfirmDelete: (msgId: string, yes: boolean) => void; mergedFrom: string[];
  pinned: boolean; zoom: number; onTogglePin: () => void; onExport: () => void;
  onAcceptSuggest: (msgId: string, title: string) => void; onDismissSuggest: (msgId: string) => void;
};
export default function ChatWindow({ conv, win, demo, ctxTokens, priceModel, onPatch, onFocus, onClose, onSend, onStop, onRetry, onEdit, onRename, onColor, onDelete, chain, childCount, branchFrom, onToggleExclude, onBranch, onOpenConv, onStartMerge, onSplit, onBrief, onConfirmDelete, mergedFrom, pinned, zoom, onTogglePin, onExport, onAcceptSuggest, onDismissSuggest }: Props) {
  const [ctxOpen, setCtxOpen] = useState(false);
  const excluded = new Set(conv.excluded || []);
  const nIncl = chain.filter((a) => !excluded.has(a.id)).length;
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const voice = useVoice((t) => setDraft((d) => (d.trim() ? d.replace(/\s*$/, ' ') : '') + t));
  const [pending, setPending] = useState<Att[]>([]);
  const [fileErr, setFileErr] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const addResults = (rs: (Att | { error: string })[]) => {
    const ok = rs.filter((x): x is Att => !('error' in x));
    const bad = rs.filter((x): x is { error: string } => 'error' in x);
    if (ok.length) setPending((p) => [...p, ...ok]);
    setFileErr(bad.map((b) => b.error).join(' '));
  };
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    const files = [...e.dataTransfer.files];
    const paths = files.map((f) => api.pathForFile(f)).filter(Boolean);
    if (paths.length) addResults(await api.importPaths(paths));
    else addResults(await Promise.all(files.map(async (f) => api.importData(f.name, new Uint8Array(await f.arrayBuffer())))));
  };
  const onPaste = async (e: React.ClipboardEvent) => {
    const imgs = [...e.clipboardData.items].filter((it) => it.kind === 'file');
    if (!imgs.length) return;
    e.preventDefault();
    const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    addResults(await Promise.all(imgs.map(async (it, i) => { const f = it.getAsFile()!; const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg'); return api.importData(f.name && f.name !== 'image.png' ? f.name : `yapistirilan-${stamp}${i ? '-' + i : ''}.${ext}`, new Uint8Array(await f.arrayBuffer())); })));
  };
  const [menu, setMenu] = useState(false);
  const [title, setTitle] = useState(conv.title);
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const busy = conv.messages.some((m) => m.streaming);
  const lastText = conv.messages.length ? conv.messages[conv.messages.length - 1].text.length : 0;
  useEffect(() => setTitle(conv.title), [conv.title]);
  useLayoutEffect(() => { const el = list.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [conv.messages.length, lastText]);

  // mode: 'move' ya da kenar/köşe: n, s, e, w, ne, nw, se, sw
  const drag = (e: React.PointerEvent, mode: string) => {
    if (e.button !== 0) return;
    const tgt = e.target as HTMLElement;
    if (mode === 'move' && tgt.closest('button,select,.menu')) return;
    // Başlık yazısının üstünden de tutulabilsin: tıklayınca yazı düzenlenir, sürükleyince pencere taşınır
    const onTitle = mode === 'move' && !!tgt.closest('input');
    if (!onTitle) e.preventDefault();
    onFocus();
    let begun = !onTitle;
    const sx = e.clientX, sy = e.clientY, start = { ...win };
    const parent = (e.currentTarget as HTMLElement).closest('.stage')!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!begun) { if (Math.hypot(dx, dy) < 5) return; begun = true; (tgt as HTMLInputElement).blur(); window.getSelection()?.removeAllRanges(); }
      const MINW = 340, MINH = 300;
      // Kenardan boyutlandırma: sol/üst kenarda konum da kayar, karşı kenar yerinde kalır
      const resize = (x: number, y: number, w: number, h: number, ddx: number, ddy: number) => {
        let nx = x, ny = y, nw = w, nh = h;
        if (mode.includes('e')) nw = Math.max(MINW, w + ddx);
        if (mode.includes('s')) nh = Math.max(MINH, h + ddy);
        if (mode.includes('w')) { nw = Math.max(MINW, w - ddx); nx = x + (w - nw); }
        if (mode.includes('n')) { nh = Math.max(MINH, h - ddy); ny = y + (h - nh); }
        return { nx, ny, nw, nh };
      };
      if (pinned) {
        // kanvastaki pencere: hareket yakınlaştırmaya göre ölçeklenir
        if (mode === 'move') onPatch({ fx: (start.fx || 0) + dx / zoom, fy: (start.fy || 0) + dy / zoom });
        else { const r = resize(start.fx || 0, start.fy || 0, start.fw || start.w, start.fh || start.h, dx / zoom, dy / zoom); onPatch({ fx: r.nx, fy: r.ny, fw: r.nw, fh: r.nh }); }
        return;
      }
      if (mode === 'move') onPatch({ x: Math.min(Math.max(start.x + dx, -start.w + 120), parent.width - 120), y: Math.min(Math.max(start.y + dy, 0), parent.height - 48) });
      else {
        const r = resize(start.x, start.y, start.w, start.h, dx, dy);
        if (r.ny < 0) { r.nh += r.ny; r.ny = 0; }
        onPatch({ x: r.nx, y: r.ny, w: r.nw, h: Math.max(MINH, r.nh) });
      }
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const submit = () => { const t = draft.trim(); if ((!t && !pending.length) || busy) return; onSend(t, pending); setDraft(''); setPending([]); setFileErr(''); stick.current = true; };
  const last = conv.messages[conv.messages.length - 1];

  return (
    <section className={'chatwin' + (dragOver ? ' dragover' : '') + (pinned ? ' pinned nowheel nopan nodrag' : '')} aria-label={conv.title}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }} onDrop={onDrop} style={pinned ? { left: win.fx, top: win.fy, width: win.fw, height: win.fh, zIndex: 10 + win.z, borderColor: paint(conv.color) } : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: 10 + win.z, borderColor: paint(conv.color) }} onPointerDown={onFocus}>
      <header onPointerDown={(e) => drag(e, 'move')}>
        <span className="dot" style={{ background: paint(conv.color) }} />
        <input className="title" aria-label={L("Konuşma başlığı", "Conversation title")} value={title} onChange={(e) => setTitle(e.target.value)}
          onBlur={() => { const t = title.trim(); if (t && t !== conv.title) onRename(t); else setTitle(conv.title); }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        <button className="pinbtn" title={pinned ? L('Şu an kanvasa sabit: kanvasla birlikte hareket eder ve küçülür. Tıkla: ekrana sabitle.', 'Pinned to the canvas: moves and shrinks with it. Click to pin to the screen.') : L('Şu an ekrana sabit. Tıkla: kanvasa sabitle, baloncuğunun yanında kalsın.', 'Pinned to the screen. Click to pin to the canvas next to its bubble.')} aria-pressed={pinned} onClick={onTogglePin}>{pinned ? L('Kanvasa sabit', 'Pinned to canvas') : L('Ekrana sabit', 'Pinned to screen')}</button>
        <div className="menuwrap">
          <button className="icon" aria-label={L("Diğer", "More")} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>
          {menu && (
            <div className="menu" onMouseLeave={() => setMenu(false)}>
              <div className="muted small">{L('Renk', 'Color')}</div>
              <div className="swatches">{COLORS.map((c) => <button key={c} aria-label={L('Renk ', 'Color ') + c} className={'sw' + (c === conv.color ? ' on' : '')} style={{ background: c }} onClick={() => { onColor(c); setMenu(false); }} />)}
                <label className="sw sw-custom" title={L('Başka bir renk seç', 'Pick another color')} style={{ background: COLORS.includes(conv.color) ? undefined : conv.color }}><input type="color" aria-label={L('Başka bir renk seç', 'Pick another color')} value={conv.color.length === 7 ? conv.color : '#6A4C93'} onChange={(e) => onColor(e.target.value.toUpperCase())} /></label></div>
              <button className="menuitem" onClick={() => { setMenu(false); onBranch(null, ''); }}>{L('Alt konu aç', 'New subtopic')}</button>
              <button className="menuitem" onClick={() => { setMenu(false); onStartMerge(); }}>{L('Başka konuşmayla birleştir', 'Merge with another conversation')}</button>
              <button className="menuitem" disabled={!conv.messages.length} onClick={() => { setMenu(false); onBrief(); }}>{L('Kısa ad ve özet oluştur', 'Short name and summary')}</button>
              <button className="menuitem" disabled={conv.messages.length < 4 || busy} onClick={() => { setMenu(false); onSplit(); }}>{L('Konulara göre dallara ayır', 'Split into branches by topic')}</button>
              <button className="menuitem" onClick={() => { setMenu(false); onExport(); }}>{L('Dışa aktar (Markdown)', 'Export (Markdown)')}</button>
              <button className="menuitem danger-text" onClick={() => { setMenu(false); onDelete(); }}>{childCount ? L(`Konuşmayı ve ${childCount} alt dalını sil`, `Delete conversation and its ${childCount} branches`) : L('Konuşmayı sil', 'Delete conversation')}</button>
            </div>
          )}
        </div>
        <button className="icon" aria-label={L("Küçült", "Minimize")} onClick={() => onPatch({ minimized: true })}>−</button>
        <button className="icon" aria-label={L("Kapat", "Close")} onClick={onClose}>×</button>
      </header>
      {chain.length > 0 && (
        <div className="ctx">
          <button className="ctx-toggle" aria-expanded={ctxOpen} onClick={() => setCtxOpen(!ctxOpen)}>
            <span>{L('Bu konuşma neleri biliyor?', 'What does this conversation know?')}</span><span className="muted">{nIncl === chain.length ? L(`${chain.length} konuşmanın tamamı`, `all of ${chain.length} conversations`) : L(`${nIncl} / ${chain.length} konuşma`, `${nIncl} of ${chain.length} conversations`)}</span><span aria-hidden="true">{ctxOpen ? '▴' : '▾'}</span>
          </button>
          {ctxOpen && (
            <div className="ctx-list">
              {chain.map((a) => (
                <label key={a.id} className="ctx-row">
                  <input type="checkbox" checked={!excluded.has(a.id)} onChange={() => onToggleExclude(a.id)} />
                  <span className="dot" style={{ background: paint(a.color) }} />
                  <button className="link ctx-name" onClick={(e) => { e.preventDefault(); onOpenConv(a.id); }}>{a.title}</button>
                  <span className="muted small">{excluded.has(a.id) ? L('kapalı', 'off') : L(`tam geçmiş, ${a.messages.length} mesaj`, `full history, ${a.messages.length} messages`)}</span>
                </label>
              ))}
              <div className="muted small">{L('Üst konuşmalara sonradan eklenen mesajları da görür.', 'It also sees messages added to parent conversations later.')}</div>
            </div>
          )}
        </div>
      )}
      <div className="msgs" ref={list} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
        {conv.brief && <details className="brief" open={conv.messages.length >= 6}><summary>{L('Özet', 'Summary')}</summary><div>{conv.brief}</div></details>}
        {mergedFrom.length > 0 && <div className="origin">⋈ {L('Birleştirildi:', 'Merged:')} <b>{mergedFrom.join(' + ')}</b></div>}
        {branchFrom && (
          <div className="origin">↳ {L('', 'Branched from ')}<b>{branchFrom.title}</b>{L(' konuşmasından dallandı', '')}{branchFrom.text && <>: <span className="muted">«{branchFrom.text.replace(/[*#`>_]/g, '').slice(0, 140)}{branchFrom.text.length > 140 ? '…' : ''}»</span></>}</div>
        )}
        {!conv.messages.length && <div className="empty-chat">{L('Bu konuşma boş. Aşağıya ilk mesajını yaz.', 'This conversation is empty. Write your first message below.')}{demo && <><br /><span className="muted">{L('Deneme modundasın: cevaplar sahte ve ücretsiz.', 'You are in demo mode: replies are fake and free.')}</span></>}</div>}
        {conv.messages.map((m) => (
          <div key={m.id} className={'msg ' + m.role}>
            {m.created && m.created.length > 0 && (
              <div className="related created">{L('Dallar açıldı:', 'Branches created:')} {m.created.map((r, i) => <span key={r.convId}>{i > 0 && ', '}<button className="link" onClick={() => onOpenConv(r.convId)}>{r.title}</button></span>)}</div>
            )}
            {m.changed && m.changed.length > 0 && <div className="related created">{L('Yapıldı:', 'Done:')} {m.changed.join(' · ')}</div>}
            {m.related && m.related.length > 0 && (
              <div className="related">{L('Başka dallardan eklendi:', 'Added from other branches:')} {m.related.map((r, i) => <span key={r.convId}>{i > 0 && ', '}<button className="link" onClick={() => onOpenConv(r.convId)}>{r.title}</button> ({r.n})</span>)}</div>
            )}
            {m.attachments && m.attachments.length > 0 && <AttList atts={m.attachments} />}
            {editing?.id === m.id ? (
              <div className="edit-box">
                <textarea autoFocus value={editing.text} rows={Math.min(14, Math.max(3, editing.text.split('\n').length + 1))} onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && editing.text.trim()) { onEdit(m.id, editing.text.trim()); setEditing(null); } }} />
                <div className="row">
                  <button className="primary" disabled={!editing.text.trim() || (m.role === 'user' && busy)} onClick={() => { onEdit(m.id, editing.text.trim()); setEditing(null); }}>{m.role === 'user' ? L('Kaydet ve yeniden gönder', 'Save and resend') : L('Kaydet', 'Save')}</button>
                  <button onClick={() => setEditing(null)}>{L('Vazgeç', 'Cancel')}</button>
                  {m.role === 'user' && conv.messages.indexOf(m) < conv.messages.length - 1 && <span className="muted small">{L('Bu mesajdan sonraki mesajlar silinip cevap yeniden yazılır.', 'Messages after this one are removed and the reply is written again.')}</span>}
                </div>
              </div>
            ) : m.role === 'user' ? (m.text ? <div className="bubble-text">{m.text}</div> : null) : <Markdown text={(m.streaming ? hideBranchBlock(m.text) : m.text) || (m.streaming ? '…' : '')} />}
            {m.streaming && <button className="stop-inline" onClick={onStop}><svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /></svg>{L('Cevabı durdur', 'Stop the reply')}</button>}
            {m.pendingDelete && m.pendingDelete.length > 0 && (
              <div className="suggest danger-box" role="alert">
                <span>{L('Silinsin mi?', 'Delete?')} <b>{m.pendingDelete.map((p) => p.title + (p.withBranches && p.n ? L(` (+${p.n} alt dal)`, ` (+${p.n} branches)`) : '')).join(', ')}</b>{m.pendingDelete.some((p) => !p.withBranches) && <span className="muted small"> {L('Alt dalları varsa bir üst konuşmaya taşınır.', 'Any branches move up to the parent.')}</span>}</span>
                <button className="danger" onClick={() => onConfirmDelete(m.id, true)}>{L('Sil', 'Delete')}</button>
                <button onClick={() => onConfirmDelete(m.id, false)}>{L('Vazgeç', 'Keep')}</button>
              </div>
            )}
            {m.role === 'assistant' && m.cost && !m.streaming && <CostLine c={m.cost} />}
            {m.error && <div className="err" role="alert">{m.error} {m === last && <button className="link" onClick={onRetry}>{L('Tekrar dene', 'Retry')}</button>}</div>}
            {m.suggest && !m.suggest.dismissed && !m.streaming && (() => { const u = [...conv.messages.slice(0, conv.messages.indexOf(m))].reverse().find((x) => x.role === 'user'); return (
              <div className="suggest" role="note">
                <span>{L('Yeni bir konu açılmış olabilir:', 'This may be a new topic:')} <b>«{m.suggest.title}»</b></span>
                <button className="primary" onClick={() => onAcceptSuggest(u ? u.id : m.id, m.suggest!.title)}>{L('Dal aç', 'Branch')}</button>
                <button className="icon small-x" aria-label={L("Öneriyi kapat", "Dismiss suggestion")} onClick={() => onDismissSuggest(m.id)}>×</button>
              </div>); })()}
            {!m.streaming && m.text && (
              <div className="msg-actions">
                <button className="copy" onClick={() => onBranch(m.id, m.text)}>{L('Buradan dal aç', 'Branch from here')}</button>
                <button className="copy" onClick={() => navigator.clipboard.writeText(m.text)}>{L('Kopyala', 'Copy')}</button>
                {editing?.id !== m.id && <button className="copy" disabled={m.role === 'user' && busy} onClick={() => setEditing({ id: m.id, text: m.text })}>{L('Düzenle', 'Edit')}</button>}
              </div>
            )}
          </div>
        ))}
      </div>
      {(pending.length > 0 || fileErr) && (
        <div className="pending">
          {pending.map((a) => <span key={a.id} className="att-chip">{a.thumb ? <img src={a.thumb} alt="" /> : <FileIcon kind={a.kind} />}<span className="att-name">{a.name}</span>
            <button className="icon small-x" aria-label={L(a.name + ' dosyasını kaldır', 'Remove ' + a.name)} onClick={() => setPending((p) => p.filter((x) => x.id !== a.id))}>×</button></span>)}
          {fileErr && <div className="err">{fileErr}</div>}
        </div>
      )}
      <VoiceBar v={voice} />
      <footer>
        <MicButton v={voice} />
        <button className="icon attach" aria-label={L("Dosya ekle", "Attach file")} title={L("Dosya ekle (PDF, görsel, Word, PowerPoint, Excel, metin). Sürükleyip bırakabilir ya da Ctrl+V ile görsel yapıştırabilirsin.", "Attach a file (PDF, image, Word, PowerPoint, Excel, text). You can also drag and drop, or paste an image with Ctrl+V.")} onClick={async () => addResults(await api.pickFiles())}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" /></svg>
        </button>
        <textarea onPaste={onPaste} aria-label={L(conv.title + ' konuşmasına mesaj', 'Message to ' + conv.title)} placeholder={L('Mesajını yaz (Enter gönderir, Shift+Enter yeni satır)', 'Write a message (Enter sends, Shift+Enter for a new line)')} value={draft} rows={2}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        {busy ? <button onClick={onStop}>{L('Durdur', 'Stop')}</button> : <button className="primary" disabled={!draft.trim() && !pending.length} onClick={submit}>{L('Gönder', 'Send')}</button>}
      </footer>
      {priceModel && !busy && <SendEstimate model={priceModel} ctx={ctxTokens} draft={draft} files={pending.length} first={!conv.messages.length} />}
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((m) => <div key={m} className={'rz rz-' + m} aria-hidden="true" onPointerDown={(e) => drag(e, m)} />)}
      <div className="grip" aria-hidden="true" onPointerDown={(e) => drag(e, 'se')} />
      {dragOver && <div className="dropzone" aria-hidden="true">{L('Dosyaları buraya bırak', 'Drop files here')}</div>}
    </section>
  );
}

function FileIcon({ kind }: { kind: string }) {
  const label = kind === 'pdf' ? 'PDF' : kind === 'docx' ? 'DOC' : kind === 'pptx' ? 'PPT' : kind === 'xlsx' ? 'XLS' : kind === 'image' ? 'IMG' : 'TXT';
  return <span className={'ficon ' + kind} aria-hidden="true">{label}</span>;
}
function AttList({ atts }: { atts: Att[] }) {
  const mb = (n: number) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  return (
    <div className="atts">
      {atts.map((a) => a.kind === 'image' && a.thumb
        ? <button key={a.id} className="att-img" title={a.name + L(' (açmak için tıkla)', ' (click to open)')} onClick={() => api.openFile(a.rel)}><img src={a.thumb} alt={a.name} /></button>
        : <button key={a.id} className="att-chip" title={L("Açmak için tıkla", "Click to open")} onClick={() => api.openFile(a.rel)}><FileIcon kind={a.kind} /><span className="att-name">{a.name}</span><span className="muted small">{mb(a.size)}</span></button>)}
    </div>
  );
}

const fmt = (n?: number) => (n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const shortModel = (m?: string) => (m || '').replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/^./, (x) => x.toUpperCase());
// Cevabın altında: ne kadar tuttu, kaç token gitti ve geldi, önbellekten ne kadarı okundu
function CostLine({ c }: { c: MsgCost }) {
  const total = (c.usd ?? 0) + (c.aux ?? 0);
  const cached = c.cr || 0;
  return (
    <div className="cost-line" title={L('Bu cevabın maliyeti. Dallar arası arama gibi küçük yardımcı istekler de dahil.', 'What this reply cost, including small helper requests such as searching other branches.')}>
      <span>{c.usd == null ? L('fiyatı bilinmiyor', 'price unknown') : money(total)}</span>
      <span>{L(`${fmt((c.in || 0) + (c.cr || 0) + (c.cw || 0))} giden · ${fmt(c.out)} gelen token`, `${fmt((c.in || 0) + (c.cr || 0) + (c.cw || 0))} in · ${fmt(c.out)} out tokens`)}</span>
      {cached > 0 && <span className="cached">{L(`${fmt(cached)} önbellekten (%90 ucuz)`, `${fmt(cached)} from cache (90% cheaper)`)}</span>}
      {c.model && <span>{shortModel(c.model)}</span>}
    </div>
  );
}
// Göndermeden önce: bu mesajın yaklaşık maliyeti (bağlamın önbellekte olup olmamasına ve cevabın uzunluğuna göre aralık)
function SendEstimate({ model, ctx, draft, files, first }: { model: string; ctx: number; draft: string; files: number; first: boolean }) {
  const p = PRICES[model]; if (!p) return null;
  const input = ctx + Math.round(draft.length / 3.5) + files * 1500;
  const newPart = Math.round(draft.length / 3.5) + files * 1500 + 300;
  const low = (first ? input * p[0] : (input - newPart) * p[2] + newPart * p[0]) / 1e6 + 250 * p[1] / 1e6;
  const high = input * p[0] / 1e6 + 1200 * p[1] / 1e6;
  return (
    <div className="send-estimate">{L('Bu mesaj ≈', 'This message ≈')} <b>{money(low)}–{money(high)}</b> · {L(`bağlam ${fmt(input)} token`, `context ${fmt(input)} tokens`)}</div>
  );
}
