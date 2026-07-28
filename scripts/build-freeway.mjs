// 國道花廊資料管線：把高公局的「四季景觀」與「植物生態調查」轉成地圖可用格式。
// 執行：npm run data:freeway
//
// 資料來源（皆為政府資料開放授權條款第1版）：
//   1. 交通部高速公路局「高速公路四季景觀」(data.gov.tw/dataset/48553)
//      欄位：季節/月份/花種/花色/路段 — 官方整理的國道賞花路段
//   2. 交通部高速公路局「高速公路植物生態調查資料」(data.gov.tw/dataset/31289)
//      欄位：物種名/拉丁學名/經度/緯度/國道編號… — 實地調查點位
//   3. 交通部高速公路局「國道計費門架座標及里程牌價表」(data.gov.tw/dataset/21165)
//      用途：門架編號內含里程（01F-001.7N = 國1 K1.7）＋經緯度，
//           拿來把「188-189K」這種文字里程換算成地圖座標。
//
// 誠實說明：里程→座標是用門架點做線性內插（國1 每約 2.5 公里一座門架），
// 因此畫出來的線是「沿著國道的近似位置」，不是精準的道路中心線幾何。

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'data-raw');
const OUT = path.join(ROOT, 'public', 'data');
fs.mkdirSync(OUT, { recursive: true });

const decode = (buf, enc) => new TextDecoder(enc).decode(buf);

// ── 1. 門架 → 里程座標索引 ────────────────────────────────
// 門架編號格式：01F-000.5N（國道1號 K0.5 北向）、03A-002.1S…
const FREEWAY_LABEL = { '01F': '國道1號', '01H': '國道1號高架', '03F': '國道3號', '03A': '國道3甲', '05F': '國道5號' };

// 回傳 { 'N'|'S'|'M': Map(國道代碼 → 依里程排序的門架點) }
// M = 兩向平均（作為「雙向／中央分隔帶／未標示方向」時的路中心線）
function buildMileageIndex() {
  const text = decode(fs.readFileSync(path.join(RAW, 'freeway-gantry.csv')), 'utf-8').replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(',');
  const idx = (n) => header.indexOf(n);
  const cNo = idx('編號'), cLat = idx('緯度'), cLon = idx('經度');
  const raw = { N: new Map(), S: new Map(), M: new Map() };
  for (const line of lines.slice(1)) {
    const f = line.split(',');
    const m = /^(\d{2}[A-Z])-(\d+(?:\.\d+)?)([NS])$/.exec((f[cNo] || '').trim());
    if (!m) continue;
    const [, fw, kStr, dir] = m;
    const k = parseFloat(kStr);
    const lat = parseFloat(f[cLat]), lon = parseFloat(f[cLon]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    for (const bucketKey of [dir, 'M']) {
      const store = raw[bucketKey];
      if (!store.has(fw)) store.set(fw, new Map());
      const bucket = store.get(fw);
      const cur = bucket.get(k) || { lat: 0, lon: 0, n: 0 };
      cur.lat += lat; cur.lon += lon; cur.n += 1;
      bucket.set(k, cur);
    }
  }
  const out = {};
  for (const key of ['N', 'S', 'M']) {
    const index = new Map();
    for (const [fw, bucket] of raw[key]) {
      index.set(fw, [...bucket.entries()]
        .map(([k, v]) => ({ k, lat: v.lat / v.n, lon: v.lon / v.n }))
        .sort((a, b) => a.k - b.k));
    }
    out[key] = index;
  }
  return out;
}

/** 把某條國道的某個里程換算成座標（線性內插；超出範圍回傳端點） */
function kToCoord(index, fw, k) {
  const pts = index.get(fw);
  if (!pts || pts.length < 2) return null;
  if (k <= pts[0].k) return [pts[0].lon, pts[0].lat];
  if (k >= pts[pts.length - 1].k) return [pts[pts.length - 1].lon, pts[pts.length - 1].lat];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].k <= k) lo = mid; else hi = mid;
  }
  const a = pts[lo], b = pts[hi];
  const t = (k - a.k) / (b.k - a.k);
  return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t];
}

