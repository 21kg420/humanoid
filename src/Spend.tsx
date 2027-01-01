// Harcamalar: üst çubuktaki cüzdan ve ayrıntı paneli
import { useEffect, useState } from 'react';
import Modal from './Modal';
import { api, Settings as S } from './api';
import { Conv, money } from './model';
import { L, getLang } from './i18n';

type Report = { exact?: boolean; month?: number; today?: number; sinceCredit?: number | null; error?: string } | null;
const convCost = (c: Conv) => c.messages.reduce((t, m) => t + (m.cost?.usd || 0) + (m.cost?.aux || 0), 0);

export function useReport(s: S | null) {
  const [rep, setRep] = useState<Report>(null);
  const load = () => { if (s?.hasAdmin) api.billingReport().then(setRep); else setRep(null); };
  useEffect(() => { load(); const t = setInterval(load, 10 * 60 * 1000); return () => clearInterval(t); }, [s?.hasAdmin, s?.credit?.since]); // eslint-disable-line
  return { rep, reload: load };
}
const remainingOf = (s: S, rep: Report) => (s.credit ? s.credit.amount - (rep?.exact && rep.sinceCredit != null ? Math.max(rep.sinceCredit, 0) : s.spentSinceCredit || 0) : null);

export function WalletChip({ s, rep, onClick }: { s: S; rep: Report; onClick: () => void }) {
  const left = remainingOf(s, rep);
  const month = rep?.exact && rep.month != null ? rep.month : s.monthDollars;
  const frac = s.credit && s.credit.amount > 0 && left != null ? Math.max(0, Math.min(1, left / s.credit.amount)) : null;
  return (
    <button className="wallet" onClick={onClick} title={L('Harcamalar', 'Spending')}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 8V5a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3M19 16v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V6" /><path d="M20 12v4h-4a2 2 0 0 1 0-4h4" /></svg>
      {left != null ? <span><b>{money(Math.max(0, left))}</b> <span className="muted">{L('kaldı', 'left')}</span></span> : <span><b>{money(month)}</b> <span className="muted">{L('bu ay', 'this month')}</span></span>}
      {frac != null && <span className="wallet-bar" aria-hidden="true"><span style={{ width: `${Math.round(frac * 100)}%` }} /></span>}
    </button>
  );
}

