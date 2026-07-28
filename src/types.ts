// 一棵樹的統一資料模型（從 columnar JSON 展開後）
export interface Tree {
  id: string;
  species: string | null;
  height: number | null; // 公尺
  dbh: number | null;    // 胸徑，公分
  district: string | null;
  road: string;
  lon: number;
  lat: number;
  cityKey: string;
  cityName: string;
}

export interface CityData {
  key: string;
  city: string;
  count: number;
  speciesList: string[];
  districtList: string[];
  cols: {
    id: string[];
    sp: number[];
    h: (number | null)[];
    dbh: (number | null)[];
    dist: number[];
    road: string[];
    lon: number[];
    lat: number[];
  };
  center: [number, number];
  zoom: number;
  source: string;
  sourceUrl: string;
  sourceYear: number;
  license: string;
  note?: string;
  heightCoverage: number;
  kind?: string;
}

export interface CityMeta {
  key: string;
  city: string;
  count: number;
  speciesCount: number;
  heightCoverage: number;
  center: [number, number];
  source: string;
  sourceYear: number;
  license: string;
  note: string | null;
  status: string;
}

export interface PendingCity {
  key: string;
  city: string;
  center: [number, number];
  zoom: number;
  status: string;
  note: string;
  source: string;
  sourceUrl: string;
}

export interface Meta {
  generatedAt: string;
  cities: CityMeta[];
  pending: PendingCity[];
  disclaimer: string;
}