/** 沿著國道取一段折線（每 0.5 公里取一點，讓線條貼著門架走向） */
function kRangeLine(index, fw, k1, k2) {
  if (!index) return [];
  const start = Math.min(k1, k2), end = Math.max(k1, k2);
  const coords = [];
  for (let k = start; k < end; k += 0.5) {
    const c = kToCoord(index, fw, k);
    if (c) coords.push(c);
  }
  const last = kToCoord(index, fw, end);
  if (last) coords.push(last);
  // 去掉連續重複點
  return coords.filter((c, i) => i === 0 || c[0] !== coords[i - 1][0] || c[1] !== coords[i - 1][1]);
}

// ── 2. 「四季景觀」解析 ──────────────────────────────────
const COLOR_HEX = {
  '桃紅': '#e2779f', '粉紅': '#e0559b', '金黃色': '#f7c331', '黃色': '#f0b429',
  '紅、白、桃紅': '#e05555', '粉紫色': '#a48ad4', '白色': '#dcd8c0', '紅色': '#e03131',
  '紫色': '#9b5bc4', '深紅色': '#b3202c', '橙黃色': '#ef6c1a',
};

/** 「1-2月」→[1,2]；「5-11月」→[5..11]；「11-2月」→[11,12,1,2]；「4月」→[4] */
function parseMonths(s) {
  const t = (s || '').replace(/\s/g, '');
  const range = /^(\d{1,2})-(\d{1,2})月$/.exec(t);
  if (range) {
    let a = +range[1], b = +range[2];
    const out = [];
    for (let i = 0, m = a; i < 12; i++) { out.push(m); if (m === b) break; m = m === 12 ? 1 : m + 1; }
    return out;
  }
  const single = /^(\d{1,2})月$/.exec(t);
  return single ? [+single[1]] : [];
}

const FW_NAME_TO_CODE = [
  [/國道\s*1\s*號高架|國[道１1]號高架/, '01H'],
  [/國道\s*[1１]\s*號|國[１1]號/, '01F'],
  [/國道\s*3\s*甲|國3甲/, '03A'],
  [/國道\s*[3３]\s*號|國[３3]號/, '03F'],
  [/國道\s*[5５]\s*號/, '05F'],
];

// 方向：資料把方向寫在路段文字裡（南下／北上／雙向／中央分隔帶），逐段解析出來。
// 開車有方向性，看得到的花跟你走哪個方向有關，所以這欄位一定要標出來。
const DIR_LABEL = { N: '北上', S: '南下', both: '雙向', unknown: '未標示方向' };
function detectDirection(token) {
  if (/雙向|兩向/.test(token)) return 'both';
  // 中央分隔帶／上下分離車道的樹，兩個方向都看得到
  if (/中央分隔|中央上下分離|中央分隔島|分隔島/.test(token)) return 'both';
  if (/北上|北向|北出口|北入口/.test(token)) return 'N';
  if (/南下|南向|南出口|南入口/.test(token)) return 'S';
  return null;
}

/** 從一段路段文字解析出里程區間；文字裡的「國道X號」會切換之後的所屬國道，方向亦同 */
function parseSegments(text) {
  const out = [];
  let fw = null;
  let dir = 'unknown';
  // 以頓號/逗號斷開，但「國道1號188-189K」這種要先把國道名抓出來
  const tokens = String(text).replace(/\n/g, '').split(/[、,，]/);
  for (let raw of tokens) {
    const tk = raw.trim();
    if (!tk) continue;
    let rest = tk;
    for (const [re, code] of FW_NAME_TO_CODE) {
      const m = re.exec(tk);
      if (m) { fw = code; dir = 'unknown'; rest = tk.slice(m.index + m[0].length); break; }
    }
    if (!fw) continue;
    const d = detectDirection(tk);
    if (d) dir = d;
    // 里程區間：188-189K / 344k-345 / 230K-241K / 100k-109k
    const range = /(\d{1,3})(?:\.\d+)?\s*[kK]?\s*[-~至]\s*(\d{1,3})(?:\.\d+)?\s*[kK]/.exec(rest)
      || /(\d{1,3})(?:\.\d+)?\s*[kK]\s*[-~至]\s*(\d{1,3})(?:\.\d+)?/.exec(rest);
    if (range) {
      const a = +range[1], b = +range[2];
      if (a < 500 && b < 500) { out.push({ fw, dir, k1: a, k2: b, label: tk }); continue; }
    }
    // 單一里程：346K / 雙向414k / 25K
    const one = /(\d{1,3})(?:\.\d+)?\s*[kK]/.exec(rest);
    if (one) {
      const a = +one[1];
      if (a < 500) out.push({ fw, dir, k1: a, k2: a + 0.8, label: tk });
      continue;
    }
    // 沒有里程（交流道／服務區名稱）→ 保留文字，之後在面板顯示
    out.push({ fw, dir, k1: null, k2: null, label: tk });
  }
  return out;
}

