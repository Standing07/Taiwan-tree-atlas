import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { recentComments, timeAgo, type TreeComment } from '../lib/comments';

// 樹洞面板：固定在右下角。
// 左邊是「資料」（找樹、篩選、來源），右邊是「心情」（樹洞悄悄話），兩件事分開放。
export default function TreeHolePanel({ hidden, hideOnMobile }: { hidden?: boolean; hideOnMobile?: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TreeComment[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // 開啟時抓最新留言；同時記筆數，收起來也看得到「這裡有人說話」
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    recentComments(30).then((list) => {
      setItems(list);
      setCount(list.length);
      setLoading(false);
    });
  }, [open]);

  // 進站先問一次筆數（雲端模式才有意義，失敗就當 0）
  useEffect(() => { recentComments(99).then((l) => setCount(l.length)); }, []);

  if (hidden) return null;

  return (
    <div className={`absolute right-3 bottom-[212px] sm:bottom-[156px] z-20 w-72 max-w-[calc(100%-1.5rem)] flex-col items-end pointer-events-none [&>*]:pointer-events-auto ${hideOnMobile ? 'hidden sm:flex' : 'flex'}`}>
      {open && (
        <div className="mb-2 w-full bg-white/95 backdrop-blur rounded-2xl shadow-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-gray-100">
            <div className="text-sm font-semibold text-canopy">最近的樹洞</div>
            <div className="text-[11px] text-gray-400">大家留給樹的話</div>
          </div>
          <div className="max-h-[28vh] sm:max-h-[40vh] overflow-y-auto thin-scroll px-3 py-2 flex flex-col gap-2">
            {loading && <div className="text-xs text-gray-400 py-6">載入中…</div>}
            {!loading && items.length === 0 && (
              <div className="text-xs text-gray-400 py-6 leading-relaxed">
                還沒有人留言。<br />點地圖上任一棵樹，就能對它說說話。
              </div>
            )}
            {items.map((c) => (
              <Link
                key={c.id}
                to={`/tree/${encodeURIComponent(c.treeId)}`}
                className="block rounded-xl border border-gray-100 px-3 py-2 hover:bg-stone-50 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-700">{c.nick || '路過的人'}</span>
                  <span className="text-[10px] text-gray-400">{timeAgo(c.createdAt)}</span>
                </div>
                <div className="text-[13px] text-gray-800 mt-0.5 line-clamp-2 break-words">{c.body}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        className="bg-white/95 backdrop-blur rounded-full shadow-lg px-4 py-2.5 text-sm font-semibold text-canopy hover:bg-white transition flex items-center gap-2"
      >
        樹洞
        {count > 0 && (
          <span className="text-[11px] bg-canopy text-white rounded-full px-1.5 py-0.5 leading-none">{count}</span>
        )}
        <span className="text-gray-400 text-xs">{open ? '▾' : '▴'}</span>
      </button>
    </div>
  );
}
