// "Başka konuşmayla birleştir": tıklayarak seçmek yerine listeden seçme
import { useMemo, useState } from 'react';
import Modal from './Modal';
import { Conv } from './model';
import { L } from './i18n';

export default function MergePicker({ base, convs, onClose, onPick }: { base: Conv; convs: Conv[]; onClose: () => void; onPick: (ids: string[]) => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const list = useMemo(() => {
    const t = q.trim().toLocaleLowerCase();
    return convs.filter((c) => c.id !== base.id && (!t || c.title.toLocaleLowerCase().includes(t))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [q, convs, base.id]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <Modal title={L(`“${base.title}” ile birleştir`, `Merge with “${base.title}”`)} onClose={onClose} width={560}>
      <div className="stack">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Konuşma ara…', 'Search conversations…')} autoFocus />
        <div className="import-list">
          {list.map((c) => (
            <label key={c.id} className={'import-row' + (sel.has(c.id) ? ' on' : '')}>
              <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} />
              <span><span className="sw-dot" style={{ background: c.color }} /> <b>{c.title}</b> <span className="muted small">{c.messages.length} {L('mesaj', 'messages')}{c.mergedFrom?.length ? L(' · birleşik', ' · merged') : ''}</span></span>
            </label>
          ))}
          {!list.length && <div className="muted" style={{ padding: 12 }}>{L('Eşleşen konuşma yok.', 'No matching conversations.')}</div>}
        </div>
        <span className="muted">{L('Birleşik konuşmalar da seçilebilir. Kanvasta Ctrl ile baloncuklara tıklayarak da seçebilirsin.', 'Merged conversations can be picked too. You can also Ctrl-click bubbles on the canvas.')}</span>
        <div className="row">
          <button className="primary" disabled={!sel.size} onClick={() => onPick([...sel])}>{L('Devam', 'Continue')}</button>
          <button onClick={onClose}>{L('Vazgeç', 'Cancel')}</button>
        </div>
      </div>
    </Modal>
  );
}
