import { useEffect, useState } from 'react';
import Modal from './Modal';
import { api, Settings as S, ProviderId } from './api';
import { UpdateSettings, useUpdates } from './Update';
import { L, pct, getLang } from './i18n';
const MODELS = [
  ['claude-sonnet-5-6', () => L('Claude Sonnet 5.6 (önerilen)', 'Claude Sonnet 5.6 (recommended)')],
  ['claude-opus-5-6', () => L('Claude Opus 5.6 (en güçlü, 2 kat pahalı)', 'Claude Opus 5.6 (most capable, 2× the price)')],
  ['claude-haiku-5-5', () => L('Claude Haiku 5.5 (en ucuz, en hızlı)', 'Claude Haiku 5.5 (cheapest, fastest)')],
];
const PROVIDERS: { id: ProviderId; name: () => string; key: boolean; url: boolean; keyUrl: string; hint: () => string; placeholder: string }[] = [
  { id: 'anthropic', name: () => 'Claude (Anthropic)', key: true, url: false, keyUrl: 'https://platform.claude.com', placeholder: 'sk-ant-…', hint: () => L('Anahtarı Claude Console’dan al.', 'Get a key from the Claude Console.') },
  { id: 'openai', name: () => 'ChatGPT (OpenAI)', key: true, url: false, keyUrl: 'https://platform.openai.com/api-keys', placeholder: 'sk-…', hint: () => L('Anahtarı OpenAI Platform’dan al. ChatGPT Plus aboneliği API’yi kapsamaz.', 'Get a key from the OpenAI Platform. A ChatGPT Plus subscription doesn’t include the API.') },
  { id: 'gemini', name: () => 'Gemini (Google)', key: true, url: false, keyUrl: 'https://aistudio.google.com/apikey', placeholder: 'AIza…', hint: () => L('Anahtarı Google AI Studio’dan al.', 'Get a key from Google AI Studio.') },
  { id: 'ollama', name: () => L('Ollama (bilgisayarında, ücretsiz)', 'Ollama (on your computer, free)'), key: false, url: true, keyUrl: 'https://ollama.com/download', placeholder: '', hint: () => L('Ollama’yı kur, bir model indir (örneğin “ollama pull llama3”) ve uygulamayı açık tut. Anahtar gerekmez.', 'Install Ollama, download a model (for example “ollama pull llama3”) and keep the app running. No key needed.') },
  { id: 'custom', name: () => L('Diğer (OpenAI uyumlu)', 'Other (OpenAI-compatible)'), key: true, url: true, keyUrl: '', placeholder: '', hint: () => L('OpenRouter, DeepSeek, Grok, Mistral gibi OpenAI uyumlu her servis. Adres örneği: https://openrouter.ai/api/v1', 'Any OpenAI-compatible service such as OpenRouter, DeepSeek, Grok or Mistral. Address example: https://openrouter.ai/api/v1') },
];
export default function Settings({ onClose, onChange, awareness, onAwareness, theme, onTheme, suggestions, onSuggestions, onExportProject, onImport, projectName, updates, autoUpdate, onAutoUpdate, awarenessAll, onAwarenessAll, bubbleScale, onBubbleScale, onResetSizes }: { bubbleScale: number; onBubbleScale: (v: number) => void; onResetSizes: () => void; awarenessAll: boolean; onAwarenessAll: (v: boolean) => void; onImport: () => void; onClose: () => void; onChange: (s: S) => void; awareness: boolean; onAwareness: (v: boolean) => void; theme: 'light' | 'dark' | 'system'; onTheme: (t: 'light' | 'dark' | 'system') => void; suggestions: boolean; onSuggestions: (v: boolean) => void; onExportProject: () => void; projectName: string; updates: ReturnType<typeof useUpdates>; autoUpdate: boolean; onAutoUpdate: (v: boolean) => void }) {
  const [s, setS] = useState<S | null>(null);
  const [key, setKey] = useState('');
  const [note, setNote] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [modelErr, setModelErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState('');
  const [modelText, setModelText] = useState('');
  const [helperText, setHelperText] = useState('');
  useEffect(() => { api.getSettings().then(setS); }, []);
  const pid = s?.provider;
  const loadModels = async () => { setLoading(true); setModelErr(''); const r = await api.listModels(); setLoading(false); if (r.error) { setModels([]); setModelErr(r.error); } else setModels(r.models || []); return r.models || []; };
  useEffect(() => {
    if (!s) return;
    const c = s.providers[s.provider];
    setUrl(c.baseUrl || ''); setModelText(c.model || ''); setHelperText(c.helperModel || ''); setModels([]); setModelErr('');
    if (s.provider !== 'anthropic' && (c.hasKey || s.provider === 'ollama' || (s.provider === 'custom' && c.baseUrl))) loadModels();
  }, [pid]);
  if (!s) return null;
  const apply = (n: S, msg = '') => { setS(n); onChange(n); setNote(msg); };
  const P = PROVIDERS.find((p) => p.id === s.provider)!;
  const conf = s.providers[s.provider];
  const saveModel = async (m: string) => { setModelText(m); apply(await api.setSettings({ model: m }), m ? L('Model kaydedildi.', 'Model saved.') : ''); };
  const saveKey = async () => {
    try {
      let n = await api.setSettings({ apiKey: key }); setKey('');
      apply(n, L('Anahtar kaydedildi.', 'Key saved.'));
      if (s.provider !== 'anthropic') { const list = await loadModels(); if (!n.providers[n.provider].model && list.length) { n = await api.setSettings({ model: list[0] }); setModelText(list[0]); apply(n, L('Anahtar kaydedildi. Bir model seçildi; istersen değiştir.', 'Key saved. A model was picked; change it if you like.')); } }
    } catch (e: any) { setNote(String(e.message || e)); }
  };
  return (
    <Modal title={L("Ayarlar", "Settings")} onClose={onClose} width={620}>
      <div className="stack">
        <h3>{L('Yapay zekâ bağlantısı', 'AI connection')}</h3>
        <label className="field"><span>{L('Yapay zekâ', 'AI provider')}</span>
          <select value={s.provider} onChange={async (e) => apply(await api.setSettings({ provider: e.target.value as ProviderId }))}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name()}{s.providers[p.id].hasKey || (p.id === 'ollama' && s.providers[p.id].model) ? ' ✓' : ''}</option>)}
          </select>
          <span className="muted">{P.hint()}{P.keyUrl && <> <button className="link" onClick={() => window.open(P.keyUrl)}>{P.keyUrl.replace('https://', '')}</button></>}</span></label>
        {P.url && <label className="field"><span>{L('Sunucu adresi', 'Server address')}</span>
          <div className="row"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={s.provider === 'ollama' ? 'http://localhost:11434/v1' : 'https://…/v1'} style={{ flex: 1 }} />
            <button disabled={url === (conf.baseUrl || '')} onClick={async () => { try { let n = await api.setSettings({ baseUrl: url }); apply(n, L('Adres kaydedildi.', 'Address saved.')); const list = await loadModels(); if (!n.providers[n.provider].model && list.length) { n = await api.setSettings({ model: list[0] }); setModelText(list[0]); apply(n, L('Adres kaydedildi. Bir model seçildi; istersen değiştir.', 'Address saved. A model was picked; change it if you like.')); } } catch (e: any) { setNote(String(e.message || e)); } }}>{L('Kaydet', 'Save')}</button></div></label>}
        {P.key && <label className="field"><span>{L('API anahtarı', 'API key')}{s.provider === 'custom' && <span className="muted"> {L('(servis istiyorsa)', '(if the service needs one)')}</span>}</span>
          <div className="row"><input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={conf.hasKey ? L('Kayıtlı bir anahtar var. Değiştirmek için yenisini yapıştır.', 'A key is saved. Paste a new one to replace it.') : L(`Anahtarını buraya yapıştır${P.placeholder ? ` (${P.placeholder})` : ''}`, `Paste your key here${P.placeholder ? ` (${P.placeholder})` : ''}`)} style={{ flex: 1 }} />
            <button className="primary" disabled={!key.trim()} onClick={saveKey}>{L('Kaydet', 'Save')}</button></div>
          <span className="muted">{conf.hasKey ? L('Anahtar bu bilgisayarda Windows’un şifrelemesiyle saklanıyor.', 'The key is stored on this computer with Windows encryption.') : s.provider === 'custom' ? '' : L('Anahtar yokken uygulama deneme modunda çalışır: cevaplar sahte, ücret yok.', 'Without a key the app runs in demo mode: replies are fake and free.')}</span>
          {conf.hasKey && <div><button onClick={async () => apply(await api.setSettings({ apiKey: '' }), L('Anahtar silindi.', 'Key removed.'))}>{L('Anahtarı sil', 'Remove key')}</button></div>}
        </label>}
        {s.provider === 'anthropic' ? (
          <label className="field"><span>Model</span>
            <select value={MODELS.some(([v]) => v === s.model) ? s.model : '__other'} onChange={async (e) => { if (e.target.value !== '__other') apply(await api.setSettings({ model: e.target.value }), L('Model değişti.', 'Model changed.')); }}>
              {MODELS.map(([v, t]) => <option key={v as string} value={v as string}>{(t as () => string)()}</option>)}
              {!MODELS.some(([v]) => v === s.model) && <option value="__other">{s.model}</option>}
            </select></label>
        ) : (
          <label className="field"><span>Model</span>
            <div className="row">
              {models.length ? <select value={models.includes(modelText) ? modelText : ''} onChange={(e) => saveModel(e.target.value)} style={{ flex: 1 }}>
                {!models.includes(modelText) && <option value="">{modelText || L('Bir model seç', 'Pick a model')}</option>}
                {models.map((m) => <option key={m} value={m}>{m}</option>)}
              </select> : <input value={modelText} onChange={(e) => setModelText(e.target.value)} onBlur={() => modelText !== conf.model && saveModel(modelText)} placeholder={L('Modelin adı', 'Model name')} style={{ flex: 1 }} />}
              <button onClick={loadModels} disabled={loading}>{loading ? L('Yükleniyor…', 'Loading…') : L('Modelleri getir', 'Load models')}</button>
            </div>
            {modelErr && <span className="err-inline">{modelErr}</span>}
          </label>
        )}
        <label className="field"><span>{L('Küçük işler için model', 'Model for small tasks')} <span className="muted">{L('(isteğe bağlı)', '(optional)')}</span></span>
          <input value={helperText} onChange={(e) => setHelperText(e.target.value)} onBlur={async () => { if (helperText !== (conf.helperModel || '')) apply(await api.setSettings({ helperModel: helperText }), L('Kaydedildi.', 'Saved.')); }}
            placeholder={s.provider === 'anthropic' ? 'claude-haiku-5-5' : L('Boş bırakırsan yukarıdaki model kullanılır', 'Leave empty to use the model above')} />
          <span className="muted">{L('Dalların birbirini fark etmesi ve dal önerileri bu modelle yapılır. Ucuz ve hızlı bir model seçmek maliyeti düşürür.', 'Branch awareness and branch suggestions use this model. A cheap, fast model keeps costs down.')}</span></label>
        <label className="check"><input type="checkbox" checked={awareness} onChange={(e) => onAwareness(e.target.checked)} />
          <span><b>{L('Dallar birbirini fark etsin', 'Branches notice each other')}</b><br /><span className="muted">{L('Mesaj gönderdiğinde diğer dallardaki ilgili kısımlar bulunup cevaba eklenir. Bulma işini küçük işler için seçilen model yapar; mesaj başına çok küçük bir ek ücret.', 'When you send a message, related parts of other branches are found and added to the reply. The model for small tasks does the search; a tiny extra cost per message.')}</span></span></label>
        {awareness && <label className="check sub"><input type="checkbox" checked={awarenessAll} onChange={(e) => onAwarenessAll(e.target.checked)} />
          <span><b>{L('Diğer projelere de baksın', 'Look in other projects too')}</b><br /><span className="muted">{L('Kapalıysa sadece bu projedeki konuşmalar aranır.', 'When off, only conversations in this project are searched.')}</span></span></label>}
        <label className="check"><input type="checkbox" checked={suggestions} onChange={(e) => onSuggestions(e.target.checked)} />
          <span><b>{L('Dal önerileri', 'Branch suggestions')}</b><br /><span className="muted">{L('Konuşma yeni bir konuya kayınca “Bunu ayrı dal yapalım mı?” diye sorar. Bu da küçük işler modeliyle yapılır; cevap başına çok küçük bir ek ücret.', 'When a conversation drifts to a new topic, it offers to make it a separate branch. Also done with the model for small tasks; a tiny extra cost per reply.')}</span></span></label>
        <div className="usage">{L('Bu ay:', 'This month:')} {s.monthMessages} {L('mesaj', 'messages')}, {(s.monthTokens || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US')} token{s.monthDollars > 0 && <>, {L('Claude için yaklaşık', 'about')} <b>${s.monthDollars.toFixed(2)}</b>{L('', ' for Claude')}</>} <span className="muted">{L('(tahmin; kesin tutar sağlayıcının sitesinde)', '(estimate; the exact amount is on the provider’s site)')}</span></div>
        <hr />
        <h3>{L('Sesli mesaj', 'Voice messages')}</h3>
        <label className="field"><span>{L('Sesi yazıya çeviren', 'Transcribed by')}</span>
          <select value={s.voice?.engine || 'auto'} onChange={async (e) => apply(await api.setSettings({ voiceEngine: e.target.value as any }))}>
            <option value="auto">{L('Otomatik', 'Automatic')} ({s.voice?.resolved === 'openai' ? 'OpenAI' : s.voice?.resolved === 'gemini' ? 'Gemini' : L('bilgisayarda', 'on this computer')})</option>
            <option value="local">{L('Bu bilgisayarda (Whisper, ücretsiz)', 'On this computer (Whisper, free)')}</option>
            <option value="openai">OpenAI</option>
            <option value="gemini">Gemini</option>
          </select>
          <span className="muted">{L('Otomatik: OpenAI anahtarın varsa OpenAI, yoksa Gemini, o da yoksa bilgisayarda çalışan Whisper. Claude ses kabul etmediği için çeviriyi bunlardan biri yapar.', 'Automatic: OpenAI if you have an OpenAI key, otherwise Gemini, otherwise Whisper on this computer. Claude doesn’t accept audio, so one of these does the transcription.')}</span></label>
        <label className="field"><span>{L('Konuşma dili', 'Spoken language')}</span>
          <select value={s.voice?.lang || s.lang || 'en'} onChange={async (e) => apply(await api.setSettings({ voiceLang: e.target.value }))}>
            <option value="tr">Türkçe</option><option value="en">English</option><option value="nl">Nederlands</option><option value="de">Deutsch</option><option value="fr">Français</option><option value="es">Español</option><option value="it">Italiano</option>
          </select></label>
        {(s.voice?.resolved === 'local') && <label className="field"><span>{L('Bilgisayardaki model', 'On-computer model')}</span>
          <select value={s.voice?.size || 'small'} onChange={async (e) => apply(await api.setSettings({ voiceSize: e.target.value as any }))}>
            <option value="small">{L('Daha doğru (ilk kullanımda ~250 MB iner)', 'More accurate (~250 MB download on first use)')}</option>
            <option value="base">{L('Daha hızlı (ilk kullanımda ~80 MB iner)', 'Faster (~80 MB download on first use)')}</option>
          </select>
          <span className="muted">{L('Model bir kere indirilir, sonra internetsiz çalışır. Sesin bilgisayarından çıkmaz.', 'The model is downloaded once and then works offline. Your voice never leaves your computer.')}</span></label>}
        <hr />
        <h3>{L('Görünüm', 'Appearance')}</h3>
        <label className="field"><span>{L('Dil', 'Language')}</span>
          <select value={s.lang || 'en'} onChange={async (e) => apply(await api.setSettings({ lang: e.target.value as 'en' | 'tr' }))}>
            <option value="en">English</option><option value="tr">Türkçe</option>
          </select></label>
        <label className="field" htmlFor="bscale"><span>{L('Baloncuk boyutu', 'Bubble size')} <span className="muted">{Math.round(bubbleScale * 100)}%</span></span>
          <div className="row" style={{ alignItems: 'center' }}><input id="bscale" type="range" min="0.6" max="1.8" step="0.05" value={bubbleScale} onChange={(e) => onBubbleScale(+e.target.value)} style={{ flex: 1, minHeight: 0 }} />
            <button onClick={() => onBubbleScale(1)}>{L('Varsayılan', 'Default')}</button>
            <button onClick={onResetSizes} title={L('Elle boyutlandırılan baloncukları otomatik boyuta döndürür', 'Puts bubbles you resized by hand back to automatic size')}>{L('Elle verilenleri sıfırla', 'Reset hand-set sizes')}</button></div>
          <span className="muted">{L('Baloncuklar yazılarına göre kendiliğinden büyür, kelimeler bölünmez. Bir baloncuğu seçince kenarındaki tutamaçla tek tek de boyutlandırabilirsin.', 'Bubbles grow to fit their names so words don’t break. Select a bubble to resize it individually with the handle on its edge.')}</span></label>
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
          <button onClick={onImport}>{L('Claude ya da ChatGPT’den içe aktar', 'Import from Claude or ChatGPT')}</button>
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
