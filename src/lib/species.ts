// 樹種 → 顏色。常見樹種給手挑的辨識色，其餘用雜湊生成穩定色。
// 顏色以 [r,g,b] 回傳給 deck.gl 用。
const FIXED: Record<string, [number, number, number]> = {
  '榕樹': [46, 125, 50],
  '正榕': [46, 125, 50],
  '白千層': [156, 204, 101],
  '茄苳': [93, 64, 55],
  '台灣欒樹': [230, 145, 56],
  '臺灣欒樹': [230, 145, 56],
  '樟樹': [56, 142, 60],
  '黑板樹': [120, 144, 156],
  '大王椰子': [141, 110, 99],
  '阿勃勒': [251, 192, 45],
  '鳳凰木': [211, 47, 47],
  '木棉': [239, 108, 0],
  '欖仁': [124, 179, 66],
  '小葉欖仁': [104, 159, 56],
  '楓香': [216, 67, 21],
  '苦楝': [149, 117, 205],
  '台灣海棗': [161, 136, 127],
  '大葉欖仁': [124, 179, 66],
  '印度紫檀': [255, 167, 38],
  '掌葉蘋婆': [102, 187, 106],
  '菩提樹': [67, 160, 71],
};

const cache = new Map<string, [number, number, number]>();

export function speciesColor(species: string | null): [number, number, number] {
  if (!species) return [150, 150, 150];
  if (FIXED[species]) return FIXED[species];
  if (cache.has(species)) return cache.get(species)!;
  // 雜湊 → HSL（偏綠棕的樹色調），再轉 RGB
  let h = 0;
  for (let i = 0; i < species.length; i++) h = (h * 31 + species.charCodeAt(i)) % 360;
  const hue = (h % 130) + 60; // 60~190：黃綠～青綠
  const rgb = hslToRgb(hue / 360, 0.45, 0.42);
  cache.set(species, rgb);
  return rgb;
}

export function speciesColorCss(species: string | null): string {
  const [r, g, b] = speciesColor(species);
  return `rgb(${r},${g},${b})`;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
