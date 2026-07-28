// 資料管線：把各縣市原始開放資料清洗成統一格式，輸出到 public/data/。
// 執行：npm run data
// 誠實原則：每個城市附「來源＋年份＋授權」，欄位缺就標 null，不臆造。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import proj4 from 'proj4';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'data-raw');
const OUT = path.join(ROOT, 'public', 'data');
fs.mkdirSync(OUT, { recursive: true });

// TWD97 / TM2 zone 121 (EPSG:3826) → WGS84 經緯度
proj4.defs('EPSG:3826', '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
const twd97ToWgs84 = (x, y) => proj4('EPSG:3826', 'WGS84', [x, y]);

const inTaiwan = (lon, lat) => lon > 119 && lon < 122.5 && lat > 21.5 && lat < 26.5;
// 原始資料有「烏?」這類殘缺/未鑑定標記，不宜當成確定樹種，一律歸為未鑑定（null）。
const cleanSpecies = (s) => {
  const t = (s || '').trim();
  if (!t || t.includes('?') || t.includes('？') || t === '未知' || t === '其他') return null;
  return t;
};
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

// 把一組樹輸出成 columnar JSON（省空間、載入快），並印驗證統計。
function writeCity(key, cityName, trees, meta) {
  const withCoord = trees.filter((t) => t.lon != null && t.lat != null && inTaiwan(t.lon, t.lat));
  const dropped = trees.length - withCoord.length;
  const speciesList = [...new Set(withCoord.map((t) => t.species).filter(Boolean))].sort();
  const spIdx = new Map(speciesList.map((s, i) => [s, i]));
  const districtList = [...new Set(withCoord.map((t) => t.district).filter(Boolean))].sort();
  const distIdx = new Map(districtList.map((s, i) => [s, i]));

  const cols = {
    id: [], sp: [], h: [], dbh: [], dist: [], road: [], lon: [], lat: [],
  };
  for (const t of withCoord) {
    cols.id.push(t.id);
    cols.sp.push(t.species ? spIdx.get(t.species) : -1);
    cols.h.push(t.height ?? null);
    cols.dbh.push(t.dbh ?? null);
    cols.dist.push(t.district ? distIdx.get(t.district) : -1);
    cols.road.push(t.road || '');
    cols.lon.push(round6(t.lon));
    cols.lat.push(round6(t.lat));
  }
  const hasHeight = withCoord.filter((t) => t.height != null).length;
  const payload = {
    key, city: cityName, count: withCoord.length,
    speciesList, districtList, cols,
    ...meta,
    heightCoverage: withCoord.length ? +(hasHeight / withCoord.length).toFixed(3) : 0,
  };
  const json = JSON.stringify(payload);
  fs.writeFileSync(path.join(OUT, `${key}.json`), json);
  const speciesCoverage = withCoord.length ? +(withCoord.filter((t) => t.species).length / withCoord.length).toFixed(3) : 0;
  console.log(`  ${cityName}: ${withCoord.length} 筆 (捨棄無效座標 ${dropped}) | 樹種${speciesList.length}種 覆蓋${(speciesCoverage * 100).toFixed(0)}% | 樹高覆蓋${(payload.heightCoverage * 100).toFixed(0)}% | ${(json.length / 1e6).toFixed(1)}MB`);
  // 驗證關卡
  if (withCoord.length === 0) throw new Error(`[驗證失敗] ${cityName} 無有效座標樹木`);
  if (speciesCoverage < 0.5) console.warn(`  ⚠️ ${cityName} 樹種覆蓋率偏低 (${speciesCoverage})`);
  return {
    key, city: cityName, count: withCoord.length,
    speciesCount: speciesList.length, heightCoverage: payload.heightCoverage,
    center: meta.center, source: meta.source, sourceYear: meta.sourceYear,
    license: meta.license, note: meta.note || null, hasHole: meta.hasHole ?? true,
  };
}

const cityMetas = [];

// ── 臺北市行道樹及公園樹木分布圖 ─────────────────────────────
// 來源：臺北市政府工務局公園路燈工程管理處 / data.gov.tw dataset 128274
{
  console.log('臺北市…');
  const raw = JSON.parse(fs.readFileSync(path.join(RAW, 'TaipeiTree.json'), 'utf8'));
  const trees = raw.map((r) => {
    const x = parseFloat(r.TWD97X), y = parseFloat(r.TWD97Y);
    let lon = null, lat = null;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const [lo, la] = twd97ToWgs84(x, y);
      lon = lo; lat = la;
    }
    return {
      id: `TPE-${r.TreeID}`,
      species: cleanSpecies(r.TreeType),
      height: round1(parseFloat(r.TreeHeight)) || null,
      dbh: round1(parseFloat(r.Diameter)) || null,
      district: (r.Dist || '').trim() || null,
      road: [r.Region, r.RegionRemark].filter(Boolean).join(' ').trim(),
      lon, lat,
    };
  });
  cityMetas.push(writeCity('taipei', '臺北市', trees, {
    center: [121.5636, 25.0478], zoom: 12,
    source: '臺北市政府工務局公園路燈工程管理處「臺北市行道樹及公園樹木分布圖」',
    sourceUrl: 'https://data.gov.tw/dataset/128274',
    sourceYear: 2026, license: '政府資料開放授權條款第1版',
  }));
}

