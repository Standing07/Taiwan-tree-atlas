import { Link } from 'react-router-dom';
import type { Tree } from '../types';
import { speciesColorCss } from '../lib/species';

interface Props {
  tree: Tree;
  sourceLabel: string;
  onClose: () => void;
}

export default function TreeCard({ tree, sourceLabel, onClose }: Props) {
  const gmaps = `https://www.google.com/maps/search/?api=1&query=${tree.lat},${tree.lon}`;
  return (
    <div className="absolute z-20 left-3 right-3 bottom-3 sm:left-auto sm:right-3 sm:bottom-3 sm:w-80 bg-white rounded-2xl shadow-2xl overflow-hidden">
      <div className="h-1.5" style={{ background: speciesColorCss(tree.species) }} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-lg font-bold text-canopy">{tree.species || '未鑑定樹種'}</div>
            <div className="text-sm text-gray-500">{[tree.cityName, tree.district].filter(Boolean).join(' ')}</div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none px-1" aria-label="關閉">×</button>
        </div>
        {tree.road && <div className="mt-1 text-sm text-gray-700">{tree.road}</div>}
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <Stat label="樹高" value={tree.height != null ? `${tree.height} m` : '—'} />
          <Stat label="胸徑" value={tree.dbh != null ? `${tree.dbh} cm` : '—'} />
        </div>
        <div className="mt-3 flex gap-2">
          <Link
            to={`/tree/${encodeURIComponent(tree.id)}`}
            className="flex-1 text-center bg-canopy text-white rounded-xl py-2 text-sm font-medium hover:bg-leaf transition"
          >
            🌳 打開樹洞
          </Link>
          <a
            href={gmaps} target="_blank" rel="noreferrer"
            className="flex-1 text-center border border-gray-300 rounded-xl py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
          >
            在 Google Maps 開啟
          </a>
        </div>
        <div className="mt-2 text-[11px] text-gray-400 leading-tight">
          資料來源：{sourceLabel}・編號 {tree.id}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-lg px-3 py-2">
      <div className="text-[11px] text-gray-400">{label}</div>
      <div className="font-semibold text-gray-800">{value}</div>
    </div>
  );
}
