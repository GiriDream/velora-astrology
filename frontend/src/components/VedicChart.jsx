import React from 'react';

const PLANET_ABBR = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
};

const SIGN_ABBR = ['Ar', 'Ta', 'Ge', 'Cn', 'Le', 'Vi', 'Li', 'Sc', 'Sg', 'Cp', 'Aq', 'Pi'];

// South Indian 4x4 grid mapping: [row, col] -> signIndex (0=Aries..11=Pisces)
const SOUTH_GRID_CELLS = [
  { r: 0, c: 0, sign: 11 }, { r: 0, c: 1, sign: 0 }, { r: 0, c: 2, sign: 1 }, { r: 0, c: 3, sign: 2 },
  { r: 1, c: 0, sign: 10 },                                                 { r: 1, c: 3, sign: 3 },
  { r: 2, c: 0, sign: 9 },                                                  { r: 2, c: 3, sign: 4 },
  { r: 3, c: 0, sign: 8 }, { r: 3, c: 1, sign: 7 }, { r: 3, c: 2, sign: 6 }, { r: 3, c: 3, sign: 5 },
];

// North Indian house centers in a 400x400 SVG coordinate space (Houses 1..12)
const NORTH_HOUSE_POS = {
  1:  { x: 200, y: 95,  sx: 200, sy: 158 },
  2:  { x: 100, y: 45,  sx: 100, sy: 82 },
  3:  { x: 45,  y: 100, sx: 82,  sy: 100 },
  4:  { x: 95,  y: 200, sx: 158, sy: 200 },
  5:  { x: 45,  y: 300, sx: 82,  sy: 300 },
  6:  { x: 100, y: 355, sx: 100, sy: 318 },
  7:  { x: 200, y: 305, sx: 200, sy: 242 },
  8:  { x: 300, y: 355, sx: 300, sy: 318 },
  9:  { x: 355, y: 300, sx: 318, sy: 300 },
  10: { x: 305, y: 200, sx: 242, sy: 200 },
  11: { x: 355, y: 100, sx: 318, sy: 100 },
  12: { x: 300, y: 45,  sx: 300, sy: 82 },
};

function formatPlanetTag(name, pObj) {
  const abbr = PLANET_ABBR[name] || name.slice(0, 2);
  let suffix = '';
  if (pObj?.retrograde) suffix += '(R)';
  if (pObj?.dignity === 'exalted') suffix += '↑';
  if (pObj?.dignity === 'debilitated') suffix += '↓';
  return `${abbr}${suffix}`;
}

export default function VedicChart({ chart, style = 'south', title = 'D1 Rasi' }) {
  if (!chart || !chart.houses) return null;

  const ascSign = chart.ascendant?.sign ?? 0;

  if (style === 'north') {
    return (
      <div className="w-full max-w-[420px] mx-auto">
        <svg viewBox="0 0 400 400" className="w-full h-auto rounded-xl bg-cosmos-950/90 border border-amber-500/30 shadow-inner">
          {/* Outer square */}
          <rect x="8" y="8" width="384" height="384" fill="none" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Diagonals */}
          <line x1="8" y1="8" x2="392" y2="392" stroke="#f59e0b" strokeOpacity="0.35" strokeWidth="1.2" />
          <line x1="392" y1="8" x2="8" y2="392" stroke="#f59e0b" strokeOpacity="0.35" strokeWidth="1.2" />
          {/* Inner diamond */}
          <polygon points="200,8 392,200 200,392 8,200" fill="none" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.5" />

          {chart.houses.map((h) => {
            const pos = NORTH_HOUSE_POS[h.house];
            const labels = (h.planets || []).map((pl) => formatPlanetTag(pl, chart.planets?.[pl]));
            const line1 = labels.slice(0, 3).join(' ');
            const line2 = labels.slice(3, 6).join(' ');
            const line3 = labels.slice(6).join(' ');
            return (
              <g key={h.house}>
                {/* Rasi number (1..12) */}
                <text
                  x={pos.sx}
                  y={pos.sy}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-amber-400/80 text-[10px] font-semibold"
                >
                  {h.sign + 1}
                </text>
                {h.house === 1 && (
                  <text x={pos.x} y={pos.y - 24} textAnchor="middle" className="fill-emerald-400 text-[9px] font-bold">
                    LAGNA
                  </text>
                )}
                <text x={pos.x} y={pos.y - 4} textAnchor="middle" className="fill-slate-100 text-[12px] font-semibold">
                  {line1}
                </text>
                {line2 && (
                  <text x={pos.x} y={pos.y + 12} textAnchor="middle" className="fill-slate-100 text-[12px] font-semibold">
                    {line2}
                  </text>
                )}
                {line3 && (
                  <text x={pos.x} y={pos.y + 28} textAnchor="middle" className="fill-slate-100 text-[12px] font-semibold">
                    {line3}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <p className="text-center text-xs text-slate-400 mt-2">
          {title} • North Indian (Diamond) • Lagna: <strong className="text-slate-200">{chart.ascendant?.signName}</strong>
          {chart.rasi?.signName ? <> • Rasi: <strong className="text-amber-300">{chart.rasi.signName}</strong></> : null}
        </p>
      </div>
    );
  }

  // South Indian 4x4 grid
  const bySign = new Map();
  chart.houses.forEach((h) => bySign.set(h.sign, h));

  return (
    <div className="w-full max-w-[420px] mx-auto">
      <div className="grid grid-cols-4 grid-rows-4 aspect-square rounded-xl overflow-hidden border border-amber-500/40 bg-cosmos-950/90">
        {Array.from({ length: 16 }, (_, idx) => {
          const r = Math.floor(idx / 4);
          const c = idx % 4;
          // Center 2x2 cell
          if (r === 1 && c === 1) {
            return (
              <div
                key="center"
                className="col-span-2 row-span-2 flex flex-col items-center justify-center p-3 text-center border border-amber-500/20 bg-cosmos-900/60"
              >
                <span className="text-xs uppercase tracking-widest text-amber-400 font-semibold">{title}</span>
                <span className="text-sm font-bold text-slate-100 mt-1">{chart.ascendant?.signName} Lagna</span>
                {chart.rasi?.signName && (
                  <span className="text-xs text-slate-400 mt-0.5">Rasi: {chart.rasi.signName}</span>
                )}
                <span className="text-[11px] text-slate-500 mt-2">South Indian Style</span>
              </div>
            );
          }
          if ((r === 1 && c === 2) || (r === 2 && (c === 1 || c === 2))) {
            return null;
          }
          const cellMeta = SOUTH_GRID_CELLS.find((cell) => cell.r === r && cell.c === c);
          const h = bySign.get(cellMeta.sign);
          const isAsc = cellMeta.sign === ascSign;
          return (
            <div
              key={`${r}-${c}`}
              className={`relative p-1.5 border border-amber-500/25 flex flex-col justify-between ${
                isAsc ? 'bg-amber-500/10' : ''
              }`}
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-amber-400/75 font-medium">{SIGN_ABBR[cellMeta.sign]}</span>
                {isAsc && (
                  <span className="px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[9px]">
                    As
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1 mt-1">
                {(h?.planets || []).map((pl) => {
                  const pObj = chart.planets?.[pl];
                  const color = pObj?.dignity === 'exalted'
                    ? 'text-emerald-300'
                    : pObj?.dignity === 'debilitated'
                      ? 'text-rose-300'
                      : 'text-slate-100';
                  return (
                    <span key={pl} className={`text-[11px] font-semibold ${color}`}>
                      {formatPlanetTag(pl, pObj)}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
