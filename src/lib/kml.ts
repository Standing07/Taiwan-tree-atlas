import type { Tree } from '../types';

// 把篩選後的樹匯出成 KML，可匯入 Google My Maps。
// My Maps 每圖層上限 2,000 點，超過就截斷並提示。
export const KML_LIMIT = 2000;

export function treesToKml(trees: Tree[], title: string): { kml: string; truncated: boolean } {
  const truncated = trees.length > KML_LIMIT;
  const subset = trees.slice(0, KML_LIMIT);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const placemarks = subset.map((t) => `
    <Placemark>
      <name>${esc(t.species || '行道樹')}</name>
      <description>${esc([t.cityName, t.district, t.road].filter(Boolean).join(' '))}${t.height ? ` ・樹高 ${t.height}m` : ''}</description>
      <Point><coordinates>${t.lon},${t.lat},0</coordinates></Point>
    </Placemark>`).join('');
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(title)}</name>${placemarks}
  </Document>
</kml>`;
  return { kml, truncated };
}

export function downloadKml(kml: string, filename: string) {
  const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
