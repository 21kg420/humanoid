import { useEffect, useState } from 'react';
import { api, UpdateInfo } from './api';
import { L, pct } from './i18n';
// Üstte çıkan "yeni sürüm var" çubuğu ve indirme ilerlemesi
export function useUpdates(auto: boolean) {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [state, setState] = useState<'idle' | 'checking' | 'downloading' | 'error'>('idle');
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  const check = async () => { setState('checking'); setErr(''); const r = await api.checkUpdate(); setInfo(r); if (r.error) { setErr(r.error); setState('error'); } else setState('idle'); return r; };
  const install = async () => { setState('downloading'); setPct(0); setErr(''); const r = await api.installUpdate(); if (r.error) { setErr(r.error); setState('error'); } };
  useEffect(() => { if (!auto) return; const t = setTimeout(check, 4000); return () => clearTimeout(t); }, [auto]); // eslint-disable-line
  useEffect(() => api.on('update:progress', (p) => setPct(p.total ? Math.round((p.got / p.total) * 100) : 0)), []);
  return { info, state, pct, err, check, install };
}
export function UpdateBar({ u, onLater }: { u: ReturnType<typeof useUpdates>; onLater: () => void }) {
  if (!u.info?.available) return null;
  return (
    <div className="updatebar" role="status">
      {u.state === 'downloading'
        ? <span>{L(`Humanoid ${u.info.latest} indiriliyor… ${pct(u.pct)}. Bitince uygulama kapanıp yeni sürümle açılacak.`, `Downloading Humanoid ${u.info.latest}… ${pct(u.pct)}. The app will close and reopen with the new version.`)}</span>
        : <span><b>Humanoid {u.info.latest}</b> {L(`hazır (sende ${u.info.current} var).`, `is ready (you have ${u.info.current}).`)}{u.err && <span className="err-inline"> {u.err}</span>}</span>}
      {u.state !== 'downloading' && <><button className="primary" onClick={u.install}>{L('Güncelle', 'Update')}</button><button onClick={onLater}>{L('Sonra', 'Later')}</button></>}
    </div>
  );
}
export function UpdateSettings({ u, auto, onAuto }: { u: ReturnType<typeof useUpdates>; auto: boolean; onAuto: (v: boolean) => void }) {
  const [ver, setVer] = useState('');
  useEffect(() => { api.appVersion().then(setVer); }, []);
  const i = u.info;
  return (
    <div className="stack">
      <h3>{L('Güncellemeler', 'Updates')}</h3>
      <div className="row"><span>{L('Bu sürüm:', 'This version:')} <b>{ver}</b></span>
        <button onClick={u.check} disabled={u.state === 'checking' || u.state === 'downloading'}>{u.state === 'checking' ? L('Kontrol ediliyor…', 'Checking…') : L('Güncellemeleri kontrol et', 'Check for updates')}</button>
        {i?.available && u.state !== 'downloading' && <button className="primary" onClick={u.install}>{L(`${i.latest} sürümünü kur`, `Install ${i.latest}`)}</button>}
      </div>
      {u.state === 'downloading' && <div className="note">{L('İndiriliyor…', 'Downloading…')} {pct(u.pct)}</div>}
      {u.err && <div className="err">{u.err}</div>}
      {i && !i.error && u.state === 'idle' && (i.available ? <div className="note">{L('Yeni sürüm var:', 'New version available:')} {i.latest}</div> : i.latest ? <div className="muted">{L('En güncel sürümü kullanıyorsun.', 'You have the latest version.')}</div> : <div className="muted">{L('GitHub’da henüz yayınlanmış bir sürüm yok.', 'No version has been published on GitHub yet.')}</div>)}
      <label className="check"><input type="checkbox" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
        <span><b>{L('Açılışta güncellemeleri kontrol et', 'Check for updates at startup')}</b><br /><span className="muted">{L('Uygulama açılınca GitHub’daki son sürüme bakar. Konuşmaların hiçbir yere gönderilmez.', 'When the app opens it looks up the latest version on GitHub. Your conversations are never sent anywhere.')}</span></span></label>
    </div>
  );
}
