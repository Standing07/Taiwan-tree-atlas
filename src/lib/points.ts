import type { CityData } from '../types';
import type { MapPoint } from '../components/MapView';
import { speciesColor } from './species';
import { phenoFor, phenoHex, hexToRgb } from './phenology';

// 由樹種平均樹高補估缺漏（供 3D 用），並標示哪些是估計值。
export function speciesAvgHeights(city: CityData): Map<number, number> {
  const sum = new Map<number, [number, number]>();
  const { sp, h } = city.cols;
  for (let i = 0; i < sp.length; i++) {
    if (h[i] != null && sp[i] >= 0) {
      const cur = sum.get(sp[i]) || [0, 0];
      cur[0] += h[i]!; cur[1] += 1;
      sum.set(sp[i], cur);
    }
  }
  const avg = new Map<number, number>();
  for (const [k, [s, n]] of sum) avg.set(k, s / n);
  return avg;
}

export interface FilterState {
  species: Set<string>;   // 空 = 全部
  district: string | null;
  search: string;
  /** 花季模式：1-12 表示只看該月常年會開花/變色的樹種；null 表示關閉（一般模式） */
  seasonMonth: number | null;
}

// 把城市資料 + 篩選 → deck.gl 點陣列（同時回傳被選到的索引，供 KML 匯出）
export function buildPoints(city: CityData, filter: FilterState): { points: MapPoint[]; indices: number[] } {
  const avg = speciesAvgHeights(city);
  const c = city.cols;
  const points: MapPoint[] = [];
  const indices: number[] = [];
  const q = filter.search.trim();
  const spFilterIdx = filter.species.size
    ? new Set([...filter.species].map((s) => city.speciesList.indexOf(s)))
    : null;
  const distFilterIdx = filter.district ? city.districtList.indexOf(filter.district) : -1;
  const month = filter.seasonMonth;

  // 花季模式：先把每個樹種索引對到物候色（查不到就代表這個月不亮）
  const monthColor = month
    ? new Map<number, [number, number, number]>(
        city.speciesList
          .map((name, idx) => [idx, phenoFor(name)] as const)
          .filter(([, e]) => e && e.months.includes(month))
          .map(([idx, e]) => [idx, hexToRgb(phenoHex(e!, month))]),
      )
    : null;

  for (let i = 0; i < c.lon.length; i++) {
    if (spFilterIdx && !spFilterIdx.has(c.sp[i])) continue;
    if (distFilterIdx >= 0 && c.dist[i] !== distFilterIdx) continue;
    if (monthColor && !monthColor.has(c.sp[i])) continue; // 花季模式：這個月沒開花/變色就不畫
    if (q) {
      const sp = c.sp[i] >= 0 ? city.speciesList[c.sp[i]] : '';
      const road = c.road[i] || '';
      if (!sp.includes(q) && !road.includes(q)) continue;
    }
    const species = c.sp[i] >= 0 ? city.speciesList[c.sp[i]] : null;
    const height = c.h[i] ?? avg.get(c.sp[i]) ?? 6;
    const color = monthColor ? monthColor.get(c.sp[i])! : speciesColor(species);
    points.push({ i, position: [c.lon[i], c.lat[i]], color, height });
    indices.push(i);
  }
  return { points, indices };
}

/** 這個城市在某月會開花/變色的樹種清單，附棵數與物候資料，供「本月看什麼」面板用 */
export function seasonSpeciesInCity(city: CityData, month: number) {
  const count = new Map<string, number>();
  for (const s of city.cols.sp) {
    if (s < 0) continue;
    const name = city.speciesList[s];
    const e = phenoFor(name);
    if (e && e.months.includes(month)) count.set(name, (count.get(name) || 0) + 1);
  }
  return [...count.entries()]
    .map(([name, n]) => ({ name, count: n, entry: phenoFor(name)! }))
    .sort((a, b) => b.count - a.count);
}