// 補充來源：高公局「國道之美」網站四季花況頁（beauty.freeway.gov.tw/ch-a-002.html）。
// 該頁比開放資料 CSV 多收錄了艷紫荊、黃槐等花種，路段文字也較完整。
// 開放資料 CSV 為主（有明確授權），此頁僅補「CSV 沒有的花種」，並標示不同來源。
function parseBeautyPage() {
  const file = path.join(RAW, 'freeway-beauty.html');
  if (!fs.existsSync(file)) return [];
  const html = fs.readFileSync(file, 'utf8')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ');
  const txt = html
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
  const pat = /([一-鿿]{2,6})\s+(\d{1,2}月[~～-]\d{1,2}月|\d{1,2}月初|\d{1,2}月)\s+([一-鿿、\/]{1,10}色|粉紅|紅、白、桃紅)\s+(國道[\s\S]{5,400}?)(?=\s+[一-鿿]{2,6}\s+\d{1,2}月|\s+四季花況|\s+下載賞花地圖|$)/g;
  const out = [];
  let m;
  while ((m = pat.exec(txt))) {
    const [, species, monthRaw, color, segRaw] = m;
    // 去掉頁面上夾雜的新聞引文（以雙引號開頭那段）
    const seg = segRaw.split('"')[0].trim();
    const monthStr = monthRaw.replace(/[~～]/g, '-').replace(/月-/, '-').replace(/初$/, '');
    out.push({ species, monthStr: monthStr.endsWith('月') ? monthStr : `${monthStr}月`, color, segText: seg });
  }
  return out;
}

function buildFlowerCorridor(index) {
  const text = decode(fs.readFileSync(path.join(RAW, 'freeway-seasons.csv')), 'big5');
  const rows = text.split(/\r?\n/).map((l) => l.split('\t'));
  // 處理 CSV 內含換行的引號欄位：先把整份用 tab 切，欄位不足 5 的與上一列合併
  const merged = [];
  for (const r of rows) {
    if (r.length >= 5) merged.push(r);
    else if (merged.length && r.join('').trim()) merged[merged.length - 1][4] += ' ' + r.join(' ');
  }
  const features = [];
  const entries = [];

  // 主來源（開放資料 CSV）＋補充來源（國道之美網站，只補 CSV 沒有的花種）
  const csvRows = merged.slice(1).map((r) => {
    const [season, monthStr, species, color, segText] = r.map((x) => (x || '').replace(/^"|"$/g, '').trim());
    return { season, monthStr, species, color, segText, src: 'opendata' };
  }).filter((r) => r.species);
  // 同一種樹在兩個來源可能寫法不同（烏臼／烏桕／鳥桕、台／臺），比對前先正規化
  const canon = (s) => (s || '')
    .replace(/鳥桕|烏臼/g, '烏桕')
    .replace(/^台/, '臺');
  const haveSpecies = new Set(csvRows.map((r) => canon(r.species)));
  const extraRows = parseBeautyPage()
    .filter((b) => !haveSpecies.has(canon(b.species)))
    .map((b) => ({ season: '', monthStr: b.monthStr, species: b.species, color: b.color, segText: b.segText, src: 'beauty' }));
  if (extraRows.length) {
    console.log(`  國道之美網站補充：${extraRows.map((r) => r.species).join('、')}`);
  }

  for (const r of [...csvRows, ...extraRows]) {
    const { season, monthStr, species, color, segText, src } = r;
    if (!species) continue;
    const months = parseMonths(monthStr);
    const segs = parseSegments(segText);
    const hex = COLOR_HEX[color] || '#7aa06b';
    const located = [];
    const fwUsed = new Set();
    const dirsUsed = new Set();
    for (const s of segs) {
      fwUsed.add(FREEWAY_LABEL[s.fw] || s.fw);
      dirsUsed.add(s.dir);
      if (s.k1 == null) continue;
      // 北上／南下各走各的車道；雙向與未標示方向走兩向平均的路中心
      const idx = s.dir === 'N' ? index.N : s.dir === 'S' ? index.S : index.M;
      const line = kRangeLine(idx, s.fw, s.k1, s.k2);
      if (line.length >= 2) {
        features.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: line },
          properties: {
            species, color, hex, months, season,
            freeway: FREEWAY_LABEL[s.fw] || s.fw,
            fwCode: s.fw,
            km: `${s.k1}K–${s.k2}K`,
            k1: s.k1, k2: s.k2,
            dir: s.dir,
            dirLabel: DIR_LABEL[s.dir],
            src,
          },
        });
        located.push(`${FREEWAY_LABEL[s.fw] || s.fw} ${s.k1}K–${s.k2}K`);
      }
    }
    entries.push({
      species, color, hex, months, season,
      monthLabel: monthStr,
      segmentsText: segText.replace(/\s+/g, ' ').trim(),
      locatedCount: located.length,
      freeways: [...fwUsed],
      dirs: [...dirsUsed],
      src,
    });
  }
  return { features, entries };
}

