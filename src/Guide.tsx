// Tanıtım turu ve "Yenilikler" (çan simgesi)
import { useEffect, useLayoutEffect, useState } from 'react';
import { L } from './i18n';

export type Prep = 'openMap' | 'openConv' | 'closeAll';
export type Step = { id: string; target?: string; prep?: Prep; title: () => string; body: () => string };

// Bütün tur adımları. Yenilikler listesi bunlardan seçip "Göster" ile oynatır.
export const STEPS: Step[] = [
  { id: 'welcome', title: () => L('Humanoid’e hoş geldin', 'Welcome to Humanoid'), body: () => L('Kısa bir tur: uygulamanın nerede ne yaptığını gösteriyorum. İstediğin an “Geç” ile çıkabilirsin; tur daha sonra çan simgesinden tekrar açılır.', 'A quick tour of what is where. You can leave any time with “Skip”; you can replay it later from the bell icon.') },
  { id: 'canvas', target: '.react-flow__pane', prep: 'closeAll', title: () => L('Kanvas', 'The canvas'), body: () => L('Her baloncuk ayrı bir konuşma. Boş bir yere çift tıkla: yeni konuşma. Baloncukları sürükle, fare tekerleğiyle yakınlaş ve uzaklaş. Baloncuğun üstündeki sayı, o konuşmadaki mesaj sayısı.', 'Each bubble is its own conversation. Double-click an empty spot for a new one. Drag bubbles around and zoom with the mouse wheel. The number on a bubble is how many messages it has.') },
  { id: 'new', target: '.fab', title: () => L('Yeni konuşma', 'New conversation'), body: () => L('Bu düğme de yeni bir konuşma başlatır.', 'This button starts a new conversation too.') },
  { id: 'map', target: '.mindmap', prep: 'openMap', title: () => L('Zihin haritası', 'Mind map'), body: () => L('Bütün dallar ağaç olarak burada. Tıklayınca o konuşma açılır, oklarla açıp kapatırsın. Kutucukları sürükleyebilir, bir dalı başka bir konuşmanın üstüne bırakıp taşıyabilirsin. Kutunun kendisini başlığından taşır, kenarlarından boyutlandırırsın.', 'All branches as a tree. Click to open a conversation, use the arrows to expand or collapse. Drag boxes around, or drop a branch onto another conversation to move it. Move the box by its header and resize it from its edges.') },
  { id: 'chat', target: '.chatwin', prep: 'openConv', title: () => L('Sohbet penceresi', 'Chat window'), body: () => L('Yapay zekâyla burada konuşursun. Pencereyi başlığından taşı, her kenarından boyutlandır. “Ekrana sabit / Kanvasa sabit” düğmesi pencerenin kanvasla birlikte hareket edip etmeyeceğini seçer.', 'This is where you talk to the AI. Move the window by its title, resize it from any edge. “Pinned to screen / Pinned to canvas” decides whether it moves with the canvas.') },
  { id: 'context', target: '.chatwin .ctx-toggle', prep: 'openConv', title: () => L('Bu konuşma neleri biliyor?', 'What does this conversation know?'), body: () => L('Bir dal, üstündeki konuşmaların bütün mesajlarını görür. Buradan hangilerinin dahil olacağını seçebilirsin.', 'A branch sees every message of the conversations above it. Choose which ones are included here.') },
  { id: 'branch', target: '.chatwin .msg', prep: 'openConv', title: () => L('Dal açma ve düzenleme', 'Branching and editing'), body: () => L('Bir mesajın üstüne gelince “Buradan dal aç”, “Kopyala” ve “Düzenle” çıkar. Kendi mesajını düzenlersen cevap yeniden yazılır.', 'Hover a message for “Branch from here”, “Copy” and “Edit”. Editing your own message rewrites the reply.') },
  { id: 'ai', target: '.chatwin footer textarea', prep: 'openConv', title: () => L('Yapay zekâ kanvası düzenleyebilir', 'The AI can arrange your canvas'), body: () => L('Ona yazman yeterli: “Bunun için bir dal aç, altına iki dal ekle”, “Bu dalı mor yap”, “Analizi Uyum dalına yaz” ya da “İmgeler dalına şunu sor ve orada cevapla”.', 'Just ask: “open a branch for this with two sub-branches”, “make this branch purple”, “put the analysis in the Rhythm branch” or “ask this in the Imagery branch and answer there”.') },
  { id: 'voice', target: '.chatwin .mic', prep: 'openConv', title: () => L('Sesli mesaj', 'Voice messages'), body: () => L('Bas, konuş, bitince tekrar bas. Söylediklerin mesaj kutusuna yazılır; düzeltip gönderirsin.', 'Press, speak, press again. Your words are typed into the message box so you can fix them before sending.') },
  { id: 'files', target: '.chatwin .attach', prep: 'openConv', title: () => L('Dosya ekleme', 'Attaching files'), body: () => L('PDF, görsel, Word, PowerPoint, Excel ve metin dosyası ekleyebilirsin. Sürükleyip bırakmak ya da Ctrl+V ile görsel yapıştırmak da olur.', 'Attach PDFs, images, Word, PowerPoint, Excel and text files. Drag and drop or paste an image with Ctrl+V works too.') },
  { id: 'merge', target: '.react-flow__pane', prep: 'closeAll', title: () => L('Birleştirme', 'Merging'), body: () => L('Ctrl’ye basılı tutup iki baloncuğa tıkla, üstte çıkan “Birleştir” ile ikisini de bilen yeni bir konuşma aç.', 'Hold Ctrl and click two bubbles, then press “Merge” at the top to start a conversation that knows both.') },
  { id: 'projects', target: '#proj', title: () => L('Projeler ve içe aktarma', 'Projects and import'), body: () => L('Her proje ayrı bir kanvas. Bu menüden proje değiştirir, yenisini açar ya da claude.ai konuşmalarını içe aktarırsın.', 'Each project is its own canvas. Switch projects, create one or import your claude.ai conversations from this menu.') },
  { id: 'bell', target: '.bell', title: () => L('Yenilikler', 'What’s new'), body: () => L('Her güncellemeden sonra yenilikler burada. Bu turu da buradan tekrar başlatabilirsin.', 'After each update the news is here. You can replay this tour from here too.') },
  { id: 'settings', target: '.settings-btn', title: () => L('Ayarlar', 'Settings'), body: () => L('Yapay zekâ bağlantısı, API anahtarı, dil, tema, sesli mesaj ve kayıt klasörü burada.', 'AI connection, API key, language, theme, voice messages and the storage folder live here.') },
  { id: 'done', title: () => L('Hazırsın', 'You’re all set'), body: () => L('Bir konuşma başlat ve dallanmaya başla. İyi düşünmeler!', 'Start a conversation and begin branching. Happy thinking!') },
];
export const FULL_TOUR = STEPS.map((s) => s.id);

