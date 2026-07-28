import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadCity, loadMeta, loadFreeway, type FreewayData } from '../lib/data';
import { roadStats, type RoadStat } from '../lib/roads';
import { speciesColorCss } from '../lib/species';
import { MONTH_LABEL } from '../lib/phenology';
import type { CityData, Meta } from '../types';

// 路線模式：把「一條路」串成「一段旅程」。
// 市區：依序加入幾條路，看整條通勤路線一年的樣子。
// 國道：選一條國道與起訖里程，看沿途會依序經過哪些花。
//
// 為什麼不是輸入起點終點自動規劃路線：那需要外部路徑規劃服務（要金鑰、
// 會把使用者位置送出去）。這裡改成「自己挑路」，資料全部留在本機，也更貼近
// 通勤族的實際心智——你本來就知道自己走哪幾條路。

const SAVE_KEY = 'tree-atlas:my-route';

export default function RoutePage() {
  const [tab, setTab] = useState<'city' | 'freeway'>('city');
  return (
    <div className="min-h-full bg-stone-50">
      <div className="h-2 bg-canopy" />
      <div className="max-w-2xl mx-auto px-4 py-5">
        <Link to="/" className="text-sm text-leaf hover:underline">← 回地圖</Link>
        <h1 className="text-2xl font-bold text-canopy mt-3">我的路線</h1>
        <p className="text-sm text-gray-500 mt-1">
          把你每天會經過的路串起來，看看這條路線一年之中什麼時候最好看。
        </p>

        <div className="mt-4 inline-flex bg-white rounded-xl shadow-sm overflow-hidden">
          <button onClick={() => setTab('city')} className={`px-4 py-2 text-sm font-medium ${tab === 'city' ? 'bg-canopy text-white' : 'text-gray-700'}`}>🏙 市區道路</button>
          <button onClick={() => setTab('freeway')} className={`px-4 py-2 text-sm font-medium ${tab === 'freeway' ? 'bg-bark text-white' : 'text-gray-700'}`}>🛣 國道</button>
        </div>

        {tab === 'city' ? <CityRoute /> : <FreewayRoute />}
      </div>
    </div>
  );
}

