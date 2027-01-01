// Sesli mesaj: mikrofondan 16 kHz ses kaydeder, ana sürece yazıya çevirtir.
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { L } from './i18n';

const MAX_SECONDS = 300;
type State = 'idle' | 'recording' | 'working';

export function useVoice(onText: (t: string) => void) {
  const [state, setState] = useState<State>('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState<{ pct: number; mb: number } | null>(null);
  const rec = useRef<{ stream: MediaStream; ctx: AudioContext; proc: ScriptProcessorNode; chunks: Float32Array[]; t0: number; timer: number } | null>(null);

  const cleanup = () => {
    const r = rec.current; rec.current = null;
    if (!r) return;
    clearInterval(r.timer);
    try { r.proc.disconnect(); } catch {}
    r.stream.getTracks().forEach((t) => t.stop());
    r.ctx.close().catch(() => {});
  };
  useEffect(() => () => cleanup(), []);
  useEffect(() => api.on('voice:progress', (p) => setProgress(p)), []);

  const start = async () => {
    if (state !== 'idle') return;
    setErr('');
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { setErr(L('Mikrofona ulaşılamadı. Windows Ayarlar → Gizlilik → Mikrofon’dan izin verildiğini kontrol et.', 'Couldn’t access the microphone. Check that it is allowed in Windows Settings → Privacy → Microphone.')); return; }
    const ctx = new AudioContext({ sampleRate: 16000 });
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks: Float32Array[] = [];
    proc.onaudioprocess = (ev) => {
      const d = ev.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * d[i];
      setLevel(Math.min(1, Math.sqrt(sum / (d.length / 4)) * 6));
    };
    src.connect(proc); proc.connect(ctx.destination);
    const t0 = performance.now();
    const timer = window.setInterval(() => {
      const s = (performance.now() - t0) / 1000; setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 200);
    rec.current = { stream, ctx, proc, chunks, t0, timer };
    setSeconds(0); setState('recording');
  };
  const stop = async () => {
    const r = rec.current; if (!r) return;
    const chunks = r.chunks; const rate = r.ctx.sampleRate;
    cleanup(); setLevel(0); setState('working'); setProgress(null);
    let n = 0; chunks.forEach((c) => (n += c.length));
    let all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    if (rate !== 16000) { // tarayıcı 16 kHz vermediyse basitçe yeniden örnekle
      const ratio = rate / 16000; const out = new Float32Array(Math.floor(all.length / ratio));
      for (let i = 0; i < out.length; i++) out[i] = all[Math.floor(i * ratio)];
      all = out;
    }
    try {
      const res = await api.transcribe(all);
      if (res.error) setErr(res.error);
      else if (res.text) onText(res.text);
      else setErr(L('Konuşma duyulmadı. Mikrofona biraz daha yakın konuşup tekrar dene.', 'No speech was heard. Speak a little closer to the microphone and try again.'));
    } catch { setErr(L('Ses yazıya çevrilemedi.', 'Couldn’t transcribe the voice message.')); }
    setState('idle'); setProgress(null);
  };
  const cancel = () => { cleanup(); setLevel(0); setState('idle'); };
  return { state, seconds, level, err, setErr, progress, start, stop, cancel };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function MicButton({ v }: { v: ReturnType<typeof useVoice> }) {
  const rec = v.state === 'recording';
  return (
    <button className={'icon mic' + (rec ? ' on' : '')} disabled={v.state === 'working'}
      aria-label={rec ? L('Kaydı bitir ve yazıya çevir', 'Stop recording and transcribe') : L('Sesli mesaj', 'Voice message')}
      title={rec ? L('Kaydı bitir ve yazıya çevir', 'Stop recording and transcribe') : L('Sesli mesaj: bas, konuş, bitince tekrar bas. Yazı mesaj kutusuna gelir.', 'Voice message: press, speak, press again when done. The text goes into the message box.')}
      onClick={() => (rec ? v.stop() : v.start())}>
      {rec ? <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
        : <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
    </button>
  );
}

export function VoiceBar({ v }: { v: ReturnType<typeof useVoice> }) {
  if (v.state === 'recording') return (
    <div className="voicebar" role="status">
      <span className="rec-dot" aria-hidden="true" />
      <span>{L('Dinliyorum…', 'Listening…')} {clock(v.seconds)}</span>
      <span className="meter" aria-hidden="true"><span style={{ transform: `scaleX(${0.05 + v.level * 0.95})` }} /></span>
      <button className="link" onClick={v.cancel}>{L('Vazgeç', 'Cancel')}</button>
    </div>
  );
  if (v.state === 'working') return (
    <div className="voicebar" role="status">
      <span className="spin" aria-hidden="true" />
      <span>{v.progress && v.progress.pct < 100 ? L(`Ses modeli indiriliyor (ilk seferlik, ${v.progress.mb} MB)… %${v.progress.pct}`, `Downloading the speech model (first time only, ${v.progress.mb} MB)… ${v.progress.pct}%`) : L('Yazıya çevriliyor…', 'Transcribing…')}</span>
    </div>
  );
  if (v.err) return <div className="voicebar err-inline" role="alert"><span>{v.err}</span><button className="icon small-x" aria-label={L('Kapat', 'Close')} onClick={() => v.setErr('')}>×</button></div>;
  return null;
}