// Sürüm notları: en yenisi en üstte. "show" varsa “Göster” o adımları oynatır.
export type News = { version: string; items: { title: () => string; body: () => string; show?: string[] }[] };
export const NEWS: News[] = [
  { version: '0.16.0', items: [
    { title: () => L('Baloncuk boyutu', 'Bubble size'), body: () => L('Baloncuklar artık adlarına göre büyüyüp küçülüyor, kelimeler yarıda kesilmiyor. Seçili baloncuğun kenarındaki tutamaçla boyutunu değiştir, çift tıkla otomatiğe dön. Ayarlar → Görünüm’de hepsi için boyut ayarı var.', 'Bubbles now grow or shrink to fit their names, so words are no longer cut off. Drag the handle on a selected bubble to resize it, double-click it to go back to automatic. Settings → Appearance has a size setting for all bubbles.'), show: ['canvas'] },
    { title: () => L('ChatGPT’den içe aktarma', 'Import from ChatGPT'), body: () => L('ChatGPT’nin dışa aktarma dosyası da artık içe aktarılabiliyor.', 'ChatGPT data exports can now be imported too.'), show: ['projects'] },
  ] },
  { version: '0.15.0', items: [
    { title: () => L('Harcamalar', 'Spending'), body: () => L('Üstteki cüzdan kalan krediyi gösterir; tıklayınca bugün, bu ay, mesaj başına ortalama ve en çok harcayan konuşmalar. Her cevabın altında ne kadar tuttuğu, mesaj kutusunun altında göndermeden önce tahmini yazar. İstersen Admin anahtarıyla Console’daki kesin rakamları getirir.', 'The wallet at the top shows the credit left; click it for today, this month, average per message and the costliest conversations. Each reply shows what it cost, and the message box shows an estimate before you send. With an Admin key it shows the exact Console numbers.'), show: ['chat'] },
    { title: () => L('Yapay zekâ silebiliyor (onayla)', 'The AI can delete (with your OK)'), body: () => L('“Şu dalı sil” dersen önce bir onay kutusu çıkar; Sil’e basmadan hiçbir şey silinmez.', 'Say “delete that branch” and a confirmation box appears first; nothing is deleted until you press Delete.') },
  ] },
  { version: '0.14.1', items: [
    { title: () => L('Birleştirmeler daha net', 'Clearer merges'), body: () => L('Birleşik konuşmalar artık kaynaklarının önünde duruyor: haritada bir sütun ileride, kanvasta bir halka dışarıda ve kaynaklarının ortasında. Kaynaklar yan yana toplanıyor, çizgiler üst üste binmiyor.', 'Merged conversations now sit in front of their sources: one column further in the map, one ring further out on the canvas, between their sources. Sources are grouped together so lines don’t pile up.'), show: ['map'] },
  ] },
  { version: '0.14.0', items: [
    { title: () => L('Otomatik düzenle', 'Auto arrange'), body: () => L('Sağ alttaki “Otomatik düzenle” baloncukları dal yapısına göre yerleştirir (Geri al ile geri dönülür). Zihin haritasındaki “Otomatik düzenle” birleştirilenleri yan yana getirip çizgi kesişmelerini azaltır; ⋈ düğmesi birleştirme çizgilerini gizler.', 'The “Auto arrange” button at the bottom right places the bubbles by their branch structure (Undo takes it back). “Auto arrange” in the mind map brings merged conversations together and reduces crossing lines; the ⋈ button hides merge lines.'), show: ['canvas', 'map'] },
    { title: () => L('Kısa adlar ve özetler', 'Short names and summaries'), body: () => L('İlk mesajdan gelen uzun adlar ilk cevaptan sonra kısalır ve her konuşmanın başında bir Özet çıkar. Eskiler için proje menüsünde “Uzun adları kısalt ve özet çıkar” var.', 'Long names taken from the first message get shortened after the first reply, and each conversation gets a Summary at the top. For older ones, use “Shorten long names and add summaries” in the project menu.'), show: ['projects'] },
    { title: () => L('Listeden birleştirme', 'Merging from a list'), body: () => L('⋯ → “Başka konuşmayla birleştir” artık bir liste açıyor; birleşik konuşmalar da seçilebiliyor.', '⋯ → “Merge with another conversation” now opens a list; merged conversations can be picked too.'), show: ['chat'] },
  ] },
  { version: '0.13.0', items: [
    { title: () => L('Yapay zekâ birleştirip taşıyabiliyor', 'The AI can merge and move'), body: () => L('“Küçük iyileştirmeler diye bir dal aç ve ilgili konuşmaları onunla birleştir” ya da “Hel dalını Büyük özellikler altına taşı” de; birleştirme bağlantıları ve taşımalar kanvasta ve haritada hemen görünür.', 'Say “open a Minor improvements branch and merge the related conversations into it” or “move the Hel branch under Major features”; merge links and moves show up on the canvas and in the map right away.'), show: ['map'] },
  ] },
  { version: '0.12.0', items: [
    { title: () => L('Konulara göre dallara ayırma', 'Split into branches by topic'), body: () => L('Uzun bir konuşmanın ⋯ menüsünden “Konulara göre dallara ayır”: yapay zekâ konuları bulur, önizlemede adları düzeltip onaylarsın.', 'From a long conversation’s ⋯ menu choose “Split into branches by topic”: the AI finds the topics, you fix the names in a preview and confirm.'), show: ['chat'] },
    { title: () => L('İçe aktarırken otomatik ayırma', 'Automatic split on import'), body: () => L('Claude’dan içe aktarırken uzun konuşmalar kendiliğinden dallara ayrılabilir.', 'Long conversations can be split into branches automatically when you import from Claude.'), show: ['projects'] },
    { title: () => L('Diğer projeleri de görme', 'Seeing other projects too'), body: () => L('Bir konuşmada sorduğun şey başka bir projedeki konuşmada geçiyorsa artık o da bulunuyor. Ayarlar’dan kapatılabilir.', 'If what you ask about came up in a conversation in another project, it is now found too. You can turn this off in Settings.'), show: ['settings'] },
  ] },
  { version: '0.11.1', items: [
    { title: () => L('Aynı adlı dallar düzeltildi', 'Same-named branches fixed'), body: () => L('İki dalın adı aynıysa yapay zekâ artık bulunduğun konuşmaya en yakın olana yazıyor. “Yapıldı” satırında hangi dal olduğu da yazıyor.', 'When two branches share a name, the AI now writes into the one closest to the conversation you are in. The “Done” line says which one.') },
  ] },
  { version: '0.11.0', items: [
    { title: () => L('Başka dallara yazma', 'Writing into other branches'), body: () => L('“Analizi Uyum dalına yaz” ya da “İmgeler dalına şunu sor” de; yapay zekâ o dallara yazar ya da orada cevaplatır.', 'Say “put the analysis in the Rhythm branch” or “ask this in the Imagery branch”; the AI writes there or has it answered there.'), show: ['ai'] },
    { title: () => L('Tanıtım turu ve Yenilikler', 'Tour and What’s new'), body: () => L('İlk açılışta kısa bir tur, her güncellemeden sonra bu kutu. İkisi de geçilebilir.', 'A short tour on first launch, and this box after every update. Both can be skipped.'), show: ['bell'] },
  ] },
  { version: '0.10.0', items: [
    { title: () => L('Claude’dan içe aktarma', 'Import from Claude'), body: () => L('claude.ai konuşmalarını baloncuk olarak getir.', 'Bring claude.ai conversations in as bubbles.'), show: ['projects'] },
    { title: () => L('Renk, ad, düzenleme, durdurma', 'Colors, renames, editing, stopping'), body: () => L('Yapay zekâ renk ve ad değiştirebilir; mesajları düzenleyebilir, cevabı yarıda kesebilirsin.', 'The AI can recolor and rename; you can edit messages and stop replies.'), show: ['branch', 'ai'] },
    { title: () => L('Kutu hâlinde zihin haritası', 'Floating mind map'), body: () => L('Harita taşınabilir ve her kenarından boyutlandırılabilir.', 'The map can be moved and resized from every edge.'), show: ['map'] },
  ] },
  { version: '0.9.0', items: [
    { title: () => L('Sesli mesaj', 'Voice messages'), body: () => L('Konuş, yazıya dönsün.', 'Speak and it is typed for you.'), show: ['voice'] },
  ] },
  { version: '0.8.0', items: [
    { title: () => L('Başka yapay zekâlar', 'More AIs'), body: () => L('ChatGPT, Gemini, Ollama ve OpenAI uyumlu servisler.', 'ChatGPT, Gemini, Ollama and OpenAI-compatible services.'), show: ['settings'] },
  ] },
];
const num = (v: string) => v.split('.').map(Number);
export const newer = (a: string, b: string) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export const unseen = (seen: string | undefined) => NEWS.filter((n) => !seen || newer(n.version, seen));

