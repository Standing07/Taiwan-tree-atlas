import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import MapView from '../components/MapView';
import TreeCard from '../components/TreeCard';
import TreeHolePanel from '../components/TreeHolePanel';
import { loadCity, loadMeta, loadFreeway, treeAt, type FreewayData } from '../lib/data';
import { buildPoints, seasonSpeciesInCity, type FilterState } from '../lib/points';
import { roadStats } from '../lib/roads';
import { speciesColorCss } from '../lib/species';
import { phenoFor, phenoAt, MONTH_LABEL } from '../lib/phenology';
import { treesToKml, downloadKml, KML_LIMIT } from '../lib/kml';
import type { CityData, Meta, Tree } from '../types';

const CITY_KEYS = ['taipei', 'taichung', 'chiayi'];
const CURRENT_MONTH = new Date().getMonth() + 1;

export default function Home() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [cityKey, setCityKey] = useState('taipei');
  const [city, setCity] = useState<CityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'2d' | '3d'>('2d');
  const [selected, setSelected] = useState<Tree | null>(null);
  const [flyTo, setFlyTo] = useState<{ center: [number, number]; zoom: number } | null>(null);
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 640); // 手機先收合，讓人先看到地圖
  const [seasonOn, setSeasonOn] = useState(false);
  const [seasonMonth, setSeasonMonth] = useState(CURRENT_MONTH);
  // 場景模式：一般人不是在平面道路上，就是在高速公路上，先選這個再選細節
  const [scene, setScene] = useState<'city' | 'freeway'>('city');
  const [fwPick, setFwPick] = useState<string>('all');   // 'all' | 國道1號…
  const [dirPick, setDirPick] = useState<'all' | 'N' | 'S'>('all');
  const [freeway, setFreeway] = useState<FreewayData | null>(null);
  const [corridorPick, setCorridorPick] = useState<Record<string, unknown> | null>(null);
  const freewayOn = scene === 'freeway';

  const [filter, setFilter] = useState<FilterState>({ species: new Set(), district: null, search: '', seasonMonth: null });

  useEffect(() => { loadMeta().then(setMeta); }, []);

  // 花季模式開關／月份變動 → 同步進篩選條件（buildPoints 據此決定顏色與要畫哪些樹）
  useEffect(() => {
    setFilter((f) => ({
      ...f,
      seasonMonth: seasonOn ? seasonMonth : null,
      // 先前點選的樹種這個月沒花的話就取消選取，否則地圖會一棵都不剩
      species: seasonOn ? new Set([...f.species].filter((s) => phenoAt(phenoFor(s), seasonMonth))) : f.species,
    }));
  }, [seasonOn, seasonMonth]);

  useEffect(() => {
    setLoading(true);
    setSelected(null);
    loadCity(cityKey).then((c) => {
      setCity(c);
      setFilter({ species: new Set(), district: null, search: '', seasonMonth: seasonOn ? seasonMonth : null });
      setFlyTo({ center: c.center, zoom: c.zoom });
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey]);

  const { points, indices } = useMemo(
    () => (city ? buildPoints(city, filter) : { points: [], indices: [] }),
    [city, filter],
  );

  // 前 12 大樹種（給一般模式的圖例與快篩）
  const [showAllSpecies, setShowAllSpecies] = useState(false);

  const topSpecies = useMemo(() => {
    if (!city) return [];
    const count = new Map<string, number>();
    for (const s of city.cols.sp) if (s >= 0) {
      const name = city.speciesList[s];
      count.set(name, (count.get(name) || 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [city]);

  // 這個城市樹最多的幾條路
  const topRoads = useMemo(() => (city ? roadStats(city).slice(0, 8) : []), [city]);

  // 花季模式：這個月、這個城市會開花/變色的樹種
  const seasonList = useMemo(
    () => (city && seasonOn ? seasonSpeciesInCity(city, seasonMonth) : []),
    [city, seasonOn, seasonMonth],
  );

  // 國道花廊：第一次開啟才載入資料
  useEffect(() => {
    if (freewayOn && !freeway) loadFreeway().then(setFreeway).catch(() => {});
    if (!freewayOn) setCorridorPick(null);
  }, [freewayOn, freeway]);

  // 國道花廊：依「國道別」「行車方向」「花季月份」三層篩選
  const corridorFC = useMemo(() => {
    if (!freewayOn || !freeway) return null;
    const feats = freeway.corridor.features.filter((f) => {
      const p = f.properties || {};
      if (fwPick !== 'all' && p.freeway !== fwPick) return false;
      // 選了方向時，「雙向」與「未標示方向」仍保留（那些路段兩邊都可能看到）
      if (dirPick !== 'all' && p.dir !== dirPick && p.dir !== 'both' && p.dir !== 'unknown') return false;
      if (seasonOn) {
        const m = (p.months || []) as number[];
        if (!m.includes(seasonMonth)) return false;
      }
      return true;
    });
    return { type: 'FeatureCollection', features: feats } as GeoJSON.FeatureCollection;
  }, [freewayOn, freeway, seasonOn, seasonMonth, fwPick, dirPick]);

  const corridorPtFC = useMemo(() => {
    if (!freewayOn || !freeway) return null;
    const hexOf = new Map(freeway.entries.map((e) => [e.species, e]));
    const feats = freeway.surveyPoints
      .filter((p) => {
        if (!seasonOn) return true;
        const e = hexOf.get(p.species);
        return e ? e.months.includes(seasonMonth) : false;
      })
      .map((p) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
        properties: {
          species: p.species,
          freeway: p.freewayLabel || p.freeway,
          km: p.km != null ? `約 ${p.km}K` : '',
          offset: p.offset ?? null,
          place: [p.county, p.city].filter(Boolean).join(''),
          color: p.color || '',
          hex: hexOf.get(p.species)?.hex || '#6f8240',
          kind: 'survey',
        },
      }));
    return { type: 'FeatureCollection', features: feats } as GeoJSON.FeatureCollection;
  }, [freewayOn, freeway, seasonOn, seasonMonth]);

  // 國道花廊清單（配合國道別與月份）
  const freewayList = useMemo(() => {
    if (!freeway) return [];
    return freeway.entries
      .filter((e) => (seasonOn ? e.months.includes(seasonMonth) : true))
      .filter((e) => (fwPick === 'all' ? true : (e.freeways || []).includes(fwPick)))
      .sort((a, b) => a.months[0] - b.months[0]);
  }, [freeway, seasonOn, seasonMonth, fwPick]);

  // 有哪些國道可選（由資料本身決定，不寫死）
  const freewayOptions = useMemo(() => {
    if (!freeway) return [];
    const s = new Set<string>();
    for (const f of freeway.corridor.features) {
      const n = f.properties?.freeway as string | undefined;
      if (n) s.add(n);
    }
    return [...s].sort();
  }, [freeway]);

  function toggleSpecies(name: string) {
    setFilter((f) => {
      const s = new Set(f.species);
      s.has(name) ? s.delete(name) : s.add(name);
      return { ...f, species: s };
    });
  }

  function exportKml() {
    if (!city) return;
    const trees: Tree[] = indices.map((i) => treeAt(city, i));
    const { kml, truncated } = treesToKml(trees, `${city.city}行道樹（篩選結果）`);
    downloadKml(kml, `${city.key}-trees.kml`);
    if (truncated) {
      alert(`Google My Maps 每圖層上限 ${KML_LIMIT} 點。目前篩選有 ${trees.length} 棵，已匯出前 ${KML_LIMIT} 棵。可再縮小樹種或行政區範圍後重匯。`);
    }
  }

  const pendingCities = meta?.pending || [];

  return (
    <div className="relative h-full w-full overflow-hidden">
      {city && (
        <MapView
          points={scene === 'freeway' ? [] : points}
          mode={mode}
          center={city.center}
          zoom={city.zoom}
          flyTo={flyTo}
          onSelectTree={(i) => { setSelected(treeAt(city, i)); setCorridorPick(null); }}
          corridor={corridorFC}
          corridorPoints={corridorPtFC}
          onSelectCorridor={(p) => { setCorridorPick(p); setSelected(null); }}
        />
      )}

      {/* 頂部：標題／城市／視角／花季，統一在同一個流式堆疊，窄螢幕不會互相覆蓋 */}
      <header className="absolute top-0 left-0 right-0 z-20 pointer-events-none">
        <div className="m-3 flex flex-col gap-2 items-start">
          <div className="flex items-start gap-2 flex-wrap w-full">
            <div className="pointer-events-auto bg-white/95 backdrop-blur rounded-xl shadow px-3 py-2">
              {/* 四個站共用的回總站連結。全螢幕地圖沒有多餘空間擺一條橫列，
                  所以併進既有的標題卡，放在站名上方。 */}
              <a
                href="https://mrstan.net"
                className="block text-[11px] text-gray-400 transition-colors hover:text-gray-700"
              >
                ← Mr. Stan
              </a>
              <div className="site-name text-lg font-bold text-canopy leading-tight">臺灣行道樹地圖・樹洞</div>
              <div className="text-[11px] text-gray-500">點一棵樹，看它是什麼樹，也可以留一句話給它</div>
            </div>
            {/* 第一步：你現在在哪種路上？ */}
            <div className="pointer-events-auto bg-white/95 backdrop-blur rounded-xl shadow flex overflow-hidden">
              <button
                onClick={() => { setScene('city'); setCorridorPick(null); }}
                className={`px-3 py-2 text-sm font-medium transition ${scene === 'city' ? 'bg-canopy text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                市區道路
              </button>
              <button
                onClick={() => { setScene('freeway'); setSelected(null); }}
                className={`px-3 py-2 text-sm font-medium transition ${scene === 'freeway' ? 'bg-bark text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                國道
              </button>
            </div>

            {/* 第二步：選哪個縣市／哪條國道 */}
            <div className="pointer-events-auto bg-white/95 backdrop-blur rounded-xl shadow px-2 py-1.5 flex items-center gap-2">
              {scene === 'city' ? (
                <select
                  value={cityKey}
                  onChange={(e) => setCityKey(e.target.value)}
                  className="text-sm bg-transparent focus:outline-none py-1 pr-1"
                >
                  {meta?.cities.map((c) => (
                    <option key={c.key} value={c.key}>{c.city}（{c.count.toLocaleString()} 棵）</option>
                  ))}
                  {pendingCities.map((p) => (
                    <option key={p.key} value={p.key} disabled title={p.note}>{p.city}（敬請期待）</option>
                  ))}
                </select>
              ) : (
                <>
                  <select
                    value={fwPick}
                    onChange={(e) => setFwPick(e.target.value)}
                    className="text-sm bg-transparent focus:outline-none py-1 pr-1"
                  >
                    <option value="all">全部國道</option>
                    {freewayOptions.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <span className="text-gray-300">|</span>
                  <select
                    value={dirPick}
                    onChange={(e) => setDirPick(e.target.value as 'all' | 'N' | 'S')}
                    className="text-sm bg-transparent focus:outline-none py-1 pr-1"
                    title="開車方向不同，看得到的花也不同"
                  >
                    <option value="all">不分方向</option>
                    <option value="N">北上</option>
                    <option value="S">南下</option>
                  </select>
                </>
              )}
            </div>
            {/* 2D / 3D */}
            <div className="pointer-events-auto bg-white/95 backdrop-blur rounded-xl shadow flex overflow-hidden sm:ml-auto">
              <button onClick={() => setMode('2d')} className={`px-3 py-2 text-sm font-medium ${mode === '2d' ? 'bg-canopy text-white' : 'text-gray-700'}`}>2D</button>
              <button onClick={() => setMode('3d')} className={`px-3 py-2 text-sm font-medium ${mode === '3d' ? 'bg-canopy text-white' : 'text-gray-700'}`}>3D 視角</button>
            </div>
          </div>

          {/* 花季模式：月份滑桿 */}
          <div className="pointer-events-auto bg-white/95 backdrop-blur rounded-xl shadow px-3 py-2 flex items-center gap-3 flex-wrap max-w-full">
            <button
              onClick={() => setSeasonOn((v) => !v)}
              className={`text-sm font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap transition ${seasonOn ? 'bg-canopy text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              花季模式
            </button>
            {seasonOn && (
              <>
                <div className="flex items-center gap-2">
                  <input
                    type="range" min={1} max={12} step={1}
                    value={seasonMonth}
                    onChange={(e) => setSeasonMonth(Number(e.target.value))}
                    className="w-36 accent-canopy"
                  />
                  <span className="text-sm font-medium text-canopy w-9 text-center">{MONTH_LABEL[seasonMonth]}</span>
                </div>
                <div className="text-[11px] text-gray-500 leading-snug basis-full sm:basis-auto">
                  顯示<b>常年花期</b>，實際花期可能因天氣狀況而改變
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 左下：圖例 / 篩選面板 */}
      <div className="absolute left-3 bottom-3 z-20 w-72 max-w-[calc(100%-1.5rem)]">
        <div className="bg-white/95 backdrop-blur rounded-2xl shadow-lg">
          <button
            onClick={() => setPanelOpen((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-semibold text-gray-700"
          >
            <span>
              {scene === 'freeway'
                ? `${fwPick === 'all' ? '國道花廊' : fwPick}・${corridorFC?.features.length ?? 0} 段`
                : city ? `${city.city}・${points.length.toLocaleString()} 棵` : '載入中…'}
            </span>
            <span className="text-gray-400">{panelOpen ? '▾' : '▸'}</span>
          </button>
          {panelOpen && city && (
            <div className="px-4 pb-4 max-h-[46vh] overflow-y-auto thin-scroll">
              {scene === 'city' && (<>
              <input
                value={filter.search}
                onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
                placeholder="搜尋樹種或路名…"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-leaf/40"
              />
              <select
                value={filter.district || ''}
                onChange={(e) => setFilter((f) => ({ ...f, district: e.target.value || null }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-3 bg-white"
              >
                <option value="">全部行政區</option>
                {city.districtList.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              {seasonOn ? (
                <>
                  <div className="text-[11px] text-gray-400 mb-1.5">
                    {city.city}{MONTH_LABEL[seasonMonth]}有 {seasonList.reduce((n, s) => n + s.count, 0).toLocaleString()} 棵樹開花或變色（點選只看該樹種）
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {seasonList.length === 0 && (
                      <div className="text-xs text-gray-400 py-3">
                        {city?.city}的資料庫裡，{MONTH_LABEL[seasonMonth]}沒有收錄花期的樹種。
                      </div>
                    )}
                    {seasonList.map(({ name, count, entry }) => {
                      const on = filter.species.has(name);
                      return (
                        <button
                          key={name}
                          onClick={() => toggleSpecies(name)}
                          className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-left border transition ${on ? 'border-canopy bg-canopy/10' : 'border-gray-200 hover:bg-gray-50'}`}
                        >
                          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: phenoAt(entry, seasonMonth)?.hex }} />
                          <span className="text-sm text-gray-800 flex-1 truncate">{name}</span>
                          <span className="text-[11px] text-gray-400 whitespace-nowrap">
                            {phenoAt(entry, seasonMonth)?.kind === 'foliage' ? '葉' : '花'}・{phenoAt(entry, seasonMonth)?.colorName}
                          </span>
                          <span className="text-[11px] text-gray-400">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px] text-gray-400 mb-1.5">常見樹種（點選只看該樹種）</div>
                  {/* 2026-12-23：預設只列前 5 種。原本一次攤開 12 顆色票，
                      加上搜尋、行政區、2D/3D、花季、道路切換、縣市下拉，
                      第一眼要處理 7 組控制項 —— 地圖才是主角，圖例不該搶走注意力。 */}
                  <div className="flex flex-wrap gap-1.5">
                    {(showAllSpecies ? topSpecies : topSpecies.slice(0, 5)).map(([name, n]) => {
                      const on = filter.species.has(name);
                      return (
                        <button
                          key={name}
                          onClick={() => toggleSpecies(name)}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] border transition ${on ? 'border-canopy bg-canopy/10' : 'border-gray-200 hover:bg-gray-50'}`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: speciesColorCss(name) }} />
                          {name}<span className="text-gray-400">{n}</span>
                        </button>
                      );
                    })}
                    {topSpecies.length > 5 && (
                      <button
                        onClick={() => setShowAllSpecies((v) => !v)}
                        className="inline-flex items-center rounded-full border border-dashed border-gray-300 px-2 py-1 text-[12px] text-gray-500 transition hover:bg-gray-50"
                      >
                        {showAllSpecies ? '收起' : `其他 ${topSpecies.length - 5} 種`}
                      </button>
                    )}
                  </div>
                </>
              )}
              {filter.species.size > 0 && (
                <button onClick={() => setFilter((f) => ({ ...f, species: new Set() }))} className="mt-2 text-[12px] text-leaf hover:underline">清除樹種篩選</button>
              )}

              {/* 這個城市樹最多的路：把散落的樹聚成有故事的路 */}
              <div className="mt-4 border-t border-gray-100 pt-3">
                <div className="text-[11px] text-gray-400 mb-1.5">樹最多的路（點進去看這條路的一年）</div>
                <div className="flex flex-col gap-1">
                  {topRoads.map((r) => (
                    <Link
                      key={r.road}
                      to={`/road/${cityKey}/${encodeURIComponent(r.road)}`}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-stone-50 transition"
                    >
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: speciesColorCss(r.species[0]?.[0] || null) }} />
                      <span className="text-sm text-gray-800 flex-1 truncate">{r.road}</span>
                      <span className="text-[11px] text-gray-400">{r.count} 棵</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <Link to="/route" className="w-full text-center border border-gray-300 rounded-lg py-2 text-sm text-gray-700 hover:bg-gray-50">
                  我的路線（串起每天經過的路）
                </Link>
                <button onClick={exportKml} className="w-full border border-gray-300 rounded-lg py-2 text-sm text-gray-700 hover:bg-gray-50">
                  匯出 Google My Maps（KML）
                </button>
              </div>

              <div className="mt-3 text-[10px] text-gray-400 leading-tight border-t border-gray-100 pt-2">
                資料：{city.source}（{city.sourceYear}）・{city.license}
                {city.note && <div className="mt-1">{city.note}</div>}
              </div>
              </>)}

              {/* 國道模式：沿著一條路走完整年的花 */}
              {scene === 'freeway' && (
                <div>
                  <div className="text-[11px] text-gray-400 mb-1.5">
                    {fwPick === 'all' ? '全部國道' : fwPick}
                    {dirPick !== 'all' ? `・${dirPick === 'N' ? '北上' : '南下'}` : ''}
                    {seasonOn ? `・${MONTH_LABEL[seasonMonth]}` : '・全年'}
                    {freeway ? `（${freewayList.length} 種）` : '（載入中…）'}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {freewayList.map((e) => (
                      <div key={e.species + e.monthLabel} className="rounded-lg border border-gray-200 px-2 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: e.hex }} />
                          <span className="text-sm text-gray-800 flex-1">{e.species}</span>
                          <span className="text-[11px] text-gray-400">{e.monthLabel}・{e.color}</span>
                        </div>
                        <div className="text-[10px] text-gray-400 mt-0.5 leading-snug line-clamp-2">{e.segmentsText}</div>
                      </div>
                    ))}
                    {freeway && freewayList.length === 0 && (
                      <div className="text-xs text-gray-400 py-3">這個條件下沒有記錄到的花期，換個月份或國道試試。</div>
                    )}
                  </div>
                  <div className="mt-3 text-[10px] text-gray-400 leading-tight border-t border-gray-100 pt-2">
                    資料：交通部高速公路局「高速公路四季景觀」「植物生態調查資料」（2024）・政府資料開放授權條款第1版。
                    <div className="mt-1">
                      方向依原始資料文字判讀；官方未標示方向者標為「未標示方向」。
                      花廊線條為門架里程內插之近似位置，非精確道路中心線。
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <TreeCard
          tree={selected}
          sourceLabel={`${selected.cityName}（${city?.sourceYear ?? ''}）`}
          onClose={() => setSelected(null)}
        />
      )}

      {/* 點到國道花廊時的資訊卡 */}
      {corridorPick && (
        <div className="absolute z-20 left-3 right-3 bottom-3 sm:left-auto sm:right-3 sm:w-80 bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="h-1.5" style={{ background: String(corridorPick.hex || '#6f8240') }} />
          <div className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-lg font-bold text-canopy">{String(corridorPick.species || '')}</div>
                <div className="text-sm text-gray-700 font-medium">
                  {String(corridorPick.freeway || '')} {String(corridorPick.km || '')}
                </div>
                {corridorPick.place ? (
                  <div className="text-[12px] text-gray-500">{String(corridorPick.place)}</div>
                ) : null}
                {corridorPick.dirLabel ? (
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] rounded-full px-2 py-0.5 bg-stone-100 text-gray-600">
                    <span>{corridorPick.dir === 'N' ? '↑' : corridorPick.dir === 'S' ? '↓' : corridorPick.dir === 'both' ? '↕' : '•'}</span>
                    <span>{String(corridorPick.dirLabel)}</span>
                  </div>
                ) : null}
              </div>
              <button onClick={() => setCorridorPick(null)} className="text-gray-400 hover:text-gray-700 text-xl leading-none px-1">×</button>
            </div>
            {corridorPick.color ? (
              <div className="mt-2 text-sm text-gray-700">
                花色：{String(corridorPick.color)}
                {corridorPick.season ? `・${String(corridorPick.season)}季` : ''}
              </div>
            ) : null}
            <div className="mt-2 text-[11px] text-gray-400 leading-tight">
              {corridorPick.kind === 'survey' ? (
                <>
                  來源：高公局「高速公路植物生態調查資料」實地調查點位。
                  {corridorPick.km
                    ? '里程數由門架座標推估，可能略有誤差'
                    : '此國道無門架里程資料，故未標示公里位置。'}
                </>
              ) : (
                '來源：高公局「高速公路四季景觀」；線條為門架里程內插之近似位置'
              )}
            </div>
          </div>
        </div>
      )}

      {/* 右下角＝心情：樹洞。與左下角的資料面板分開。 */}
      <TreeHolePanel hidden={!!selected || !!corridorPick} hideOnMobile={panelOpen} />

      {loading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/60 backdrop-blur-sm">
          <div className="text-canopy font-medium animate-pulse">正在種樹…載入 {cityKey}</div>
        </div>
      )}
    </div>
  );
}
