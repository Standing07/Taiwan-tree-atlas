import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { loadCity } from '../lib/data';
import { findRoad, treesOnRoad, treeIdsOnRoad, roadHoleId, bestMonths, type RoadStat } from '../lib/roads';
import { speciesColorCss } from '../lib/species';
import { phenoFor, phenoHex, MONTH_LABEL } from '../lib/phenology';
import { store, violatesPolicy, rateLimited, timeAgo, recentComments, storageNote, type TreeComment } from '../lib/comments';
import type { CityData, Tree } from '../types';

export default function RoadPage() {
  const { cityKey = '', road: roadRaw = '' } = useParams();
  const road = decodeURIComponent(roadRaw);
  const [city, setCity] = useState<CityData | null>(null);
  const [stat, setStat] = useState<RoadStat | null>(null);
  const [trees, setTrees] = useState<Tree[]>([]);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<TreeComment[]>([]);
  const [nick, setNick] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const holeId = roadHoleId(cityKey, road);

  useEffect(() => {
    setLoading(true);
    loadCity(cityKey).then((c) => {
      setCity(c);
      setStat(findRoad(c, road));
      setTrees(treesOnRoad(c, road, 200));
      setLoading(false);
      refresh(c);
    }).catch(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey, road]);

  // 這條路的留言 = 留給整條路的 + 留給路上任何一棵樹的
  async function refresh(c: CityData) {
    try {
      const ids = treeIdsOnRoad(c, road);
      const [roadMsgs, recent] = await Promise.all([store.list(holeId), recentComments(999)]);
      const onThisRoad = recent.filter((m) => ids.has(m.treeId));
      setComments([...roadMsgs, ...onThisRoad].sort((a, b) => b.createdAt - a.createdAt));
    } catch {
      setErr('目前連不上留言資料庫，稍後再試。');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const p = violatesPolicy(body);
    if (p) { setErr(p); return; }
    const wait = rateLimited();
    if (wait > 0) { setErr(`留言太頻繁了，請 ${wait} 秒後再試。`); return; }
    try {
      await store.add(holeId, nick, body);
      setBody('');
      if (city) refresh(city);
    } catch {
      setErr('留言沒有送出去（連不上資料庫），請稍後再試。');
    }
  }

  const peak = useMemo(() => (stat ? bestMonths(stat.monthly) : []), [stat]);
  const maxMonthly = useMemo(() => (stat ? Math.max(1, ...stat.monthly.slice(1)) : 1), [stat]);

  if (loading) return <Centered>正在走過這條路…</Centered>;
  if (!stat) return (
    <Centered>
      <div>
        <div className="text-gray-600 mb-3">找不到「{road}」這條路。</div>
        <Link to="/" className="text-leaf hover:underline">← 回地圖</Link>
      </div>
    </Centered>
  );

  const topSpecies = stat.species.slice(0, 8);
  const mainColor = speciesColorCss(stat.species[0]?.[0] || null);

  return (
    <div className="min-h-full bg-stone-50">
      <div className="h-2" style={{ background: mainColor }} />
      <div className="max-w-2xl mx-auto px-4 py-5">
        <Link to="/" className="text-sm text-leaf hover:underline">← 回地圖</Link>

        {/* 這條路的身分 */}
        <div className="mt-3 bg-white rounded-2xl shadow-sm p-5">
          <h1 className="text-2xl font-bold text-canopy">{stat.road}</h1>
          <div className="text-gray-500 mt-0.5">
            {city?.city}{stat.districts.length ? ` ・ ${stat.districts.join('、')}` : ''}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <Fact label="這條路的樹" value={`${stat.count.toLocaleString()} 棵`} />
            <Fact label="樹種數" value={`${stat.species.length} 種`} />
            <Fact label="最好看的月份" value={peak.length ? peak.map((m) => MONTH_LABEL[m]).join('、') : '—'} />
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${stat.lat},${stat.lon}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-block text-sm border border-gray-300 rounded-xl px-4 py-2 text-gray-700 hover:bg-gray-50"
          >
            在 Google Maps 開啟這條路
          </a>
        </div>

        {/* 一年的樣子 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
          <h2 className="text-lg font-bold text-canopy">這條路的一年</h2>
          <p className="text-xs text-gray-500 mt-1">
            每個月會開花或變色的樹有多少棵（依<b>常年花期</b>推算，實際花期可能因天氣狀況而改變）
          </p>
          <div className="mt-4 flex items-end gap-1 h-28">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const v = stat.monthly[m];
              const h = Math.round((v / maxMonthly) * 100);
              return (
                <div key={m} className="flex-1 h-full flex flex-col items-center gap-1" title={`${MONTH_LABEL[m]}：${v.toLocaleString()} 棵`}>
                  <div className="w-full flex-1 bg-stone-100 rounded-t relative">
                    <div
                      className="absolute bottom-0 left-0 right-0 rounded-t transition-all"
                      style={{ height: `${h}%`, background: v ? mainColor : 'transparent', opacity: 0.85 }}
                    />
                  </div>
                  <span className="text-[10px] text-gray-400">{m}</span>
                </div>
              );
            })}
          </div>
          {stat.monthly.slice(1).every((v) => v === 0) && (
            <div className="text-xs text-gray-400 mt-2">這條路的樹種目前沒有收錄花期資料。</div>
          )}
        </div>

        {/* 樹種組成 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
          <h2 className="text-lg font-bold text-canopy">這條路種了什麼</h2>
          <div className="mt-3 flex flex-col gap-2">
            {topSpecies.map(([name, n]) => {
              const e = phenoFor(name);
              const pct = Math.round((n / stat.count) * 100);
              return (
                <div key={name}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: e ? phenoHex(e, e.months[0] || 1) : speciesColorCss(name) }} />
                    <span className="text-gray-800 flex-1">{name}</span>
                    {e && (
                      <span className="text-[11px] text-gray-400">
                        {e.kind === 'foliage' ? '看葉 ' : '看花 '}{e.months.map((m) => `${m}月`).join('・')}
                        {e.foliage && `，看葉 ${e.foliage.months.map((m) => `${m}月`).join('・')}`}
                      </span>
                    )}
                    <span className="text-gray-500 text-xs w-16 text-right">{n} 棵 {pct}%</span>
                  </div>
                  <div className="h-1.5 bg-stone-100 rounded mt-1 overflow-hidden">
                    <div className="h-full rounded" style={{ width: `${pct}%`, background: speciesColorCss(name), opacity: 0.7 }} />
                  </div>
                </div>
              );
            })}
          </div>
          {stat.species.length > 8 && (
            <div className="text-[11px] text-gray-400 mt-2">還有 {stat.species.length - 8} 種較少數的樹種。</div>
          )}
        </div>

        {/* 這條路的樹洞 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-canopy">這條路的樹洞</h2>
            <span className="text-xs text-gray-400">{comments.length} 則</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            留給整條路的話，和留給路上每一棵樹的話，都會出現在這裡。{storageNote}
          </p>
          <form onSubmit={submit} className="mt-3">
            <input
              value={nick} onChange={(e) => setNick(e.target.value)}
              placeholder="暱稱（選填）"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
            <textarea
              value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={`想對${stat.road}說的話…`}
              rows={3}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
            {err && <div className="text-sm text-red-500 mt-1">{err}</div>}
            <div className="flex justify-end mt-2">
              <button type="submit" className="bg-canopy text-white rounded-xl px-5 py-2 text-sm font-medium hover:bg-leaf transition">
                留給這條路
              </button>
            </div>
          </form>
          <div className="mt-4 space-y-3">
            {comments.length === 0 && (
              <div className="text-sm text-gray-400 py-5">還沒有人對這條路說話。</div>
            )}
            {comments.map((c) => (
              <div key={c.id} className="border border-gray-100 rounded-xl p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">{c.nick || '路過的人'}</span>
                  <span className="text-xs text-gray-400">{timeAgo(c.createdAt)}</span>
                </div>
                <div className="text-sm text-gray-800 mt-1 whitespace-pre-wrap break-words">{c.body}</div>
                {c.treeId !== holeId && (
                  <Link to={`/tree/${encodeURIComponent(c.treeId)}`} className="text-[11px] text-leaf hover:underline mt-1 inline-block">
                    ↳ 留給這條路上的某一棵樹
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 路上的樹 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
          <h2 className="text-lg font-bold text-canopy">路上的樹</h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {trees.map((t) => (
              <Link
                key={t.id}
                to={`/tree/${encodeURIComponent(t.id)}`}
                className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2 py-1 text-[12px] hover:bg-stone-50"
              >
                <span className="w-2 h-2 rounded-full" style={{ background: speciesColorCss(t.species) }} />
                {t.species || '未鑑定'}
                {t.height != null && <span className="text-gray-400">{t.height}m</span>}
              </Link>
            ))}
          </div>
          {stat.count > trees.length && (
            <div className="text-[11px] text-gray-400 mt-2">顯示前 {trees.length} 棵，這條路共 {stat.count.toLocaleString()} 棵。</div>
          )}
        </div>

        <div className="mt-5 text-[11px] text-gray-400 leading-tight">
          資料：{city?.source}（{city?.sourceYear}）・{city?.license}
        </div>
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="min-h-full flex items-center justify-center text-gray-500 p-8">{children}</div>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-stone-50 rounded-lg px-3 py-2">
      <div className="text-[11px] text-gray-400">{label}</div>
      <div className="font-semibold text-gray-800 text-sm">{value}</div>
    </div>
  );
}