// ---------- Tur: hedefi vurgulayan katman ve açıklama kartı ----------
export function Tour({ ids, onPrep, onClose }: { ids: string[]; onPrep: (p: Prep) => void; onClose: (finished: boolean) => void }) {
  const steps = ids.map((id) => STEPS.find((s) => s.id === id)).filter(Boolean) as Step[];
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];
  useEffect(() => { if (step?.prep) onPrep(step.prep); }, [i]); // eslint-disable-line
  useLayoutEffect(() => {
    if (!step?.target) { setRect(null); return; }
    let n = 0; let raf = 0;
    const find = () => {
      const el = document.querySelector(step.target!) as HTMLElement | null;
      if (el) { const r = el.getBoundingClientRect(); if (r.width && r.height) { setRect(r); return; } }
      if (n++ < 30) raf = requestAnimationFrame(find); else setRect(null);
    };
    setRect(null); raf = requestAnimationFrame(find);
    const onResize = () => { const el = document.querySelector(step.target!); if (el) setRect(el.getBoundingClientRect()); };
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, [i, step?.target]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(false); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const next = () => (i + 1 < steps.length ? setI(i + 1) : onClose(true));
  if (!step) return null;
  const pad = 8;
  const W = 360, vw = window.innerWidth, vh = window.innerHeight;
  // Kartı hedefin yanına, ekrana sığacak şekilde yerleştir
  let cx = vw / 2 - W / 2, cy = vh / 2 - 110;
  if (rect) {
    const big = rect.width > vw * 0.6 && rect.height > vh * 0.6;
    if (big) { cx = vw / 2 - W / 2; cy = vh - 260; }
    else if (rect.right + W + 24 < vw) { cx = rect.right + 16; cy = rect.top; }
    else if (rect.left - W - 24 > 0) { cx = rect.left - W - 16; cy = rect.top; }
    else { cx = Math.min(vw - W - 16, Math.max(16, rect.left)); cy = rect.bottom + 16 > vh - 220 ? rect.top - 230 : rect.bottom + 16; }
    cy = Math.min(Math.max(16, cy), vh - 240);
  }
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={step.title()}>
      {rect ? <div className="tour-hole" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} /> : <div className="tour-dim" />}
      <div className="tour-card" style={{ left: cx, top: cy, width: W }}>
        <div className="muted small">{i + 1} / {steps.length}</div>
        <h3>{step.title()}</h3>
        <p>{step.body()}</p>
        <div className="row">
          {i > 0 && <button onClick={() => setI(i - 1)}>{L('Geri', 'Back')}</button>}
          <button className="primary" autoFocus onClick={next}>{i + 1 < steps.length ? L('İleri', 'Next') : L('Bitir', 'Done')}</button>
          <span style={{ flex: 1 }} />
          {i + 1 < steps.length && <button className="link" onClick={() => onClose(false)}>{L('Geç', 'Skip')}</button>}
        </div>
      </div>
    </div>
  );
}

