import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { findTreeById } from '../lib/data';
import { normalizeRoad } from '../lib/roads';
import { speciesColorCss } from '../lib/species';
import { store, violatesPolicy, rateLimited, timeAgo, storageNote, type TreeComment } from '../lib/comments';
import type { Tree } from '../types';

export default function TreePage() {
  const { id = '' } = useParams();
  const [tree, setTree] = useState<Tree | null>(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<TreeComment[]>([]);
  const [nick, setNick] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    findTreeById(id).then((t) => { setTree(t); setLoading(false); });
    // 留言讀取失敗不該讓整頁壞掉：樹的資料照常顯示，只在樹洞區塊說明狀況
    store.list(id)
      .then((c) => { setComments(c); setLoadErr(null); })
      .catch(() => setLoadErr('目前連不上留言資料庫，稍後再試。'));
  }, [id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const policy = violatesPolicy(body);
    if (policy) { setErr(policy); return; }
    const wait = rateLimited();
    if (wait > 0) { setErr(`留言太頻繁了，請 ${wait} 秒後再試。`); return; }
    setSending(true);
    try {
      await store.add(id, nick, body);
      setBody('');
      setComments(await store.list(id));
      setLoadErr(null);
    } catch {
      setErr('留言沒有送出去（連不上資料庫），請稍後再試。');
    } finally {
      setSending(false);
    }
  }

  async function report(commentId: string) {
    if (!confirm('檢舉這則留言？累積多次檢舉會自動隱藏，交由管理複查。')) return;
    try {
      await store.report(commentId);
      setComments(await store.list(id));
    } catch {
      setErr('檢舉沒有送出去，請稍後再試。');
    }
  }

  if (loading) return <Centered>正在找這棵樹…</Centered>;
  if (!tree) return (
    <Centered>
      <div className="text-center">
        <div className="text-gray-600 mb-3">找不到這棵樹（編號 {id}）。</div>
        <Link to="/" className="text-leaf hover:underline">← 回地圖</Link>
      </div>
    </Centered>
  );

  const gmaps = `https://www.google.com/maps/search/?api=1&query=${tree.lat},${tree.lon}`;

  return (
    <div className="min-h-full bg-stone-50">
      <div className="h-2" style={{ background: speciesColorCss(tree.species) }} />
      <div className="max-w-xl mx-auto px-4 py-5">
        <Link to="/" className="text-sm text-leaf hover:underline">← 回地圖</Link>

        <div className="mt-3 bg-white rounded-2xl shadow-sm p-5">
          <h1 className="text-2xl font-bold text-canopy">{tree.species || '未鑑定樹種'}</h1>
          <div className="text-gray-500 mt-0.5">{[tree.cityName, tree.district, tree.road].filter(Boolean).join(' ')}</div>
          {normalizeRoad(tree.road) && (
            <Link
              to={`/road/${tree.cityKey}/${encodeURIComponent(normalizeRoad(tree.road))}`}
              className="inline-block mt-1.5 text-sm text-leaf hover:underline"
            >
              看整條 {normalizeRoad(tree.road)} →
            </Link>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <Fact label="樹高" value={tree.height != null ? `${tree.height} m` : '—'} />
            <Fact label="胸徑" value={tree.dbh != null ? `${tree.dbh} cm` : '—'} />
            <Fact label="編號" value={tree.id.split('-').slice(1).join('-')} small />
          </div>
          <a href={gmaps} target="_blank" rel="noreferrer"
             className="mt-4 inline-block text-sm border border-gray-300 rounded-xl px-4 py-2 text-gray-700 hover:bg-gray-50">
            在 Google Maps 開啟這棵樹的位置
          </a>
        </div>

        {/* 樹洞 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-canopy">🌳 這棵樹的樹洞</h2>
            <span className="text-xs text-gray-400">{comments.length} 則悄悄話</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            把想說的話留給這棵樹。{storageNote}
          </p>

          <form onSubmit={submit} className="mt-3">
            <input
              value={nick} onChange={(e) => setNick(e.target.value)}
              placeholder="暱稱（選填，預設「路過的人」）"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
            <textarea
              value={body} onChange={(e) => setBody(e.target.value)}
              placeholder="想對這棵樹說的話…"
              rows={3}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
            {err && <div className="text-sm text-red-500 mt-1">{err}</div>}
            <div className="flex justify-between items-center mt-2">
              <span className="text-xs text-gray-400">{body.length}/300</span>
              <button
                type="submit" disabled={sending}
                className="bg-canopy text-white rounded-xl px-5 py-2 text-sm font-medium hover:bg-leaf transition disabled:opacity-50"
              >
                {sending ? '送出中…' : '留給這棵樹'}
              </button>
            </div>
          </form>

          <div className="mt-5 space-y-3">
            {loadErr && (
              <div className="text-center text-sm text-amber-700 bg-amber-50 rounded-lg py-3 px-3">{loadErr}</div>
            )}
            {!loadErr && comments.length === 0 && (
              <div className="text-center text-sm text-gray-400 py-6">還沒有人對這棵樹說話，當第一個吧。</div>
            )}
            {comments.map((c) => (
              <div key={c.id} className="border border-gray-100 rounded-xl p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">{c.nick || '路過的人'}</span>
                  <span className="text-xs text-gray-400">{timeAgo(c.createdAt)}</span>
                </div>
                <div className="text-sm text-gray-800 mt-1 whitespace-pre-wrap break-words">{c.body}</div>
                <button onClick={() => report(c.id)} className="mt-1.5 text-[11px] text-gray-400 hover:text-red-500">檢舉</button>
              </div>
            ))}
          </div>

        </div>
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="min-h-full flex items-center justify-center text-gray-500 p-8">{children}</div>;
}

function Fact({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="bg-stone-50 rounded-lg px-3 py-2">
      <div className="text-[11px] text-gray-400">{label}</div>
      <div className={`font-semibold text-gray-800 ${small ? 'text-xs break-all' : ''}`}>{value}</div>
    </div>
  );
}
