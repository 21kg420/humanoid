import { useState } from 'react';
import Modal from './Modal';
import { L, pct } from './i18n';
export default function MergeDialog({ titles, onOk, onClose }: { titles: string[]; onOk: (name: string, first: string) => void; onClose: () => void }) {
  const [name, setName] = useState(titles.join(' + ').slice(0, 60));
  const [first, setFirst] = useState('');
  return (
    <Modal title={L("Konuşmaları birleştir", "Merge conversations")} onClose={onClose} width={560}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onOk(name.trim(), first); onClose(); } }}>
        <label className="field"><span>{L('Yeni konuşmanın adı', 'Name of the new conversation')}</span><input value={name} onChange={(e) => setName(e.target.value)} autoFocus onFocus={(e) => e.currentTarget.select()} /></label>
        <label className="field"><span>{L('İlk mesajın', 'Your first message')} <span className="muted">{L('(isteğe bağlı)', '(optional)')}</span></span>
          <textarea rows={4} value={first} onChange={(e) => setFirst(e.target.value)} placeholder={L('Örneğin: Bu iki fikri ilişkilendirip yeni bir şiir metaforu geliştir.', 'For example: Connect these two ideas into a new poetic metaphor.')} /></label>
        <p className="muted" style={{ margin: 0 }}>{L(`Yeni konuşma ${titles.map((t) => `“${t}”`).join(' ve ')} ile bunların üst konuşmalarının bütün mesajlarını görecek. Asıl konuşmalar olduğu gibi kalır.`, `The new conversation will see every message of ${titles.map((t) => `“${t}”`).join(' and ')} and their parent conversations. The originals stay as they are.`)}</p>
        <div className="row"><button className="primary" type="submit">{L('Birleştir', 'Merge')}</button><button type="button" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></div>
      </form>
    </Modal>
  );
}