// ---------- Çan: yenilikler listesi ----------
export function BellButton({ badge, onClick }: { badge: boolean; onClick: () => void }) {
  return (
    <button className="icon bell" aria-label={L('Yenilikler', 'What’s new')} title={L('Yenilikler', 'What’s new')} onClick={onClick}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {badge && <span className="bell-dot" aria-hidden="true" />}
    </button>
  );
}
export function WhatsNew({ seen, current, onShow, onTour, onClose }: { seen?: string; current: string; onShow: (ids: string[]) => void; onTour: () => void; onClose: () => void }) {
  const fresh = new Set(unseen(seen).map((n) => n.version));
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <>
      <div className="wn-backdrop" onClick={onClose} />
      <section className="whatsnew" role="dialog" aria-label={L('Yenilikler', 'What’s new')}>
        <div className="wn-head"><h2>{L('Yenilikler', 'What’s new')}</h2><span className="muted small">v{current}</span><span style={{ flex: 1 }} /><button className="icon" aria-label={L('Kapat', 'Close')} onClick={onClose}>×</button></div>
        <div className="wn-body">
          {NEWS.map((n) => (
            <div key={n.version} className={'wn-ver' + (fresh.has(n.version) ? ' fresh' : '')}>
              <div className="wn-vlabel">v{n.version}{fresh.has(n.version) && <span className="wn-new">{L('Yeni', 'New')}</span>}</div>
              {n.items.map((it, k) => (
                <div key={k} className="wn-item">
                  <div><b>{it.title()}</b><br /><span className="muted">{it.body()}</span></div>
                  {it.show && <button onClick={() => onShow(it.show!)}>{L('Göster', 'Show me')}</button>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="wn-foot"><button onClick={onTour}>{L('Tanıtım turunu baştan başlat', 'Replay the full tour')}</button></div>
      </section>
    </>
  );
}
