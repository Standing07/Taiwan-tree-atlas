// 樹洞留言儲存層。
//
// 有設定 Supabase 環境變數時 → SupabaseStore（雲端共用，大家互相看得到）
// 沒設定時                  → LocalStore（只存在自己的瀏覽器，僅供本機開發）
//
// 前端只拿得到 anon public key，它本來就會出現在網頁原始碼裡，這是正常的：
// 真正的權限控制在資料庫的 RLS 規則（見 supabase/schema.sql）——
// 任何人可新增與讀取，但改不動、刪不掉別人的留言。

export interface TreeComment {
  id: string;
  treeId: string;
  nick: string;      // 暱稱，選填；空字串顯示為「路過的人」
  body: string;
  createdAt: number; // epoch ms
  reported: boolean;
}

export interface CommentStore {
  list(treeId: string): Promise<TreeComment[]>;
  add(treeId: string, nick: string, body: string): Promise<TreeComment>;
  report(commentId: string): Promise<void>;
  /** 跨所有樹的最近留言（右下角樹洞面板、路段頁彙整用） */
  recent(limit?: number): Promise<TreeComment[]>;
}

// 極簡敏感詞過濾（可再擴充）。命中則擋下。
const BANNED = ['幹你', '智障', '去死', 'fuck', 'shit'];
export function violatesPolicy(body: string): string | null {
  const t = body.trim();
  if (t.length === 0) return '留言不能空白。';
  if (t.length > 300) return '留言請控制在 300 字以內。';
  if (BANNED.some((w) => t.toLowerCase().includes(w))) return '留言含不當字詞，請修改後再送出。';
  return null;
}

const RATE_MS = 20_000; // 同一裝置每 20 秒最多一則
export function rateLimited(): number {
  const last = Number(localStorage.getItem('treehole:lastPost') || 0);
  const wait = RATE_MS - (Date.now() - last);
  return wait > 0 ? Math.ceil(wait / 1000) : 0;
}
function markPosted() {
  localStorage.setItem('treehole:lastPost', String(Date.now()));
}

// ── 本機模式（沒設定 Supabase 時的後備）──────────────────────
class LocalStore implements CommentStore {
  private key(treeId: string) { return `treehole:${treeId}`; }
  private read(treeId: string): TreeComment[] {
    try { return JSON.parse(localStorage.getItem(this.key(treeId)) || '[]'); }
    catch { return []; }
  }
  private write(treeId: string, list: TreeComment[]) {
    localStorage.setItem(this.key(treeId), JSON.stringify(list));
  }
  async list(treeId: string) {
    return this.read(treeId).filter((c) => !c.reported).sort((a, b) => b.createdAt - a.createdAt);
  }
  async add(treeId: string, nick: string, body: string) {
    const c: TreeComment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      treeId, nick: nick.trim().slice(0, 20), body: body.trim(),
      createdAt: Date.now(), reported: false,
    };
    const list = this.read(treeId);
    list.push(c);
    this.write(treeId, list);
    markPosted();
    return c;
  }
  async report(commentId: string) {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!k.startsWith('treehole:') || k === 'treehole:lastPost') continue;
      const list: TreeComment[] = JSON.parse(localStorage.getItem(k) || '[]');
      const hit = list.find((c) => c.id === commentId);
      if (hit) { hit.reported = true; localStorage.setItem(k, JSON.stringify(list)); return; }
    }
  }
  async recent(limit = 20) {
    const all: TreeComment[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!k.startsWith('treehole:') || k === 'treehole:lastPost') continue;
      try {
        const list: TreeComment[] = JSON.parse(localStorage.getItem(k) || '[]');
        for (const c of list) if (!c.reported) all.push(c);
      } catch { /* 略過壞掉的資料 */ }
    }
    return all.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  }
}

// ── 雲端模式（Supabase REST，不需額外套件）──────────────────
interface Row {
  id: number; tree_id: string; nick: string; body: string; created_at: string;
}
const toComment = (r: Row): TreeComment => ({
  id: String(r.id),
  treeId: r.tree_id,
  nick: r.nick || '',
  body: r.body,
  createdAt: Date.parse(r.created_at),
  reported: false,
});

class SupabaseStore implements CommentStore {
  constructor(private url: string, private key: string) {}

  private headers(extra: Record<string, string> = {}) {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }
  private endpoint(query: string) {
    return `${this.url}/rest/v1/tree_comments?${query}`;
  }

  async list(treeId: string) {
    const r = await fetch(
      this.endpoint(`tree_id=eq.${encodeURIComponent(treeId)}&hidden=eq.false&order=created_at.desc&limit=200`),
      { headers: this.headers() },
    );
    if (!r.ok) throw new Error(`讀取留言失敗（${r.status}）`);
    return ((await r.json()) as Row[]).map(toComment);
  }

  async add(treeId: string, nick: string, body: string) {
    const r = await fetch(this.endpoint(''), {
      method: 'POST',
      headers: this.headers({ Prefer: 'return=representation' }),
      body: JSON.stringify({ tree_id: treeId, nick: nick.trim().slice(0, 20), body: body.trim() }),
    });
    if (!r.ok) throw new Error(`留言送出失敗（${r.status}）`);
    const rows = (await r.json()) as Row[];
    markPosted();
    return toComment(rows[0]);
  }

  async report(commentId: string) {
    const r = await fetch(`${this.url}/rest/v1/rpc/report_comment`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ comment_id: Number(commentId) }),
    });
    if (!r.ok) throw new Error(`檢舉失敗（${r.status}）`);
  }

  async recent(limit = 20) {
    const r = await fetch(
      this.endpoint(`hidden=eq.false&order=created_at.desc&limit=${limit}`),
      { headers: this.headers() },
    );
    if (!r.ok) throw new Error(`讀取留言失敗（${r.status}）`);
    return ((await r.json()) as Row[]).map(toComment);
  }
}

// ── 依環境變數決定用哪一種 ───────────────────────────────────
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isCloud = Boolean(SUPABASE_URL && SUPABASE_KEY);
export const store: CommentStore = isCloud
  ? new SupabaseStore(SUPABASE_URL, SUPABASE_KEY)
  : new LocalStore();

/** 儲存狀態說明，直接顯示給使用者看，不要含糊帶過 */
export const storageNote = isCloud
  ? '留言會存到共用資料庫，所有人都看得到。請友善。'
  : '目前是本機示範模式：留言只存在你自己的瀏覽器，別人看不到。';

export async function recentComments(limit = 20): Promise<TreeComment[]> {
  try { return await store.recent(limit); }
  catch { return []; }
}

export function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return '剛剛';
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
  return new Date(ts).toLocaleDateString('zh-TW');
}
