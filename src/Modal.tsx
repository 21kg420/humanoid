import { ReactNode, useEffect } from 'react';
import { L, pct } from './i18n';
export default function Modal({ title, onClose, children, width = 520 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        <div className="modal-head"><h2>{title}</h2><button className="icon" aria-label={L("Kapat", "Close")} onClick={onClose}>×</button></div>
        {children}
      </section>
    </div>
  );
}
export function Ask({ title, label, initial, okText, onOk, onClose, note }: { title: string; label: string; initial: string; okText: string; onOk: (v: string) => void; onClose: () => void; note?: string }) {
  return (
    <Modal title={title} onClose={onClose} width={440}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); const v = (new FormData(e.currentTarget).get('v') as string).trim(); if (v) { onOk(v); onClose(); } }}>
        <label className="field"><span>{label}</span><input name="v" defaultValue={initial} autoFocus onFocus={(e) => e.currentTarget.select()} /></label>
        {note && <p className="muted" style={{ margin: 0 }}>{note}</p>}
        <div className="row"><button className="primary" type="submit">{okText}</button><button type="button" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></div>
      </form>
    </Modal>
  );
}
export function Confirm({ title, text, okText, onOk, onClose }: { title: string; text: string; okText: string; onOk: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose} width={440}>
      <div className="stack"><p className="muted">{text}</p>
        <div className="row"><button className="danger" autoFocus onClick={() => { onOk(); onClose(); }}>{okText}</button><button onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></div></div>
    </Modal>
  );
}
