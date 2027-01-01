// Ana süreçle konuşan köprü. Tarayıcıda (geliştirme) açılırsa sahte bir köprü kullanılır.
export type ImportItem = { id: string; title: string; updated: string; count: number; preview: string };
export type ImportConv = { id: string; title: string; created: string; updated: string; messages: { role: 'user' | 'assistant'; text: string; at: string }[] };
export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'ollama' | 'custom';
export type ProviderConf = { model: string; helperModel: string; baseUrl: string; hasKey: boolean };
export type Settings = { provider: ProviderId; providerName: string; providers: Record<ProviderId, ProviderConf>; model: string; lang?: 'en' | 'tr'; dataDir: string; hasKey: boolean; monthDollars: number; monthMessages: number; monthTokens: number; todayDollars?: number; spentSinceCredit?: number; credit?: { amount: number; since: string } | null; hasAdmin?: boolean; voice?: { engine: 'auto' | 'local' | 'openai' | 'gemini'; lang: string; size: 'base' | 'small'; resolved: 'local' | 'openai' | 'gemini' } };
export type SettingsPatch = { credit?: { amount: number; since?: string } | null; adminKey?: string; voiceEngine?: 'auto' | 'local' | 'openai' | 'gemini'; voiceLang?: string; voiceSize?: 'base' | 'small'; provider?: ProviderId; model?: string; helperModel?: string; baseUrl?: string; apiKey?: string; lang?: 'en' | 'tr' };
export type UpdateInfo = { current: string; latest?: string | null; available?: boolean; notes?: string; error?: string };
export type Att = { id: string; name: string; kind: 'pdf' | 'image' | 'docx' | 'pptx' | 'xlsx' | 'text'; mime: string; size: number; rel: string; thumb?: string | null };
export type ApiMsg = { role: 'user' | 'assistant'; content: string; attachments?: Att[] };
export type ChatReq = { id: string; system: string; relSystem?: string; messages: ApiMsg[]; demoText?: string; contextFiles?: { from: string; att: Att }[] };
export type PickReq = { title: string; query: string; items: { i: number; title: string; snippet: string }[] };
type Api = {
  loadData(): Promise<any>; saveData(d: any): Promise<boolean>;
  getSettings(): Promise<Settings>; setSettings(p: SettingsPatch): Promise<Settings>; listModels(): Promise<{ models?: string[]; error?: string }>; transcribe(samples: Float32Array): Promise<{ text?: string; engine?: string; error?: string }>;
  importOpen(): Promise<{ file?: string; items?: ImportItem[]; error?: string } | null>; importGet(ids: string[]): Promise<ImportConv[]>; split(req: { title: string; items: { i: number; role: string; text: string }[] }): Promise<{ title: string; from: number; to: number }[] | null>; brief(req: { title: string; text: string }): Promise<{ title: string; summary: string } | null>;
  chooseFolder(): Promise<Settings>; openFolder(): Promise<string>; makeBackup(): Promise<string | null>;
  send(req: ChatReq): void; stop(id: string): void; pick(req: PickReq): Promise<{ ids: number[]; cost: number | null } | null>;
  billingReport(): Promise<{ exact?: boolean; month?: number; today?: number; sinceCredit?: number | null; error?: string } | null>;
  pickFiles(): Promise<(Att | { error: string })[]>; importPaths(p: string[]): Promise<(Att | { error: string })[]>;
  exportSave(name: string, content: string): Promise<string | null>;
  checkUpdate(): Promise<UpdateInfo>; installUpdate(): Promise<{ ok?: boolean; error?: string }>; appVersion(): Promise<string>; suggest(req: { title: string; recent: string; siblings: string[] }): Promise<string | null>;
  importData(name: string, bytes: Uint8Array): Promise<Att | { error: string }>; openFile(rel: string): Promise<string>; pathForFile(f: File): string;
  on(ch: 'chat:delta' | 'chat:done' | 'chat:error' | 'update:progress' | 'voice:progress', fn: (p: any) => void): () => void;
};

function browserMock(): Api {
  const listeners: Record<string, ((p: any) => void)[]> = {};
  const emit = (ch: string, p: any) => (listeners[ch] || []).forEach((f) => f(p));
  const stopped = new Set<string>();
  const conf = (): ProviderConf => ({ model: '', helperModel: '', baseUrl: '', hasKey: false });
  let settings: Settings = { provider: 'anthropic', providerName: 'Claude', providers: { anthropic: { ...conf(), model: 'claude-sonnet-5-6' }, openai: conf(), gemini: conf(), ollama: conf(), custom: conf() }, model: 'claude-sonnet-5-6', dataDir: 'Belgeler\\Humanoid', hasKey: false, monthDollars: 0, monthMessages: 0, monthTokens: 0 };
  return {
    loadData: async () => { try { return JSON.parse(localStorage.getItem('humanoid') || 'null'); } catch { return null; } },
    saveData: async (d) => { try { localStorage.setItem('humanoid', JSON.stringify(d)); } catch {} return true; },
    getSettings: async () => settings,
    setSettings: async (p) => { settings = { ...settings, ...(p.provider ? { provider: p.provider } : {}), ...(p.model ? { model: p.model } : {}), ...(p.lang ? { lang: p.lang } : {}), ...(typeof p.apiKey === 'string' ? { hasKey: !!p.apiKey.trim() } : {}) }; return settings; },
    listModels: async () => ({ models: [] }),
    transcribe: async () => ({ error: 'Not available in the browser preview.' }),
    importOpen: async () => null, importGet: async () => [], split: async () => null, brief: async () => null, billingReport: async () => null,
    chooseFolder: async () => settings, openFolder: async () => '', makeBackup: async () => 'yedek.json',
    send: (req) => {
      const words = (req.demoText || 'Deneme modu').split(/(?<= )/);
      let i = 0;
      const t = setInterval(() => {
        if (stopped.has(req.id) || i >= words.length) { clearInterval(t); emit('chat:done', { id: req.id, demo: true }); return; }
        emit('chat:delta', { id: req.id, text: words[i++] });
      }, 30);
    },
    stop: (id) => { stopped.add(id); },
    pick: async () => null,
    pickFiles: async () => [], checkUpdate: async () => ({ current: 'dev' }), installUpdate: async () => ({ error: 'dev' }), appVersion: async () => 'dev', exportSave: async () => null, suggest: async () => null, importPaths: async () => [], openFile: async () => '', pathForFile: () => '',
    importData: async (name, bytes) => ({ id: Math.random().toString(36).slice(2), name, kind: 'image', mime: 'image/png', size: bytes.length, rel: name, thumb: null }),
    on: (ch, fn) => { (listeners[ch] ||= []).push(fn); return () => { listeners[ch] = listeners[ch].filter((f) => f !== fn); }; },
  };
}
export const api: Api = (window as any).humanoid || browserMock();