// ── 臺中市行道樹分佈圖 (KML) ─────────────────────────────────
// 來源：臺中市政府建設局 / data.gov.tw dataset 109853
{
  console.log('臺中市…');
  const kml = fs.readFileSync(path.join(RAW, 'taichung-kmz', 'doc.kml'), 'utf8');
  const placemarks = kml.match(/<Placemark[^>]*>[\s\S]*?<\/Placemark>/g) || [];
  const cell = (block, label) => {
    const re = new RegExp(`<td>${label}[^<]*</td>\\s*<td>([^<]*)</td>`);
    const m = block.match(re);
    return m ? m[1].trim() : null;
  };
  const trees = placemarks.map((p, i) => {
    const coord = p.match(/<coordinates>\s*([\-\d.]+),([\-\d.]+)/);
    const lon = coord ? parseFloat(coord[1]) : null;
    const lat = coord ? parseFloat(coord[2]) : null;
    const id = cell(p, '樹籍編') || `idx${i}`;
    return {
      id: `TXG-${id}`,
      species: cleanSpecies(cell(p, '樹種名')),
      height: round1(parseFloat(cell(p, '樹高'))) || null,
      dbh: round1(parseFloat(cell(p, '樹胸徑'))) || null,
      district: cell(p, '行政區'),
      road: cell(p, '所在地') || '',
      lon, lat,
    };
  });
  cityMetas.push(writeCity('taichung', '臺中市', trees, {
    center: [120.6736, 24.1477], zoom: 12,
    source: '臺中市政府建設局「臺中市行道樹分佈圖」',
    sourceUrl: 'https://data.gov.tw/dataset/109853',
    sourceYear: 2020, license: '政府資料開放授權條款第1版',
    note: '臺中資料調查基準為 2020 年樹籍普查。',
  }));
}

// ── 嘉義縣受保護樹木 (CSV, Big5) ────────────────────────────
// 來源：嘉義縣政府 / data.gov.tw dataset 133889
// 嘉義市綠圖台 (greenmap.chiayi.gov.tw) 為查詢網站，需登入且未提供開放下載授權，故不納入。
{
  console.log('嘉義縣（受保護樹木）…');
  const buf = fs.readFileSync(path.join(RAW, 'chiayi-county-protected.csv'));
  const text = new TextDecoder('big5').decode(buf);
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(',');
  const col = (name) => header.findIndex((h) => h.trim() === name);
  const ci = {
    id: col('轄內編號'), sp: col('樹種中名'), x: col('座標X'), y: col('座標Y'),
    h: col('樹高'), dbh: col('胸圍'), town: col('鄉鎮'), addr: col('地址'),
  };
  const trees = lines.slice(1).map((line, i) => {
    const f = line.split(',');
    const x = parseFloat(f[ci.x]), y = parseFloat(f[ci.y]);
    let lon = null, lat = null;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const [lo, la] = twd97ToWgs84(x, y);
      lon = lo; lat = la;
    }
    return {
      id: `CYQ-${(f[ci.id] || i).trim()}`,
      species: cleanSpecies(f[ci.sp]),
      height: round1(parseFloat(f[ci.h])) || null,
      dbh: round1(parseFloat(f[ci.dbh])) || null,
      district: (f[ci.town] || '').trim() || null,
      road: (f[ci.addr] || '').trim(),
      lon, lat,
    };
  });
  cityMetas.push(writeCity('chiayi', '嘉義縣', trees, {
    center: [120.29, 23.46], zoom: 11,
    source: '嘉義縣政府「嘉義縣受保護樹木」',
    sourceUrl: 'https://data.gov.tw/dataset/133889',
    sourceYear: 2025, license: '政府資料開放授權條款第1版',
    note: '嘉義目前僅公開「受保護樹木」名單，非全量行道樹；嘉義市綠圖台未提供開放下載授權，暫未納入。',
    kind: 'protected',
  }));
}