export function SpendPanel({ s, rep, convs, projects, onChange, onReload, onOpenConv, onClose }: { s: S; rep: Report; convs: Conv[]; projects: { id: string; name: string }[]; onChange: (n: S) => void; onReload: () => void; onOpenConv: (id: string) => void; onClose: () => void }) {
  const [amount, setAmount] = useState(s.credit ? String(s.credit.amount) : '');
  const [admin, setAdmin] = useState('');
  const [note, setNote] = useState('');
  const left = remainingOf(s, rep);
  const exact = !!rep?.exact;
  const month = exact ? rep!.month! : s.monthDollars, today = exact ? rep!.today! : s.todayDollars || 0;
  const msgs = convs.flatMap((c) => c.messages.filter((m) => m.cost?.usd != null));
  const avg = msgs.length ? msgs.reduce((t, m) => t + (m.cost!.usd || 0) + (m.cost!.aux || 0), 0) / msgs.length : 0;
  const top = convs.map((c) => ({ c, v: convCost(c) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 6);
  const max = top[0]?.v || 1;
  const pname = (id: string) => projects.find((p) => p.id === id)?.name || '';
  const date = (iso: string) => { try { return new Date(iso).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short' }); } catch { return ''; } };
  const save = async (patch: Parameters<typeof api.setSettings>[0], msg: string) => { try { const n = await api.setSettings(patch); onChange(n); setNote(msg); onReload(); } catch (e: any) { setNote(String(e.message || e)); } };
  return (
    <Modal title={L('Harcamalar · Claude', 'Spending · Claude')} onClose={onClose} width={640}>
      <div className="stack">
        <div className="metrics">
          <div><span>{L('Kalan', 'Left')}</span><b>{left != null ? money(Math.max(0, left)) : '—'}</b></div>
          <div><span>{L('Bugün', 'Today')}</span><b>{money(today)}</b></div>
          <div><span>{L('Bu ay', 'This month')}</span><b>{money(month)}</b></div>
          <div><span>{L('Mesaj başına ort.', 'Per message, avg')}</span><b>{money(avg)}</b></div>
        </div>
        <div className="muted small">{exact ? L('Bugün, bu ay ve kalan: Console’daki kesin tutarlar (Admin anahtarıyla; birkaç dakika gecikebilir).', 'Today, this month and left: exact amounts from the Console (via the Admin key; may lag a few minutes).') : L('Tutarlar bu bilgisayarda, her cevabın token sayısından hesaplanıyor.', 'Amounts are calculated on this computer from each reply’s token counts.')}{rep?.error && <span className="err-inline"> {rep.error}</span>}</div>
        {top.length > 0 && <div className="spend-top">
          <div className="muted small">{L('En çok harcayan konuşmalar', 'Conversations that cost the most')}</div>
          {top.map(({ c, v }) => (
            <button key={c.id} className="spend-row" onClick={() => { onOpenConv(c.id); onClose(); }}>
              <span className="spend-name">{c.title}<span className="muted small"> · {pname(c.projectId)}</span></span>
              <span className="spend-bar"><span style={{ width: `${Math.max(4, Math.round((v / max) * 100))}%` }} /></span>
              <span>{money(v)}</span>
            </button>
          ))}
        </div>}
        <hr />
        <label className="field"><span>{L('Yüklediğim kredi ($)', 'Credit I loaded ($)')}</span>
          <div className="row"><input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="5.00" style={{ width: 140 }} />
            <button className="primary" disabled={!amount || !(+amount >= 0)} onClick={() => save({ credit: { amount: +amount, since: new Date().toISOString() } }, L('Kaydedildi. Kalan tutar bugünden itibaren sayılıyor.', 'Saved. What’s left is counted from today.'))}>{L('Bugün yükledim', 'I loaded it today')}</button>
            {s.credit && <button onClick={() => save({ credit: { amount: +amount, since: s.credit!.since } }, L('Tutar güncellendi.', 'Amount updated.'))}>{L('Sadece tutarı düzelt', 'Just fix the amount')}</button>}
          </div>
          <span className="muted">{s.credit ? L(`${date(s.credit.since)} tarihinden beri sayılıyor. Yeni kredi yüklediğinde Console’daki güncel bakiyeni yazıp “Bugün yükledim”e bas.`, `Counted since ${date(s.credit.since)}. When you add credit, enter your current Console balance and press “I loaded it today”.`) : L('Claude kalan kredini API üzerinden söylemiyor. Console’daki bakiyeni bir kez yaz, uygulama harcadıkça düşsün.', 'Claude doesn’t report your remaining credit through the API. Enter your Console balance once and the app will subtract as you spend.')}</span>
        </label>
        <label className="field"><span>{L('Admin anahtarı', 'Admin key')} <span className="muted">{L('(isteğe bağlı, kesin rakamlar için)', '(optional, for exact numbers)')}</span></span>
          <div className="row"><input type="password" value={admin} onChange={(e) => setAdmin(e.target.value)} placeholder={s.hasAdmin ? L('Kayıtlı. Değiştirmek için yenisini yapıştır.', 'Saved. Paste a new one to replace it.') : 'sk-ant-admin01-…'} style={{ flex: 1 }} />
            <button className="primary" disabled={!admin.trim()} onClick={() => { save({ adminKey: admin }, L('Admin anahtarı kaydedildi.', 'Admin key saved.')); setAdmin(''); }}>{L('Kaydet', 'Save')}</button>
            {s.hasAdmin && <button onClick={() => save({ adminKey: '' }, L('Admin anahtarı silindi.', 'Admin key removed.'))}>{L('Sil', 'Remove')}</button>}
          </div>
          <span className="muted">{L('Console → Settings → Admin keys’ten alınır. Sadece harcama raporunu okumak için kullanılır ve bu bilgisayarda şifreli saklanır. Raporlar kuruluşunun bütün API harcamasını gösterir (başka uygulamalar dahil).', 'Get it from Console → Settings → Admin keys. It is only used to read the cost report and is stored encrypted on this computer. Reports show your whole organization’s API spend (other apps included).')}</span>
        </label>
        {note && <div className="note">{note}</div>}
      </div>
    </Modal>
  );
}
