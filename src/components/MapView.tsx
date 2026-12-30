import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

export interface MapPoint {
  i: number;        // 在城市 columnar 陣列中的索引
  position: [number, number];
  color: [number, number, number];
  height: number;   // 公尺（估計或實測）
}

interface Props {
  points: MapPoint[];
  mode: '2d' | '3d';
  center: [number, number];
  zoom: number;
  flyTo?: { center: [number, number]; zoom: number } | null;
  onSelectTree: (i: number) => void;
  /** 國道花廊：沿國道的賞花路段線條（GeoJSON），null = 不顯示 */
  corridor?: GeoJSON.FeatureCollection | null;
  /** 國道賞花樹種的實地調查點位 */
  corridorPoints?: GeoJSON.FeatureCollection | null;
  onSelectCorridor?: (props: Record<string, unknown>) => void;
}

const BASE_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const PT_SRC = 'trees-pts';
const POLY_SRC = 'trees-poly';
const PT_LAYER = 'trees-2d';
const EXT_LAYER = 'trees-3d';
const COR_SRC = 'corridor';
const CORPT_SRC = 'corridor-pts';
const COR_LAYER = 'corridor-line';
const COR_GLOW = 'corridor-glow';
const CORPT_LAYER = 'corridor-points';
const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

const hex = (c: [number, number, number]) =>
  '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

// 每棵樹一個 Point，顏色與高度放進 properties，供 MapLibre 資料驅動樣式用。
function toPointFC(points: MapPoint[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: p.position },
      properties: { i: p.i, color: hex(p.color), h: p.height },
    })),
  };
}

// 3D 用：把每棵樹畫成一個約 3 公尺的小方柱底面。
function toPolyFC(points: MapPoint[]): GeoJSON.FeatureCollection {
  const d = 0.000018; // ~2m（依緯度略有差異，示意足夠）
  return {
    type: 'FeatureCollection',
    features: points.map((p) => {
      const [x, y] = p.position;
      return {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d],
          ]],
        },
        properties: { i: p.i, color: hex(p.color), h: Math.max(p.height, 1.5) },
      };
    }),
  };
}

// 把底圖（OpenFreeMap liberty）調成紙本地圖的暖色，樹的顏色才是主角。
// 只動底圖圖層；依圖層 id 判斷是水、綠地、建物還是道路。
function warmBasemap(map: maplibregl.Map) {
  for (const l of map.getStyle().layers) {
    const id = l.id;
    try {
      if (l.type === 'background') map.setPaintProperty(id, 'background-color', '#f3e8d2');
      else if (l.type === 'raster') map.setPaintProperty(id, 'raster-opacity', 0.25);
      else if (l.type === 'fill') {
        if (/water|ocean|lake/.test(id)) map.setPaintProperty(id, 'fill-color', '#a9c3bd');
        else if (/wood|forest/.test(id)) map.setPaintProperty(id, 'fill-color', '#c9cb9c');
        else if (/park|grass|cemetery|pitch|track|wetland/.test(id)) map.setPaintProperty(id, 'fill-color', '#d9d7ad');
        else if (/building/.test(id)) map.setPaintProperty(id, 'fill-color', '#e6d8bd');
        else if (/landuse|landcover|aeroway/.test(id)) map.setPaintProperty(id, 'fill-color', '#ece0c8');
      } else if (l.type === 'line') {
        if (/water|river/.test(id)) map.setPaintProperty(id, 'line-color', '#a9c3bd');
        else if (/casing/.test(id)) map.setPaintProperty(id, 'line-color', '#d5bf98');
        else if (/motorway|trunk/.test(id)) map.setPaintProperty(id, 'line-color', '#e3bd84');
        else if (/primary|secondary|tertiary/.test(id)) map.setPaintProperty(id, 'line-color', '#f0dcb4');
        else if (/road|street|minor|service|bridge|tunnel/.test(id)) map.setPaintProperty(id, 'line-color', '#fbf3e0');
      }
    } catch { /* 個別圖層不支援就跳過 */ }
  }
}

