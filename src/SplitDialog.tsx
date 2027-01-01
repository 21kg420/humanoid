// Uzun bir konuşmayı konulara göre dallara ayırma: önizleme ve onay
import { useEffect, useState } from 'react';
import Modal from './Modal';
import { Msg, Segment } from './model';
import { L } from './i18n';

export default function SplitDialog({ title, plan, onClose, onApply }: { title: string; plan: () => Promise<{ msgs: Msg[]; segs: Segment[] }>; onClose: () => void; onApply: (msgs: Msg[], segs: Segment[]) => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [segs, setSegs] = useState<Segment[]>([]);
  useEffect(() => { plan().then((r) => { setMsgs(r.msgs); setSegs(r.segs.map((s) => ({ ...s, on: true }))); }); }, []); // eslint-disable-line
  const chosen = segs.filter((s) => s.on);
  const first = (s: Segment) => { const m = msgs!.slice(s.from - 1, s.to).find((x) => x.role === 'user') || msgs![s.from - 1]; return m.text.replace(/\s+/g, ' ').slice(0, 130); };
  return (
    <Modal title={L(`“${title}” konuşmasını dallara ayır`, `Split “${title}” into branches`)} onClose={onClose} width={640}>
      <div className="stack">
        {!msgs ? <div className="row" style={{ alignItems: 'center', gap: 10 }}><span className="spin" aria-hidden="true" /><span>{L('Konuşma okunuyor ve konulara bölünüyor…', 'Reading the conversation and splitting it into topics…')}</span></div> : segs.length < 2 ? (
          <p style={{ margin: 0 }}>{L('Bu konuşma tek bir konu gibi görünüyor; ayrılacak bir bölüm bulunamadı.', 'This conversation looks like a single topic; there was nothing to split.')}</p>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>{L('Her bölüm, o mesajların kopyasıyla ayrı bir dal olur. Asıl konuşma olduğu gibi kalır. Adları düzeltebilir, istemediğin bölümün işaretini kaldırabilirsin.', 'Each section becomes its own branch with a copy of those messages. The original conversation stays as it is. Fix the names or untick sections you don’t want.')}</p>
            <div className="import-list">
              {segs.map((s, k) => (
                <div key={k} className={'import-row' + (s.on ? ' on' : '')}>
                  <input type="checkbox" checked={!!s.on} aria-label={s.title} onChange={() => setSegs((x) => x.map((y, j) => (j === k ? { ...y, on: !y.on } : y)))} />
                  <span style={{ flex: 1 }}>
                    <input value={s.title} onChange={(e) => setSegs((x) => x.map((y, j) => (j === k ? { ...y, title: e.target.value } : y)))} style={{ width: '100%', minHeight: 34, fontWeight: 600 }} />
                    <span className="muted small">{L(`Mesaj ${s.from}–${s.to}`, `Messages ${s.from}–${s.to}`)} · {first(s)}</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="row">
          <button className="primary" disabled={!msgs || chosen.length < 1 || segs.length < 2 || chosen.some((s) => !s.title.trim())} onClick={() => { onApply(msgs!, chosen); onClose(); }}>{L(`${chosen.length} dal oluştur`, `Create ${chosen.length} branch${chosen.length === 1 ? '' : 'es'}`)}</button>
          <button onClick={onClose}>{L('Vazgeç', 'Cancel')}</button>
        </div>
      </div>
    </Modal>
  );
}