// ── 3. 植物生態調查點位（篩出賞花樹種）────────────────────
function readOdsRows(file) {
  const buf = fs.readFileSync(file);
  // ODS = zip；用 zlib 解 content.xml（走簡易 zip 解析）
  const name = 'content.xml';
  let content = null;
  let off = 0;
  while (off < buf.length - 4) {
    if (buf.readUInt32LE(off) !== 0x04034b50) { off++; continue; }
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const fname = buf.slice(off + 30, off + 30 + nameLen).toString();
    const dataStart = off + 30 + nameLen + extraLen;
    if (fname === name && compSize > 0) {
      const raw = buf.slice(dataStart, dataStart + compSize);
      content = method === 8 ? zlib.inflateRawSync(raw) : raw;
      break;
    }
    off = dataStart + (compSize || 1);
  }
  if (!content) throw new Error('讀不到 ODS content.xml');
  const xml = content.toString('utf8');
  const rows = xml.match(/<table:table-row[\s\S]*?<\/table:table-row>/g) || [];
  return rows.map((r) => {
    const cells = [];
    const re = /<table:table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-cell>)/g;
    let m;
    while ((m = re.exec(r))) {
      const attrs = m[1] || '';
      const rep = /number-columns-repeated="(\d+)"/.exec(attrs);
      const n = rep ? Math.min(+rep[1], 50) : 1;
      const val = (m[2] || '').replace(/<[^>]+>/g, '').trim();
      for (let i = 0; i < n; i++) cells.push(val);
    }
    return cells;
  });
}

// 調查點位只有縣市鄉鎮（「芎林鄉」範圍太大），但有經緯度。
// 用門架里程線反推「這個點在國道幾號的第幾公里」，這才是開車的人真正需要的定位。
// 只有 國1／國3／國5／國3甲 有門架資料；國2/4/6/8/10 查無里程參考，就不標里程（不臆測）。
const SURVEY_FW_TO_CODE = { '1': '01F', '3': '03F', '5': '05F', '3甲': '03A' };
const SURVEY_FW_LABEL = {
  '1': '國道1號', '2': '國道2號', '3': '國道3號', '3甲': '國道3甲',
  '4': '國道4號', '5': '國道5號', '6': '國道6號', '8': '國道8號', '10': '國道10號',
};

/** 把國道中心線加密成每 0.1 公里一點，供最近點查詢 */
function densify(index, code) {
  const pts = index.M.get(code);
  if (!pts || pts.length < 2) return null;
  const out = [];
  const end = pts[pts.length - 1].k;
  for (let k = pts[0].k; k <= end; k += 0.1) {
    const c = kToCoord(index.M, code, k);
    if (c) out.push({ k: Math.round(k * 10) / 10, lon: c[0], lat: c[1] });
  }
  return out;
}

/** 兩點距離（公尺，台灣緯度下的近似平面距離，夠用） */
function metersBetween(lon1, lat1, lon2, lat2) {
  const dx = (lon1 - lon2) * 101000; // 約 111320 * cos(24°)
  const dy = (lat1 - lat2) * 110900;
  return Math.sqrt(dx * dx + dy * dy);
}

