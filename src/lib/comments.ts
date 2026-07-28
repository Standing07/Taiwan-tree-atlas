// 樹洞留言儲存層。目前用瀏覽器 localStorage（本機示範、重整後仍在）；
// 上線時把 LocalStore 換成 SupabaseStore 即可，介面不變。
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
    localStorage.setItem('treehole:lastPost', String(Date.now()));
    return c;
  }
  async report(commentId: string) {
    // 掃全部樹的留言把該則標記檢舉（示範用；上線由後端處理）
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!k.startsWith('treehole:') || k === 'treehole:lastPost') continue;
      const list: TreeComment[] = JSON.parse(localStorage.getItem(k) || '[]');
      const hit = list.find((c) => c.id === commentId);
      if (hit) { hit.reported = true; localStorage.setItem(k, JSON.stringify(list)); return; }
    }
  }
}

export const store: CommentStore = new LocalStore();

/** 跨所有樹的最近留言（給右下角樹洞面板用） */
export function recentComments(limit = 20): TreeComment[] {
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

export function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return '剛剛';
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
  return new Date(ts).toLocaleDateString('zh-TW');
}
