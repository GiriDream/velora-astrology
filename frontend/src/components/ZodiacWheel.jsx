import React from 'react';

const SIGNS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const PLANETS = [
  { a: 20, r: 148, c: '#fbbf24', s: 6 },   // Sun
  { a: 75, r: 128, c: '#e2e8f0', s: 5 },   // Moon
  { a: 128, r: 150, c: '#fb7185', s: 5 },  // Mars
  { a: 176, r: 132, c: '#34d399', s: 4.5 },// Mercury
  { a: 221, r: 150, c: '#fcd34d', s: 6.5 },// Jupiter
  { a: 262, r: 128, c: '#f0abfc', s: 5 },  // Venus
  { a: 305, r: 148, c: '#818cf8', s: 5.5 },// Saturn
  { a: 345, r: 130, c: '#94a3b8', s: 4.5 },// Rahu
];

const polar = (cx, cy, r, deg) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

export default function ZodiacWheel({ className = '' }) {
  const C = 260;
  return (
    <svg
      viewBox="0 0 520 520"
      className={className}
      role="img"
      aria-label="Decorative sidereal zodiac wheel with a sample North Indian chart at the centre"
    >
      <defs>
        <radialGradient id="zw-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7c5cff" stopOpacity=".35" />
          <stop offset="60%" stopColor="#7c5cff" stopOpacity=".08" />
          <stop offset="100%" stopColor="#7c5cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="zw-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#7c5cff" />
        </linearGradient>
      </defs>

      <circle cx={C} cy={C} r="250" fill="url(#zw-core)" />

      {/* Zodiac ring (rotates slowly) */}
      <g className="animate-spin-slow" style={{ transformOrigin: '260px 260px' }}>
        <circle cx={C} cy={C} r="248" fill="none" stroke="url(#zw-ring)" strokeWidth="1.4" opacity=".75" />
        <circle cx={C} cy={C} r="200" fill="none" stroke="url(#zw-ring)" strokeWidth="1" opacity=".5" />
        {SIGNS.map((g, i) => {
          const edge1 = polar(C, C, 200, i * 30);
          const edge2 = polar(C, C, 248, i * 30);
          const mid = polar(C, C, 224, i * 30 + 15);
          return (
            <g key={g}>
              <line x1={edge1.x} y1={edge1.y} x2={edge2.x} y2={edge2.y} stroke="rgb(var(--line))" strokeOpacity=".55" />
              <text
                x={mid.x}
                y={mid.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-amber-300"
                style={{ fontSize: 20, fontFamily: '"Segoe UI Symbol","Noto Sans Symbols 2","Apple Symbols",sans-serif' }}
              >
                {g}&#xFE0E;
              </text>
            </g>
          );
        })}
      </g>

      {/* Nakshatra ticks (counter-rotates) */}
      <g className="animate-spin-rev" style={{ transformOrigin: '260px 260px' }}>
        <circle cx={C} cy={C} r="184" fill="none" stroke="rgb(var(--line))" strokeOpacity=".5" strokeDasharray="2 5" />
        {Array.from({ length: 27 }).map((_, i) => {
          const p1 = polar(C, C, 178, (i * 360) / 27);
          const p2 = polar(C, C, 190, (i * 360) / 27);
          return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="rgb(var(--line))" strokeOpacity=".7" />;
        })}
      </g>

      {/* Planet orbit */}
      <g className="animate-spin-slow" style={{ transformOrigin: '260px 260px', animationDuration: '260s' }}>
        <circle cx={C} cy={C} r="140" fill="none" stroke="rgb(var(--line))" strokeOpacity=".25" />
        {PLANETS.map((p, i) => {
          const pos = polar(C, C, p.r, p.a);
          return (
            <g key={i}>
              <circle cx={pos.x} cy={pos.y} r={p.s * 2.4} fill={p.c} opacity=".13" />
              <circle cx={pos.x} cy={pos.y} r={p.s} fill={p.c} />
            </g>
          );
        })}
      </g>

      {/* Centre: sample North Indian chart */}
      <rect x="180" y="180" width="160" height="160" rx="6" className="fill-cosmos-900/80 stroke-amber-400/60" strokeWidth="1.2" />
      <line x1="180" y1="180" x2="340" y2="340" className="stroke-amber-400/40" />
      <line x1="340" y1="180" x2="180" y2="340" className="stroke-amber-400/40" />
      <polygon points="260,180 340,260 260,340 180,260" fill="none" className="stroke-amber-400/60" strokeWidth="1.2" />
      {[
        { x: 260, y: 218, t: 'Asc' },
        { x: 218, y: 196, t: 'Ju' },
        { x: 302, y: 196, t: 'Mo' },
        { x: 220, y: 260, t: 'Sa' },
        { x: 300, y: 260, t: 'Su' },
        { x: 260, y: 302, t: 'Ve' },
      ].map((h) => (
        <text key={h.t} x={h.x} y={h.y} textAnchor="middle" dominantBaseline="central" className="fill-slate-100" style={{ fontSize: 11, fontWeight: 600 }}>
          {h.t}
        </text>
      ))}
      <circle cx={C} cy={C} r="3" className="fill-amber-300 animate-twinkle" />
    </svg>
  );
}