function buildSurveyPoints(flowerSpecies, index, colorBySpecies) {
  const rows = readOdsRows(path.join(RAW, 'freeway-plants.ods'));
  if (!rows.length) return { points: [], total: 0 };
  // 先把有門架的國道加密成中心線，之後拿來反推里程
  const lines = {};
  for (const [fwNum, code] of Object.entries(SURVEY_FW_TO_CODE)) {
    const d = densify(index, code);
    if (d) lines[fwNum] = d;
  }
  const header = rows[0];
  const col = (n) => header.findIndex((h) => h === n);
  const ci = { sp: col('物種名'), lat: col('緯度'), lon: col('經度'), fw: col('國道編號'), city: col('調查地縣市'), town: col('調查地鄉鎮'), date: col('調查日期') };
  const wanted = new Set(flowerSpecies);
  const points = [];
  for (const r of rows.slice(1)) {
    const sp = (r[ci.sp] || '').trim();
    if (!wanted.has(sp)) continue;
    const lat = parseFloat(r[ci.lat]), lon = parseFloat(r[ci.lon]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (lon < 119 || lon > 122.5 || lat < 21.5 || lat > 26.5) continue;
    const fwNum = (r[ci.fw] || '').trim();

    // 反推里程：找中心線上離這個點最近的位置
    let km = null, offset = null;
    const line = lines[fwNum];
    if (line) {
      let best = Infinity, bestK = null;
      for (const v of line) {
        const d = metersBetween(lon, lat, v.lon, v.lat);
        if (d < best) { best = d; bestK = v.k; }
      }
      // 離國道超過 3 公里的點，可能是資料誤差或非沿線調查，就不標里程
      if (bestK != null && best <= 3000) { km = bestK; offset = Math.round(best); }
    }

    points.push({
      species: sp, lon: Math.round(lon * 1e6) / 1e6, lat: Math.round(lat * 1e6) / 1e6,
      freeway: fwNum,
      freewayLabel: SURVEY_FW_LABEL[fwNum] || (fwNum ? `國道${fwNum}` : ''),
      county: (r[ci.city] || '').trim(),
      city: (r[ci.town] || '').trim(),
      color: colorBySpecies?.get(sp) || '',
      km, offset,
    });
  }
  return { points, total: rows.length - 1 };
}

// ── 執行 ────────────────────────────────────────────────
console.log('國道花廊資料管線');
const index = buildMileageIndex();
console.log("  門架里程索引：", [...index.M.entries()].map(([k, v]) => `${FREEWAY_LABEL[k] || k} ${v.length}點`).join("、"));

const { features, entries } = buildFlowerCorridor(index);
console.log(`  四季景觀：${entries.length} 種賞花樹種，畫出 ${features.length} 段國道花廊`);

const speciesNames = [...new Set(entries.map((e) => e.species))];
const colorBySpecies = new Map(entries.map((e) => [e.species, e.color]));
let survey = { points: [], total: 0 };
try {
  survey = buildSurveyPoints(speciesNames, index, colorBySpecies);
  console.log(`  植物生態調查：${survey.total} 筆中，篩出賞花樹種點位 ${survey.points.length} 筆`);
} catch (e) {
  console.warn('  ⚠️ 植物生態調查資料讀取失敗：', e.message);
}

const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  corridor: { type: 'FeatureCollection', features },
  entries,
  surveyPoints: survey.points,
  sources: [
    { name: '交通部高速公路局「高速公路四季景觀」', url: 'https://data.gov.tw/dataset/48553', year: 2024, license: '政府資料開放授權條款第1版' },
    { name: '交通部高速公路局「高速公路植物生態調查資料」', url: 'https://data.gov.tw/dataset/31289', year: 2024, license: '政府資料開放授權條款第1版' },
    { name: '交通部高速公路局「國道計費門架座標及里程牌價表」（里程換算座標用）', url: 'https://data.gov.tw/dataset/21165', year: 2025, license: '政府資料開放授權條款第1版' },
  ],
  note: '花廊線條係以國道計費門架里程座標線性內插而成，為沿國道之近似位置，非精確道路中心線；花期為官方整理之常年花期，實際花期可能因天氣狀況而改變。',
};
fs.writeFileSync(path.join(OUT, 'freeway.json'), JSON.stringify(payload));
console.log(`  輸出 public/data/freeway.json（${(JSON.stringify(payload).length / 1e6).toFixed(2)} MB）`);
