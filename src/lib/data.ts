import type { CityData, Meta, Tree } from '../types';

const cache = new Map<string, Promise<CityData>>();
let metaCache: Promise<Meta> | null = null;

export function loadMeta(): Promise<Meta> {
  if (!metaCache) metaCache = fetch('data/meta.json').then((r) => r.json());
  return metaCache;
}

export interface FreewayEntry {
  species: string; color: string; hex: string;
  months: number[]; season: string; monthLabel: string;
  segmentsText: string; locatedCount: number;
  freeways: string[];   // 這個樹種出現在哪幾條國道
  dirs: string[];       // 出現的行車方向（N/S/both/unknown）
}
export interface FreewayData {
  generatedAt: string;
  corridor: GeoJSON.FeatureCollection;
  entries: FreewayEntry[];
  surveyPoints: {
    species: string; lon: number; lat: number;
    freeway: string; freewayLabel: string;
    county: string; city: string;
    color: string;
    /** 依門架里程反推的公里位置；國2/4/6/8/10 無門架資料則為 null */
    km: number | null;
    /** 該點距國道中心線的估計距離（公尺） */
    offset: number | null;
  }[];
  sources: { name: string; url: string; year: number; license: string }[];
  note: string;
}

let freewayCache: Promise<FreewayData> | null = null;
export function loadFreeway(): Promise<FreewayData> {
  if (!freewayCache) freewayCache = fetch('data/freeway.json').then((r) => r.json());
  return freewayCache;
}

export function loadCity(key: string): Promise<CityData> {
  if (!cache.has(key)) {
    cache.set(key, fetch(`data/${key}.json`).then((r) => {
      if (!r.ok) throw new Error(`載入 ${key} 失敗`);
      return r.json();
    }));
  }
  return cache.get(key)!;
}

// columnar → 單棵 Tree（給資訊卡、樹頁用）
export function treeAt(city: CityData, i: number): Tree {
  const c = city.cols;
  return {
    id: c.id[i],
    species: c.sp[i] >= 0 ? city.speciesList[c.sp[i]] : null,
    height: c.h[i],
    dbh: c.dbh[i],
    district: c.dist[i] >= 0 ? city.districtList[c.dist[i]] : null,
    road: c.road[i],
    lon: c.lon[i],
    lat: c.lat[i],
    cityKey: city.key,
    cityName: city.city,
  };
}

// 由樹 id 反查（樹頁分享用）。id 前綴帶城市，故可先定位城市檔。
const PREFIX_TO_CITY: Record<string, string> = {
  TPE: 'taipei', TXG: 'taichung', CYQ: 'chiayi',
};

export async function findTreeById(id: string): Promise<Tree | null> {
  const prefix = id.split('-')[0];
  const cityKey = PREFIX_TO_CITY[prefix];
  if (!cityKey) return null;
  const city = await loadCity(cityKey);
  const i = city.cols.id.indexOf(id);
  return i >= 0 ? treeAt(city, i) : null;
}