// ── 市區：挑幾條路組成路線 ────────────────────────────────
function CityRoute() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [cityKey, setCityKey] = useState('taipei');
  const [city, setCity] = useState<CityData | null>(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => { loadMeta().then(setMeta); }, []);
  useEffect(() => {
    loadCity(cityKey).then(setCity);
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (saved && saved.cityKey === cityKey) setPicked(saved.roads || []);
      else setPicked([]);
    } catch { setPicked([]); }
  }, [cityKey]);

  const roads = useMemo(() => (city ? roadStats(city) : []), [city]);
  const matches = useMemo(() => {
    const t = q.trim();
    if (!t) return roads.slice(0, 12);
    return roads.filter((r) => r.road.includes(t)).slice(0, 20);
  }, [roads, q]);

  const chosen = useMemo(
    () => picked.map((n) => roads.find((r) => r.road === n)).filter(Boolean) as RoadStat[],
    [picked, roads],
  );

  const total = chosen.reduce((s, r) => s + r.count, 0);
  const monthly = useMemo(() => {
    const out = new Array(13).fill(0);
    for (const r of chosen) for (let m = 1; m <= 12; m++) out[m] += r.monthly[m];
    return out;
  }, [chosen]);
  const maxM = Math.max(1, ...monthly.slice(1));

  const speciesTotal = useMemo(() => {
    const acc = new Map<string, number>();
    for (const r of chosen) for (const [n, c] of r.species) acc.set(n, (acc.get(n) || 0) + c);
    return [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [chosen]);

  function add(road: string) {
    if (picked.includes(road)) return;
    const next = [...picked, road];
    setPicked(next);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ cityKey, roads: next }));
  }
  function remove(road: string) {
    const next = picked.filter((r) => r !== road);
    setPicked(next);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ cityKey, roads: next }));
  }

  return (
    <div className="mt-4">
      <div className="bg-white rounded-2xl shadow-sm p-5">
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={cityKey}
            onChange={(e) => setCityKey(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          >
            {meta?.cities.map((c) => <option key={c.key} value={c.key}>{c.city}</option>)}
          </select>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜尋路名，例如：敦化"
            className="flex-1 min-w-[10rem] border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {matches.map((r) => (
            <button
              key={r.road}
              onClick={() => add(r.road)}
              disabled={picked.includes(r.road)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] border transition ${
                picked.includes(r.road) ? 'border-canopy bg-canopy/10 text-canopy' : 'border-gray-200 hover:bg-stone-50'
              }`}
            >
              {r.road}<span className="text-gray-400">{r.count}</span>
            </button>
          ))}
          {matches.length === 0 && <span className="text-xs text-gray-400 py-2">找不到這條路。</span>}
        </div>
      </div>

      {chosen.length === 0 ? (
        <div className="mt-5 bg-white rounded-2xl shadow-sm p-8 text-center text-sm text-gray-400">
          還沒有選路。上面點幾條你每天會經過的路，就會出現這條路線的一年。
        </div>
      ) : (
        <>
          <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
            <h2 className="text-lg font-bold text-canopy">路線：{chosen.length} 條路・{total.toLocaleString()} 棵樹</h2>
            <div className="mt-3 flex flex-col gap-2">
              {chosen.map((r, i) => (
                <div key={r.road} className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-stone-100 text-[11px] flex items-center justify-center text-gray-500">{i + 1}</span>
                  <Link to={`/road/${r.road ? encodeURIComponent(cityKey) : ''}/${encodeURIComponent(r.road)}`} className="text-sm text-gray-800 hover:text-leaf flex-1">
                    {r.road}
                  </Link>
                  <span className="text-xs text-gray-400">{r.count} 棵・{r.species[0]?.[0] || '—'}</span>
                  <button onClick={() => remove(r.road)} className="text-gray-300 hover:text-red-500 text-sm px-1">×</button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
            <h2 className="text-lg font-bold text-canopy">這條路線的一年</h2>
            <p className="text-xs text-gray-500 mt-1">
              每月會開花／變色的樹（<b>常年花期</b>，實際花期可能因天氣狀況而改變）
            </p>
            <div className="mt-4 flex items-end gap-1 h-28">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <div key={m} className="flex-1 h-full flex flex-col items-center gap-1" title={`${MONTH_LABEL[m]}：${monthly[m].toLocaleString()} 棵`}>
                  <div className="w-full flex-1 bg-stone-100 rounded-t relative">
                    <div className="absolute bottom-0 left-0 right-0 bg-canopy/80 rounded-t" style={{ height: `${Math.round((monthly[m] / maxM) * 100)}%` }} />
                  </div>
                  <span className="text-[10px] text-gray-400">{m}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs text-gray-500">
              最好看：{monthly.slice(1).some((v) => v > 0)
                ? MONTH_LABEL[monthly.indexOf(Math.max(...monthly.slice(1)))]
                : '這條路線的樹種尚無花期資料'}
            </div>
          </div>

          <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
            <h2 className="text-lg font-bold text-canopy">沿路會看到什麼</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {speciesTotal.map(([n, c]) => (
                <span key={n} className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2.5 py-1 text-[12px]">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: speciesColorCss(n) }} />
                  {n}<span className="text-gray-400">{c}</span>
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── 國道：選一段里程，看沿途依序經過哪些花 ──────────────────
function FreewayRoute() {
  const [data, setData] = useState<FreewayData | null>(null);
  const [fw, setFw] = useState('國道1號');
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(400);
  const [dir, setDir] = useState<'all' | 'N' | 'S'>('all');
  const [month, setMonth] = useState(0); // 0 = 全年

  useEffect(() => { loadFreeway().then(setData); }, []);

  const options = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.corridor.features.map((f) => f.properties?.freeway as string))].sort();
  }, [data]);

  const segs = useMemo(() => {
    if (!data) return [];
    const lo = Math.min(from, to), hi = Math.max(from, to);
    return data.corridor.features
      .map((f) => f.properties as Record<string, unknown>)
      .filter((p) => p.freeway === fw)
      .filter((p) => Number(p.k2) >= lo && Number(p.k1) <= hi)
      .filter((p) => dir === 'all' || p.dir === dir || p.dir === 'both' || p.dir === 'unknown')
      .filter((p) => month === 0 || (p.months as number[]).includes(month))
      .sort((a, b) => Number(a.k1) - Number(b.k1));
  }, [data, fw, from, to, dir, month]);

  return (
    <div className="mt-4">
      <div className="bg-white rounded-2xl shadow-sm p-5">
        <div className="flex flex-wrap items-center gap-2">
          <select value={fw} onChange={(e) => setFw(e.target.value)} className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <div className="flex items-center gap-1 text-sm">
            <input type="number" value={from} onChange={(e) => setFrom(Number(e.target.value))} className="w-20 border border-gray-200 rounded-lg px-2 py-2" />
            <span className="text-gray-400">K →</span>
            <input type="number" value={to} onChange={(e) => setTo(Number(e.target.value))} className="w-20 border border-gray-200 rounded-lg px-2 py-2" />
            <span className="text-gray-400">K</span>
          </div>
          <select value={dir} onChange={(e) => setDir(e.target.value as 'all' | 'N' | 'S')} className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
            <option value="all">不分方向</option>
            <option value="N">北上</option>
            <option value="S">南下</option>
          </select>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
            <option value={0}>全年</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{MONTH_LABEL[m]}</option>)}
          </select>
        </div>
        <div className="mt-2 text-[11px] text-gray-400">
          依里程排序，就是你開過去會依序看到的順序。
        </div>
      </div>

      <div className="mt-5 bg-white rounded-2xl shadow-sm p-5">
        <h2 className="text-lg font-bold text-canopy">
          {fw} {Math.min(from, to)}K → {Math.max(from, to)}K
          <span className="text-sm font-normal text-gray-400 ml-2">{segs.length} 段</span>
        </h2>
        {segs.length === 0 ? (
          <div className="text-sm text-gray-400 py-6 text-center">這個區間沒有記錄到的花況，換個里程或月份試試。</div>
        ) : (
          <div className="mt-4 relative pl-6">
            <div className="absolute left-2 top-2 bottom-2 w-0.5 bg-stone-200" />
            {segs.map((p, i) => (
              <div key={i} className="relative mb-4">
                <span className="absolute -left-[1.15rem] top-1.5 w-3 h-3 rounded-full border-2 border-white" style={{ background: String(p.hex) }} />
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-gray-800">{String(p.species)}</span>
                  <span className="text-[11px] text-gray-500">{String(p.km)}</span>
                  <span className="text-[11px] rounded-full px-1.5 py-0.5 bg-stone-100 text-gray-500">
                    {p.dir === 'N' ? '⬆ 北上' : p.dir === 'S' ? '⬇ 南下' : p.dir === 'both' ? '⬍ 雙向' : '• 未標示方向'}
                  </span>
                </div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  {String(p.color)}・{(p.months as number[]).map((m) => `${m}月`).join('、')}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 text-[10px] text-gray-400 leading-tight border-t border-gray-100 pt-2">
          資料：交通部高速公路局「高速公路四季景觀」（開放資料）與「國道之美」四季花況頁。
          方向依原始文字判讀，官方未標示者標為「未標示方向」；花期為常年花期，實際花期可能因天氣狀況而改變。
        </div>
      </div>
    </div>
  );
}