export default function MapView({ points, mode, center, zoom, flyTo, onSelectTree, corridor, corridorPoints, onSelectCorridor }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pointsRef = useRef(points);
  const modeRef = useRef(mode);
  const onSelectRef = useRef(onSelectTree);
  const onCorridorRef = useRef(onSelectCorridor);
  pointsRef.current = points;
  modeRef.current = mode;
  onSelectRef.current = onSelectTree;
  onCorridorRef.current = onSelectCorridor;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASE_STYLE,
      center,
      zoom,
      pitch: mode === '3d' ? 55 : 0,
      maxPitch: 75,
      attributionControl: false,
    });
    // 地圖出處放右下角（左下角會被資料面板蓋住），縮放鈕疊在它上面
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    mapRef.current = map;
    // 開發時方便在 console 操作地圖；正式打包不會包含這行
    if (import.meta.env.DEV) (window as unknown as { __map?: maplibregl.Map }).__map = map;

    // 加樹層一次（可能在 load / idle 多次觸發，用 getLayer 防重複）。
    // 不依賴一次性的 'load'：這個預覽環境常在 0×0 初始化導致 'load' 不觸發。
    const setup = () => {
      if (map.getSource(PT_SRC)) return; // 已建過就跳過
      try {
      warmBasemap(map);
      map.addSource(PT_SRC, { type: 'geojson', data: toPointFC([]) });
      map.addSource(POLY_SRC, { type: 'geojson', data: toPolyFC([]) });
      map.addLayer({
        id: PT_LAYER, type: 'circle', source: PT_SRC,
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 14, 4, 17, 7],
          'circle-opacity': 0.85,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 0, 16, 0.6],
          'circle-stroke-color': '#fdf7e9',
        },
      });
      map.addLayer({
        id: EXT_LAYER, type: 'fill-extrusion', source: POLY_SRC,
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.9,
        },
      });

      // 國道花廊：沿國道的賞花路段（線）＋實地調查點位
      map.addSource(COR_SRC, { type: 'geojson', data: EMPTY_FC });
      map.addSource(CORPT_SRC, { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: COR_GLOW, type: 'line', source: COR_SRC,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'hex'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 8, 10, 16, 14, 28],
          'line-opacity': 0.22, 'line-blur': 6,
        },
      });
      map.addLayer({
        id: COR_LAYER, type: 'line', source: COR_SRC,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'hex'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.5, 10, 5, 14, 9],
          'line-opacity': 0.95,
        },
      });
      map.addLayer({
        id: CORPT_LAYER, type: 'circle', source: CORPT_SRC,
        paint: {
          'circle-color': ['get', 'hex'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2, 12, 4, 16, 7],
          'circle-opacity': 0.9,
          'circle-stroke-width': 0.8, 'circle-stroke-color': '#fdf7e9',
        },
      });
      // 用加寬的框查詢，讓「點附近」也能選到樹（樹點很小）。
      const PAD = 7;
      map.on('click', (e) => {
        const { x, y } = e.point;
        const box: [maplibregl.PointLike, maplibregl.PointLike] = [[x - PAD, y - PAD], [x + PAD, y + PAD]];
        const layers = [PT_LAYER, EXT_LAYER].filter((l) => map.getLayer(l));
        const feats = map.queryRenderedFeatures(box, { layers });
        if (feats.length) { onSelectRef.current(Number(feats[0].properties!.i)); return; }
        // 沒點到市區行道樹，再看是不是點到國道花廊
        const corLayers = [COR_LAYER, CORPT_LAYER].filter((l) => map.getLayer(l));
        const cor = corLayers.length ? map.queryRenderedFeatures(box, { layers: corLayers }) : [];
        if (cor.length && onCorridorRef.current) onCorridorRef.current(cor[0].properties as Record<string, unknown>);
      });
      map.on('mousemove', (e) => {
        const { x, y } = e.point;
        const box: [maplibregl.PointLike, maplibregl.PointLike] = [[x - PAD, y - PAD], [x + PAD, y + PAD]];
        const layers = [PT_LAYER, EXT_LAYER].filter((l) => map.getLayer(l));
        map.getCanvas().style.cursor = map.queryRenderedFeatures(box, { layers }).length ? 'pointer' : '';
      });
      applyData();
      applyMode();
      } catch { /* 樣式尚未就緒，下次 idle 再試 */ }
    };
    map.on('load', setup);
    map.on('styledata', setup);
    map.on('idle', setup);
    // 保險：這個預覽環境的事件不穩，短暫輪詢直到樹層建立成功。
    const poll = setInterval(() => {
      setup();
      if (map.getSource(PT_SRC)) clearInterval(poll);
    }, 500);
    setTimeout(() => clearInterval(poll), 20000);

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);
    return () => { clearInterval(poll); ro.disconnect(); map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyData() {
    const map = mapRef.current;
    if (!map || !map.getSource(PT_SRC)) return;
    const pts = pointsRef.current;
    (map.getSource(PT_SRC) as maplibregl.GeoJSONSource).setData(toPointFC(pts));
    // 棵數很少時（例如桃園 12 月只有幾棵）把點放大，縮到整個縣市也看得到
    const few = pts.length < 500;
    map.setPaintProperty(PT_LAYER, 'circle-radius', ['interpolate', ['linear'], ['zoom'], 10, few ? 6 : 2, 14, few ? 7 : 4, 17, few ? 9 : 7]);
    // 3D 多邊形較重，只有在 3D 模式才建
    if (modeRef.current === '3d') {
      (map.getSource(POLY_SRC) as maplibregl.GeoJSONSource).setData(toPolyFC(pts));
    }
  }

  function applyMode() {
    const map = mapRef.current;
    if (!map || !map.getLayer(PT_LAYER)) return;
    const is3d = modeRef.current === '3d';
    // 樹柱實際只有約 4 公尺寬，遠看會消失：3D 模式下遠看仍用圓點，拉近到 15.5 級以上才換成樹柱
    map.setLayerZoomRange(PT_LAYER, 0, is3d ? 15.5 : 24);
    map.setLayerZoomRange(EXT_LAYER, is3d ? 15.5 : 0, 24);
    map.setLayoutProperty(EXT_LAYER, 'visibility', is3d ? 'visible' : 'none');
    if (is3d) (map.getSource(POLY_SRC) as maplibregl.GeoJSONSource).setData(toPolyFC(pointsRef.current));
    setBuildings(is3d);
    map.easeTo({ pitch: is3d ? 55 : 0, duration: 600 });
  }

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(PT_SRC)) return; // setup 尚未完成時，交給 setup 內的 applyData
    applyData();
    applyMode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, mode]);

  // 國道花廊資料同步（來源可能比 setup 晚到，故每次變動都嘗試寫入）
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const write = () => {
      const s1 = map.getSource(COR_SRC) as maplibregl.GeoJSONSource | undefined;
      const s2 = map.getSource(CORPT_SRC) as maplibregl.GeoJSONSource | undefined;
      if (!s1 || !s2) return false;
      s1.setData(corridor || EMPTY_FC);
      s2.setData(corridorPoints || EMPTY_FC);
      return true;
    };
    if (!write()) {
      const t = setInterval(() => { if (write()) clearInterval(t); }, 500);
      setTimeout(() => clearInterval(t), 20000);
      return () => clearInterval(t);
    }
  }, [corridor, corridorPoints]);

  function setBuildings(on: boolean) {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const has = map.getLayer('tree-atlas-buildings');
    if (on && !has) {
      try {
        map.addLayer({
          id: 'tree-atlas-buildings', type: 'fill-extrusion',
          source: 'openmaptiles', 'source-layer': 'building', minzoom: 13,
          paint: {
            'fill-extrusion-color': '#d8c7a6',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.5,
          },
        }, EXT_LAYER);
      } catch { /* 底圖若無此來源就略過 */ }
    } else if (!on && has) {
      map.removeLayer('tree-atlas-buildings');
    }
  }

  useEffect(() => {
    if (flyTo && mapRef.current) {
      mapRef.current.flyTo({ center: flyTo.center, zoom: flyTo.zoom, duration: 1200 });
    }
  }, [flyTo]);

  return <div ref={containerRef} className="absolute inset-0" />;
}
