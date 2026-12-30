// 路段聚合：人的記憶單位是「路」，不是單棵樹。
// 把逐棵行道樹依路名聚成一條一條的路，才有「敦化南路的樟樹」這種故事。
import type { CityData, Tree } from '../types';
import { treeAt } from './data';
import { phenoFor } from './phenology';

// 位置描述詞（東側人行道、中央分隔島…），聚合路名時要去掉
const POSITION_WORDS = /(東|西|南|北|雙|兩)?側?(人行道|分隔島|安全島|快車道|慢車道|側車道|車道|綠帶|園道|邊坡|匝道|環道)|中央|內側|外側|路口|附近|對面|兩側|單側/g;

/** 「文林路 東側人行道」→「文林路」；「太原路三段」維持原樣 */
export function normalizeRoad(raw: string | null | undefined): string {
  if (!raw) return '';
  let s = String(raw).trim();
  // 臺北資料是「路名 空白 位置描述」，取空白前主體
  const head = s.split(/\s+/)[0];
  if (head && head.length >= 2) s = head;
  s = s.replace(POSITION_WORDS, '').trim();
  return s;
}

export interface RoadStat {
  road: string;
  count: number;
  districts: string[];
  species: [string, number][];   // 由多到少
  lon: number;                   // 幾何中心，給地圖飛過去用
  lat: number;
  /** 這條路每個月有多少棵樹會開花／變色（index 1-12） */
  monthly: number[];
}

const cache = new Map<string, RoadStat[]>();

/** 把一個城市的樹依路名聚合。結果會快取，91,841 棵大約 100ms 內完成。 */
export function roadStats(city: CityData): RoadStat[] {
  const hit = cache.get(city.key);
  if (hit) return hit;

  const c = city.cols;
  const acc = new Map<string, {
    count: number; sp: Map<string, number>; dist: Set<string>;
    lon: number; lat: number;
  }>();

  for (let i = 0; i < c.lon.length; i++) {
    const road = normalizeRoad(c.road[i]);
    if (!road) continue;
    let a = acc.get(road);
    if (!a) { a = { count: 0, sp: new Map(), dist: new Set(), lon: 0, lat: 0 }; acc.set(road, a); }
    a.count += 1;
    a.lon += c.lon[i];
    a.lat += c.lat[i];
    if (c.sp[i] >= 0) {
      const n = city.speciesList[c.sp[i]];
      a.sp.set(n, (a.sp.get(n) || 0) + 1);
    }
    if (c.dist[i] >= 0) a.dist.add(city.districtList[c.dist[i]]);
  }

  const out: RoadStat[] = [];
  for (const [road, a] of acc) {
    const species = [...a.sp.entries()].sort((x, y) => y[1] - x[1]);
    const monthly = new Array(13).fill(0);
    for (const [name, n] of species) {
      const e = phenoFor(name);
      if (!e) continue;
      for (const m of [...e.months, ...(e.foliage?.months ?? [])]) monthly[m] += n;
    }
    out.push({
      road, count: a.count,
      districts: [...a.dist].sort(),
      species,
      lon: a.lon / a.count,
      lat: a.lat / a.count,
      monthly,
    });
  }
  out.sort((x, y) => y.count - x.count);
  cache.set(city.key, out);
  return out;
}

export function findRoad(city: CityData, road: string): RoadStat | null {
  return roadStats(city).find((r) => r.road === road) || null;
}

/** 這條路上的樹（給樹洞比對與清單用）；預設最多回傳 300 棵避免頁面過重 */
export function treesOnRoad(city: CityData, road: string, limit = 300): Tree[] {
  const out: Tree[] = [];
  const c = city.cols;
  for (let i = 0; i < c.lon.length && out.length < limit; i++) {
    if (normalizeRoad(c.road[i]) === road) out.push(treeAt(city, i));
  }
  return out;
}

/** 這條路上所有樹的 id（用來把樹洞留言歸到這條路） */
export function treeIdsOnRoad(city: CityData, road: string): Set<string> {
  const ids = new Set<string>();
  const c = city.cols;
  for (let i = 0; i < c.lon.length; i++) {
    if (normalizeRoad(c.road[i]) === road) ids.add(c.id[i]);
  }
  return ids;
}

/** 路段層級樹洞的虛擬 id（沿用同一套留言儲存介面） */
export function roadHoleId(cityKey: string, road: string) {
  return `ROAD-${cityKey}-${road}`;
}

/** 這條路最好看的月份（開花/變色棵數最多者） */
export function bestMonths(monthly: number[]): number[] {
  const max = Math.max(...monthly.slice(1));
  if (max <= 0) return [];
  return monthly.map((v, i) => (i > 0 && v === max ? i : 0)).filter(Boolean);
}
