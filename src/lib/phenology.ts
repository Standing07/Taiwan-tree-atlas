// 物候表：常見行道樹的「常年花期／變色期」與花色。
//
// ⚠️ 重要：這是**常年花期**（多年來的一般時間），不是今年的實際花況。
// 實際花期可能因天氣狀況而改變（暖冬提早、寒流延後、南北差異）。
// UI 一律標示「常年花期」，不可寫成「現在開花中」。
//
// 花色主要引用：臺南市政府「喬木花色花期表」附表四／附表五（政府公開文件）。
// 花期月份逐筆標示來源於 source 欄位。查不到可靠來源者，不填 months（不臆測），
// 該樹種就不會出現在花季模式裡，但仍可正常瀏覽。

export type PhenoKind = 'bloom' | 'foliage'; // 開花 / 變色

export interface PhenoEntry {
  /** 顯示名稱 */
  name: string;
  /** 資料庫中可能出現的別名寫法（含異體字） */
  aliases: string[];
  kind: PhenoKind;
  /** 常年花期／變色期月份（1-12）。查無可靠來源則留空陣列，不臆測。 */
  months: number[];
  /** 花色描述（中文） */
  colorName: string;
  /** 地圖上色用 */
  hex: string;
  /** 特定月份改用不同顏色（例如台灣欒樹由黃花轉紅果） */
  hexByMonth?: Record<number, string>;
  /** 只比對完全相同的名稱，不做部分比對 */
  exact?: boolean;
  /** 同一種樹在其他月份另有變色期（例如大花紫薇夏天開花、冬天葉轉紅） */
  foliage?: { months: number[]; colorName: string; hex: string; source: string };
  /** 月份資料來源 */
  source: string;
  /** 補充說明（例如各方資料不一致） */
  note?: string;
}

