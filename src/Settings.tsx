import { useEffect, useState } from 'react';
import Modal from './Modal';
import { api, Settings as S } from './api';
import { UpdateSettings, useUpdates } from './Update';
import { L, pct } from './i18n';
const MODELS = [
  ['claude-sonnet-5-6', () => L('Claude Sonnet 5.6 (önerilen)', 'Claude Sonnet 5.6 (recommended)')],
  ['claude-opus-5-6', () => L('Claude Opus 5.6 (en güçlü, 2 kat pahalı)', 'Claude Opus 5.6 (most capable, 2× the price)')],
  ['claude-haiku-5-5', () => L('Claude Haiku 5.5 (en ucuz, en hızlı)', 'Claude Haiku 5.5 (cheapest, fastest)')],
];
export default function Settings({ onClose, onChange, awareness, onAwareness, theme, onTheme, suggestions, onSuggestions, onExportProject, projectName, updates, autoUpdate, onAutoUpdate }: { onClose: () => void; onChange: (s: S) => void; awareness: boolean; onAwareness: (v: boolean) => void; theme: 'light' | 'dark' | 'system'; onTheme: (t: 'light' | 'dark' | 'system') => void; suggestions: boolean; onSuggestions: (v: boolean) => void; onExportProject: () => void; projectName: string; updates: ReturnType<typeof useUpdates>; autoUpdate: boolean; onAutoUpdate: (v: boolean) => void }) {
  const [s, setS] = useState<S | null>(null);
  const [key, setKey] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { api.getSettings().then(setS); }, []);
  if (!s) return null;
  const apply = (n: S, msg = '') => { setS(n); onChange(n); setNote(msg); };
  return (
    <Modal title={L("Ayarlar", "Settings")} onClose={onClose} width={620}>
      <div className="stack">
        <h3>{L('Yapay zekâ bağlantısı', 'AI connection')}</h3>
        <label className="field"><span>Model</span>
          <select value={s.model} onChange={async (e) => apply(await api.setSettings({ model: e.target.value }), L('Model değişti.', 'Model changed.'))}>
            {MODELS.map(([v, t]) => <option key={v as string} value={v as string}>{(t as () => string)()}</option>)}
          </select></label>
        <label className="field"><span>{L('API anahtarı', 'API key')}</span>
          <div className="row"><input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={s.hasKey ? L('Kayıtlı bir anahtar var. Değiştirmek için yenisini yapıştır.', 'A key is saved. Paste a new one to replace it.') : L('Anahtarını buraya yapıştır (sk-ant-…)', 'Paste your key here (sk-ant-…)')} style={{ flex: 1 }} />
            <button className="primary" disabled={!key.trim()} onClick={async () => { try { apply(await api.setSettings({ apiKey: key }), L('Anahtar kaydedildi.', 'Key saved.')); setKey(''); } catch (e: any) { setNote(String(e.message || e)); } }}>{L('Kaydet', 'Save')}</button></div>
          <span className="muted">{s.hasKey ? L('Anahtar bu bilgisayarda Windows’un şifrelemesiyle saklanıyor.', 'The key is stored on this computer with Windows encryption.') : L('Anahtar yokken uygulama deneme modunda çalışır: cevaplar sahte, ücret yok.', 'Without a key the app runs in demo mode: replies are fake and free.')}</span>
        </label>
        {s.hasKey && <div><button onClick={async () => apply(await api.setSettings({ apiKey: '' }), L('Anahtar silindi. Deneme moduna geçildi.', 'Key removed. Switched to demo mode.'))}>{L('Anahtarı sil', 'Remove key')}</button></div>}
        <label className="check"><input type="checkbox" checked={awareness} onChange={(e) => onAwareness(e.target.checked)} />
          <span><b>{L('Dallar birbirini fark etsin', 'Branches notice each other')}</b><br /><span className="muted">{L('Mesaj gönderdiğinde diğer dallardaki ilgili kısımlar bulunup cevaba eklenir. Bulma işini ucuz model (Haiku) yapar; mesaj başına çok küçük bir ek ücret.', 'When you send a message, related parts of other branches are found and added to the reply. A cheap model (Haiku) does the search; a tiny extra cost per message.')}</span></span></label>
        <label className="check"><input type="checkbox" checked={suggestions} onChange={(e) => onSuggestions(e.target.checked)} />
          <span><b>{L('Dal önerileri', 'Branch suggestions')}</b><br /><span className="muted">{L('Konuşma yeni bir konuya kayınca “Bunu ayrı dal yapalım mı?” diye sorar. Bu da Haiku ile yapılır; cevap başına çok küçük bir ek ücret.', 'When a conversation drifts to a new topic, it offers to make it a separate branch. Also done with Haiku; a tiny extra cost per reply.')}</span></span></label>
        <div className="usage">{L('Bu ay: yaklaşık', 'This month: about')} <b>${s.monthDollars.toFixed(2)}</b>, {s.monthMessages} {L('mesaj', 'messages')} <span className="muted">{L('(tahmin; kesin tutar Console’da)', '(estimate; the exact amount is in the Console)')}</span></div>
        <hr />
        <h3>{L('Görünüm', 'Appearance')}</h3>
        <label className="field"><span>{L('Dil', 'Language')}</span>
          <select value={s.lang || 'en'} onChange={async (e) => apply(await api.setSettings({ lang: e.target.value as 'en' | 'tr' }))}>
            <option value="en">English</option><option value="tr">Türkçe</option>
          </select></label>
        <label className="field"><span>{L('Tema', 'Theme')}</span>
          <select value={theme} onChange={(e) => onTheme(e.target.value as any)}>
            <option value="system">{L('Windows’a uy', 'Match Windows')}</option><option value="light">{L('Aydınlık', 'Light')}</option><option value="dark">{L('Karanlık', 'Dark')}</option>
          </select></label>
        <hr />
        <h3>{L('Kayıt', 'Storage')}</h3>
        <div className="muted">{L('Konuşmalar bu klasörde:', 'Conversations are saved in:')}</div>
        <div className="path">{s.dataDir}</div>
        <div className="row">
          <button onClick={async () => apply(await api.chooseFolder(), L('Klasör güncellendi.', 'Folder updated.'))}>{L('Klasörü değiştir', 'Change folder')}</button>
          <button onClick={() => api.openFolder()}>{L('Klasörü aç', 'Open folder')}</button>
          <button onClick={onExportProject} title={L(`“${projectName}” projesinin bütün konuşmalarını tek bir Markdown dosyasına kaydeder`, `Saves every conversation in “${projectName}” to one Markdown file`)}>{L('Projeyi dışa aktar', 'Export project')}</button>
          <button onClick={async () => { const p = await api.makeBackup(); setNote(p ? L('Yedek alındı: Yedekler klasörüne bakabilirsin.', 'Backup saved in the Yedekler (Backups) folder.') : L('Henüz yedeklenecek bir şey yok.', 'Nothing to back up yet.')); }}>{L('Yedek al', 'Back up')}</button>
        </div>
        <div className="muted">{L('OneDrive içinde bir klasör seçersen konuşmaların bulutta da yedeklenir. Her konuşmanın okunabilir bir kopyası Konusmalar klasöründe durur.', 'Pick a folder inside OneDrive and your conversations are backed up to the cloud too. A readable copy of each conversation is kept in the Konusmalar folder.')}</div>
        <hr />
        <UpdateSettings u={updates} auto={autoUpdate} onAuto={onAutoUpdate} />
        {note && <div className="note" role="status">{note}</div>}
      </div>
    </Modal>
  );
}