// ── 桃園市受保護樹木 (CSV, UTF-8, 已含 WGS84 經緯度) ────────
// 來源：桃園市政府農業局 / data.gov.tw dataset 26129
{
  console.log('桃園市（受保護樹木）…');
  const text = fs.readFileSync(path.join(RAW, 'tycg-protected.csv'), 'utf8').replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(',').map((h) => h.trim());
  const col = (name) => header.findIndex((h) => h === name);
  const ci = {
    id: col('樹木編號'), sp: col('樹種'), town: col('區域'), addr: col('地址'),
    lat: col('GPS緯度'), lon: col('GPS經度'), h: col('樹高_公尺'), dbh: col('胸高直徑_公尺'),
  };
  const trees = lines.slice(1).map((line, i) => {
    const f = line.split(',');
    const lon = parseFloat(f[ci.lon]), lat = parseFloat(f[ci.lat]);
    // 胸高直徑為公尺，統一換算成公分
    const dbhM = parseFloat(f[ci.dbh]);
    return {
      id: `TYC-${(f[ci.id] || i).trim()}`,
      species: cleanSpecies(f[ci.sp]),
      height: round1(parseFloat(f[ci.h])) || null,
      dbh: Number.isFinite(dbhM) ? round1(dbhM * 100) : null,
      district: (f[ci.town] || '').trim() ? `${(f[ci.town] || '').trim()}區` : null,
      road: (f[ci.addr] || '').trim(),
      lon: Number.isFinite(lon) ? lon : null,
      lat: Number.isFinite(lat) ? lat : null,
    };
  });
  cityMetas.push(writeCity('taoyuan', '桃園市', trees, {
    center: [121.30, 24.97], zoom: 11,
    source: '桃園市政府農業局「桃園市受保護樹木資料」',
    sourceUrl: 'https://data.gov.tw/dataset/26129',
    sourceYear: 2026, license: '政府資料開放授權條款第1版',
    note: '桃園目前僅公開「受保護樹木」名單（老樹、珍貴樹木），非全量行道樹。',
    kind: 'protected',
  }));
}

// ── 資料狀態未完成的城市（誠實標示，不臆造資料）──────────────
const pending = [
  {
    key: 'newtaipei', city: '新北市', center: [121.46, 25.01], zoom: 11,
    status: 'pending',
    note: '新北市僅公開「路段統計」（533 條路的樹種與數量），未提供逐棵座標，故無法上圖。',
    source: '新北市政府（僅路段統計）',
    sourceUrl: 'https://data.gov.tw/dataset/125339',
  },
  {
    key: 'tainan', city: '臺南市', center: [120.21, 23.00], zoom: 11,
    status: 'pending',
    note: '臺南市僅公開行政區層級的樹種與數量統計，未提供逐棵座標。',
    source: '臺南市政府（僅行政區統計）',
    sourceUrl: 'https://data.gov.tw/',
  },
  {
    key: 'kaohsiung', city: '高雄市', center: [120.31, 22.63], zoom: 12,
    status: 'pending',
    note: '高雄市開放資料平台目前僅有「列管特定紀念樹木清冊」（數百筆），且平台擋自動下載；全量行道樹資料洽談中。',
    source: '高雄市政府農業局（資料洽談中）',
    sourceUrl: 'https://data.gov.tw/dataset/87275',
  },
];

// ── 彙整 meta ───────────────────────────────────────────────
const meta = {
  generatedAt: new Date().toISOString().slice(0, 10),
  cities: cityMetas.map((c) => ({ ...c, status: 'ok' })),
  pending,
  disclaimer: '本站資料整理自各機關公開資料集，版權歸原機關所有。每筆資料標示來源與年份。',
};
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));

const total = cityMetas.reduce((s, c) => s + c.count, 0);
console.log(`\n完成：${cityMetas.length} 個資料集，共 ${total.toLocaleString()} 棵樹上圖。`);
console.log(`待補：${pending.map((p) => p.city).join('、')}（站上誠實標示）。`);