export const PHENOLOGY: PhenoEntry[] = [
  {
    name: '山櫻花',
    aliases: ['山櫻花', '山櫻', '重瓣山櫻花', '櫻花', '富士櫻', '吉野櫻', '河津櫻', '八重櫻'],
    kind: 'bloom', months: [1, 2, 3],
    colorName: '緋紅至粉紅', hex: '#e2779f',
    source: '臺北市政府「陽明山花季」歷年期程（2026 年為 2/5–3/15）',
    note: '山櫻花偏早（1–2 月），吉野櫻、富士櫻偏晚（3 月）。',
  },
  {
    name: '洋紅風鈴木',
    aliases: ['洋紅風鈴木', '紅花風鈴木'],
    kind: 'bloom', months: [1, 2, 3],
    colorName: '洋紅、粉紅', hex: '#e0559b',
    source: '臺灣景觀植物介紹（錫瑠環境綠化基金會）等整理：約 1–2 月開花，2 月底至 3 月初盛開',
    note: '各地資料 1–4 月不一，中南部偏早。',
  },
  {
    name: '黃花風鈴木',
    aliases: ['黃花風鈴木', '黃金風鈴木', '風鈴木', '毛風鈴木', '銀鱗風鈴木'],
    kind: 'bloom', months: [3, 4],
    colorName: '金黃', hex: '#f7c331',
    source: '健行筆記「開花筆記」2026 年報導：3 月初為盛開季節',
  },
  {
    name: '苦楝',
    aliases: ['苦楝', '楝樹'],
    kind: 'bloom', months: [2, 3, 4],
    colorName: '淡紫', hex: '#a48ad4',
    source: '花期 2–4 月（園藝資料整理）；花色引臺南市政府喬木花色表「淡紫色」',
  },
  {
    name: '木棉',
    aliases: ['木棉', '吉貝木棉'],
    kind: 'bloom', months: [3, 4],
    colorName: '橙紅', hex: '#ef6c1a',
    source: '國立臺南大學植物網「木棉－英雄樹」：3–4 月開花；花色引臺南市政府表「橙黃色」',
  },
  {
    name: '印度紫檀',
    aliases: ['印度紫檀', '菲律賓紫檀'],
    kind: 'bloom', months: [5, 6],
    colorName: '黃', hex: '#f0b429',
    source: '園藝資料整理：花期約 5–6 月；花色引臺南市政府表「黃色」',
    note: '花期極短，常一夜盛開後數日凋謝。',
  },
  {
    name: '阿勃勒',
    aliases: ['阿勃勒'],
    kind: 'bloom', months: [5, 6],
    colorName: '金黃（黃金雨）', hex: '#f5d020',
    source: '媒體與地方政府花季報導整理：5 月中至 6 月為花季；花色引臺南市政府表「金黃色」',
  },
  {
    name: '鳳凰木',
    aliases: ['鳳凰木'],
    kind: 'bloom', months: [5, 6, 7],
    colorName: '艷紅', hex: '#e03131',
    source: '園藝資料整理：夏季 5–7 月開花；花色引臺南市政府表「紅色」',
  },
  {
    name: '大花紫薇',
    aliases: ['大花紫薇'],
    kind: 'bloom', months: [5, 6, 7],
    colorName: '紫', hex: '#9b5bc4',
    foliage: { months: [12, 1], colorName: '轉深紅', hex: '#a33a22', source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）' },
    source: '園藝資料整理：花期 5–7 月；花色引臺南市政府表「紫色」',
  },
  {
    name: '紫薇',
    aliases: ['紫薇', '白花紫薇'],
    kind: 'bloom', months: [5, 6, 7, 8, 9],
    colorName: '桃紫', hex: '#c86fc9',
    source: '園藝資料整理：花期 5–9 月',
  },
  {
    name: '白千層',
    aliases: ['白千層'],
    kind: 'bloom', months: [7, 8, 9, 10, 11],
    colorName: '白（瓶刷狀）', hex: '#cfc9ad',
    source: '農業知識入口網等整理：花期約 7–11 月，部分資料記為 5–11 月二次開花',
    note: '各方資料範圍不一致，此處取交集偏保守。',
  },
  {
    name: '臺灣欒樹',
    aliases: ['臺灣欒樹', '台灣欒樹', '欒樹'],
    kind: 'bloom', months: [8, 9, 10, 11],
    colorName: '黃花轉紅褐蒴果', hex: '#f2c14e',
    hexByMonth: { 8: '#f2c14e', 9: '#f2c14e', 10: '#d1495b', 11: '#b03a4b' },
    source: '農業知識入口網（農業部）：花期 8–10 月、果期 9–11 月；花色引臺南市政府表「黃色，果紫紅色」',
    note: '9 月滿樹黃花，10 月起轉為紅褐色蒴果，是一年兩種面貌的樹。',
  },
  {
    name: '黑板樹',
    aliases: ['黑板樹'],
    kind: 'bloom', months: [11, 12],
    colorName: '黃白（氣味濃）', hex: '#ddd8c4',
    source: '自由時報、科學月刊關於黑板樹開花之報導：年底前後開花；另有資料記 9–11 月',
    note: '開花時氣味強烈，是常被投訴的樹種。',
  },
  {
    name: '楓香',
    aliases: ['楓香'],
    kind: 'foliage', months: [11, 12, 1],
    colorName: '轉紅', hex: '#d1421f',
    source: '國立自然科學博物館植物園資料：花期 2–3 月（不顯目），秋天以後葉轉紅',
    note: '變色時間受海拔與寒流影響極大，平地常延到 12 月至隔年 1 月。',
  },
  {
    name: '落羽松',
    aliases: ['落羽松', '落羽杉'],
    kind: 'foliage', months: [11, 12, 1],
    colorName: '轉黃橙至紅褐', hex: '#c1653a',
    source: '媒體 2026 年落羽松季報導整理：11–12 月轉黃，入冬轉橙紅',
  },
  {
    name: '烏桕',
    aliases: ['烏桕', '烏臼'],
    kind: 'foliage', months: [11, 12, 1],
    colorName: '轉黃紅', hex: '#d97706',
    source: '農業知識入口網：低海拔冬季落葉變色樹種，落葉前轉黃',
  },
  {
    name: '黃連木',
    aliases: ['黃連木'],
    kind: 'foliage', months: [11, 12, 1],
    colorName: '轉紅橙', hex: '#c2410c',
    source: '農業知識入口網：冬季變色之台灣原生樹種',
  },
  // 以下各筆的月份與顏色取自國道花廊同一份官方資料，讓「市區道路」與「國道」的花期對得起來。
  // exact：只收同名樹種——「小葉欖仁」不是「欖仁」、「紅花鐵刀木」不是「鐵刀木」。
  {
    name: '羊蹄甲', aliases: ['羊蹄甲'], exact: true,
    kind: 'bloom', months: [3, 4],
    colorName: '粉紅', hex: '#e79ab6',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '流蘇', aliases: ['流蘇', '流蘇樹'], exact: true,
    kind: 'bloom', months: [4],
    colorName: '白', hex: '#d9d6c6',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '珊瑚刺桐', aliases: ['珊瑚刺桐'], exact: true,
    kind: 'bloom', months: [4, 5],
    colorName: '紅', hex: '#c9382b',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '盾柱木', aliases: ['盾柱木'], exact: true,
    kind: 'bloom', months: [7, 8, 9, 10],
    colorName: '黃', hex: '#e6b422',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '海檬果', aliases: ['海檬果'], exact: true,
    kind: 'bloom', months: [5, 6, 7, 8, 9, 10, 11],
    colorName: '白', hex: '#d5d3c4',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '鐵刀木', aliases: ['鐵刀木'], exact: true,
    kind: 'bloom', months: [9, 10],
    colorName: '黃', hex: '#dfae1f',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '美人樹', aliases: ['美人樹'], exact: true,
    kind: 'bloom', months: [10, 11],
    colorName: '粉紅', hex: '#df7fa6',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '洋紫荊', aliases: ['洋紫荊'], exact: true,
    kind: 'bloom', months: [11, 12, 1, 2],
    colorName: '白', hex: '#d8cfd2',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '艷紫荊', aliases: ['艷紫荊', '豔紫荊'], exact: true,
    kind: 'bloom', months: [10, 11, 12, 1, 2, 3],
    colorName: '紫', hex: '#a04a9a',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '黃槐', aliases: ['黃槐'], exact: true,
    kind: 'bloom', months: [11, 12, 1, 2, 3],
    colorName: '黃', hex: '#eab92d',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '杜鵑', aliases: ['杜鵑'], exact: true,
    kind: 'bloom', months: [3, 4],
    colorName: '紅、白、桃紅', hex: '#d9527c',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '無患子', aliases: ['無患子'], exact: true,
    kind: 'foliage', months: [11, 12, 1, 2],
    colorName: '落葉前變色', hex: '#d49a24',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  {
    name: '欖仁', aliases: ['欖仁', '欖仁樹'], exact: true,
    kind: 'foliage', months: [12, 1],
    colorName: '轉深紅', hex: '#9c2f22',
    source: '交通部高速公路局「高速公路四季景觀」（政府資料開放平臺 48553，2024）',
  },
  // 以下有花色（臺南市政府表）但查無可靠花期月份來源，故不納入花季模式：
  // 水黃皮（紫紅色）、火焰木（橙紅色）、藍花楹（藍色）、掌葉蘋婆（暗紅色）、
  // 光臘樹（白色）、茄苳（黃綠色）、樟樹（黃綠色）
];

/** 樹種名 → 物候資料（做別名比對，長名優先避免「風鈴木」誤蓋「洋紅風鈴木」） */
const lookup = new Map<string, PhenoEntry>();
for (const e of PHENOLOGY) for (const a of e.aliases) lookup.set(a, e);

export function phenoFor(species: string | null): PhenoEntry | null {
  if (!species) return null;
  const exact = lookup.get(species.trim());
  if (exact) return exact;
  // 退而求其次：找最長的相符別名（避免短名誤判）
  let best: PhenoEntry | null = null;
  let bestLen = 0;
  for (const [alias, entry] of lookup) {
    if (entry.exact) continue;
    if (species.includes(alias) && alias.length > bestLen) { best = entry; bestLen = alias.length; }
  }
  return best;
}

/** 這種樹在該月的樣子（開花或變色）；那個月沒有就回 null */
export function phenoAt(e: PhenoEntry | null, month: number): { kind: PhenoKind; colorName: string; hex: string } | null {
  if (!e) return null;
  if (e.months.includes(month)) return { kind: e.kind, colorName: e.colorName, hex: phenoHex(e, month) };
  if (e.foliage?.months.includes(month)) return { kind: 'foliage', colorName: e.foliage.colorName, hex: e.foliage.hex };
  return null;
}

/** 某月份會開花／變色的所有物候項目 */
export function phenoForMonth(month: number): PhenoEntry[] {
  return PHENOLOGY.filter((e) => e.months.includes(month));
}

/** 該月份要用的顏色（台灣欒樹之類會隨月份換色） */
export function phenoHex(e: PhenoEntry, month: number): string {
  return e.hexByMonth?.[month] ?? e.hex;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export const MONTH_LABEL = ['', '1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
