// claude.ai'den dışa aktarılan konuşmaları seçip içe aktarma penceresi
import { useMemo, useState } from 'react';
import Modal from './Modal';
import { api, ImportConv, ImportItem } from './api';
import { L, getLang } from './i18n';

export default function ImportDialog({ projectName, onClose, onImport }: { projectName: string; onClose: () => void; onImport: (convs: ImportConv[], toNewProject: boolean, autoSplit: boolean) => void }) {
  const [items, setItems] = useState<ImportItem[] | null>(null);
  const [file, setFile] = useState('');
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [dest, setDest] = useState<'this' | 'new'>('this');
  const [busy, setBusy] = useState(false);
  const [autoSplit, setAutoSplit] = useState(true);
  const open = async () => {
    setErr(''); setBusy(true);
    const r = await api.importOpen(); setBusy(false);
    if (!r) return;
    if (r.error) { setErr(r.error); return; }
    setItems(r.items || []); setFile(r.file || ''); setSel(new Set());
  };
  const shown = useMemo(() => {
    if (!items) return [];
    const t = q.trim().toLocaleLowerCase();
    return t ? items.filter((i) => (i.title + ' ' + i.preview).toLocaleLowerCase().includes(t)) : items;
  }, [items, q]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = shown.length > 0 && shown.every((i) => sel.has(i.id));
  const date = (s: string) => { try { return new Date(s).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
  const go = async () => { setBusy(true); const convs = await api.importGet([...sel]); setBusy(false); onImport(convs, dest === 'new', autoSplit); onClose(); };

  return (
    <Modal title={L('Claude ya da ChatGPT’den içe aktar', 'Import from Claude or ChatGPT')} onClose={onClose} width={680}>
      <div className="stack">
        {!items ? (
          <>
            <p style={{ margin: 0 }}>{L('claude.ai ya da ChatGPT konuşmalarını baloncuk olarak buraya getirebilirsin. Mesajlar soru cevap halinde gelir; oradan dal açıp devam edersin.', 'Bring your claude.ai or ChatGPT conversations here as bubbles. Messages come over one by one, so you can branch off and continue.')}</p>
            <ol className="steps">
              <li>{L('claude.ai’de Ayarlar → Gizlilik, ChatGPT’de Ayarlar → Veri kontrolleri bölümünden verilerini dışa aktar.', 'Export your data: on claude.ai from Settings → Privacy, on ChatGPT from Settings → Data controls.')}</li>
              <li>{L('E-postana gelen bağlantıdan .zip dosyasını indir.', 'Download the .zip file from the link you get by email.')}</li>
              <li>{L('Aşağıdaki düğmeyle o dosyayı seç.', 'Choose that file with the button below.')}</li>
            </ol>
            <div className="row"><button className="primary" onClick={open} disabled={busy}>{busy ? L('Okunuyor…', 'Reading…') : L('Dosyayı seç', 'Choose file')}</button></div>
            <span className="muted">{L('Dışa aktarmada yüklediğin orijinal dosyalar yer almaz; yazı dosyalarının metni varsa mesaja eklenir.', 'The export doesn’t contain the original files you uploaded; if a text file’s content is included, it is added to the message.')}</span>
            {err && <div className="err" role="alert">{err}</div>}
          </>
        ) : (
          <>
            <div className="row" style={{ alignItems: 'center' }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Konuşmalarda ara…', 'Search conversations…')} style={{ flex: 1 }} autoFocus />
              <span className="muted small">{file} · {items.length} {L('konuşma', 'conversations')}</span>
            </div>
            <label className="check"><input type="checkbox" checked={allOn} onChange={() => setSel((s) => { const n = new Set(s); shown.forEach((i) => (allOn ? n.delete(i.id) : n.add(i.id))); return n; })} /><span>{L('Görünenlerin hepsini seç', 'Select all shown')}</span></label>
            <div className="import-list">
              {shown.length === 0 && <div className="muted" style={{ padding: 12 }}>{L('Eşleşen konuşma yok.', 'No matching conversations.')}</div>}
              {shown.map((i) => (
                <label key={i.id} className={'import-row' + (sel.has(i.id) ? ' on' : '')}>
                  <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} />
                  <span><b>{i.title}</b> <span className="muted small">{date(i.updated)} · {i.count} {L('mesaj', 'messages')}</span><br /><span className="muted small">{i.preview}</span></span>
                </label>
              ))}
            </div>
            <label className="field"><span>{L('Nereye?', 'Where to?')}</span>
              <select value={dest} onChange={(e) => setDest(e.target.value as any)}>
                <option value="this">{L(`Bu proje (“${projectName}”)`, `This project (“${projectName}”)`)}</option>
                <option value="new">{L('Yeni proje: “İçe aktarılanlar”', 'New project: “Imported”')}</option>
              </select></label>
            <label className="check"><input type="checkbox" checked={autoSplit} onChange={(e) => setAutoSplit(e.target.checked)} />
              <span><b>{L('Uzun konuşmaları otomatik olarak dallara ayır', 'Split long conversations into branches automatically')}</b><br /><span className="muted">{L('Yapay zekâ konuları bulur, her konu bir dal olur. Sonra adları ve dalları istediğin gibi düzenleyebilirsin. Asıl konuşma da olduğu gibi kalır.', 'The AI finds the topics and each becomes a branch. You can rename and rearrange them afterwards. The original conversation is kept as well.')}</span></span></label>
            <div className="row">
              <button className="primary" disabled={!sel.size || busy} onClick={go}>{sel.size ? L(`${sel.size} konuşmayı içe aktar`, `Import ${sel.size} conversation${sel.size > 1 ? 's' : ''}`) : L('Konuşma seç', 'Select conversations')}</button>
              <button onClick={() => { setItems(null); setErr(''); }}>{L('Başka dosya', 'Another file')}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
