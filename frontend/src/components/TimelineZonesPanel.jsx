import React, { useMemo, useState } from 'react';
import { CalendarRange, TrendingUp, AlertCircle, Zap, ChevronDown } from 'lucide-react';

const ZONE_STYLES = {
  green: {
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/30',
    bar: 'bg-emerald-400',
    cell: 'bg-emerald-400/75',
    label: 'Green zone: favourable',
  },
  yellow: {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    border: 'border-slate-700/50',
    bar: 'bg-amber-400',
    cell: 'bg-amber-400/40',
    label: 'Yellow zone: steady',
  },
  red: {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/30',
    bar: 'bg-rose-400',
    cell: 'bg-rose-400/75',
    label: 'Red zone: go slowly',
  },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Heatmap({ monthly }) {
  const rows = useMemo(() => {
    const byYear = {};
    monthly.forEach((m) => {
      const [y, mo] = m.key.split('-').map(Number);
      byYear[y] = byYear[y] || Array(12).fill(null);
      byYear[y][mo - 1] = m;
    });
    return Object.entries(byYear).sort((a, b) => a[0] - b[0]);
  }, [monthly]);
  const now = new Date();
  const nowKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  return (
    <div className="glass-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h4 className="text-sm font-bold text-slate-100">Month-by-month map</h4>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          {['green', 'yellow', 'red'].map((z) => (
            <span key={z} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${ZONE_STYLES[z].cell}`} /> {z[0].toUpperCase() + z.slice(1)}
            </span>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto no-scrollbar">
        <div className="min-w-[520px] space-y-1">
          <div className="grid grid-cols-[3rem_repeat(12,minmax(0,1fr))] gap-1 text-[10px] text-slate-500">
            <span />
            {MONTHS.map((m) => <span key={m} className="text-center">{m}</span>)}
          </div>
          {rows.map(([year, cells]) => (
            <div key={year} className="grid grid-cols-[3rem_repeat(12,minmax(0,1fr))] gap-1 items-center">
              <span className="text-xs font-semibold text-slate-400">{year}</span>
              {cells.map((c, i) => (
                <span
                  key={i}
                  title={c ? `${MONTHS[i]} ${year}: ${c.zone} zone (score ${c.score})` : ''}
                  className={`h-6 rounded-md ${c ? ZONE_STYLES[c.zone].cell : 'bg-transparent'} ${
                    c && c.key === nowKey ? 'ring-2 ring-slate-100' : ''
                  }`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WindowCard({ w }) {
  const [open, setOpen] = useState(false);
  const st = ZONE_STYLES[w.zone] || ZONE_STYLES.yellow;
  const pct = Math.max(4, Math.min(100, Math.round(((w.compositeScore + 1) / 2) * 100)));

  return (
    <div className={`glass-card p-4 sm:p-5 border ${st.border} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-display text-xl font-semibold text-slate-100 leading-tight">{w.rangeLabel}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            about {w.durationMonths} month{w.durationMonths > 1 ? 's' : ''} &middot; mostly {w.dashaLabel}
            {w.intensity === 'strong' && <span className="ml-2 text-slate-200 font-semibold">strong signal</span>}
          </div>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${st.badge}`}>{st.label}</span>
      </div>

      <div className="h-1.5 rounded-full bg-cosmos-950/80 overflow-hidden" aria-hidden="true">
        <div className={`h-full ${st.bar}`} style={{ width: `${pct}%` }} />
      </div>

      <p className="text-sm text-slate-300 leading-relaxed">{w.guidance}</p>

      <div className="flex flex-wrap gap-1.5">
        {(w.focusAreas || []).map((a) => (
          <span key={a} className="px-2 py-0.5 rounded-md text-[11px] bg-cosmos-950/60 border border-slate-800 text-slate-300">{a}</span>
        ))}
        {(w.transitAlerts || []).map((a) => (
          <span key={a} className="px-2 py-0.5 rounded-md text-[11px] bg-amber-500/10 border border-amber-500/30 text-amber-300">{a}</span>
        ))}
      </div>

      {w.activeYogaNames?.length > 0 && (
        <div className="text-xs text-emerald-300">Yogas active here: {w.activeYogaNames.join(', ')}</div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:underline"
      >
        <ChevronDown className={`w-3.5 h-3.5 transition ${open ? 'rotate-180' : ''}`} />
        {open ? 'Hide' : 'Show'} what drives this window
      </button>

      {open && (
        <div className="grid gap-3 sm:grid-cols-2 pt-1">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">Scores</div>
            <div className="text-xs text-slate-400">Dasha {w.dashaScore} &middot; Transit {w.transitScore} &middot; Combined {w.compositeScore}</div>
            {w.doubleTransitHouses?.length > 0 && (
              <div className="text-xs text-slate-400 flex items-start gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                Jupiter and Saturn both influence house {w.doubleTransitHouses.join(', ')} (double transit)
              </div>
            )}
            <div className="text-xs font-semibold text-slate-200 pt-1">Dasha stretches</div>
            <ul className="text-xs text-slate-400 space-y-0.5">
              {(w.segments || []).map((s, i) => (
                <li key={i}>{s.dashaLabel}: {s.rangeLabel}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">Dated triggers</div>
            {w.triggers?.length ? (
              <ul className="text-xs text-slate-400 space-y-0.5">
                {w.triggers.map((t, i) => (
                  <li key={i}><span className="text-slate-300 font-medium">{t.date}</span>: {t.text}</li>
                ))}
              </ul>
            ) : (
              <div className="text-xs text-slate-500">No sign changes or Bhukti shifts inside this window.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TimelineZonesPanel({ futureTimeline }) {
  const [zoneFilter, setZoneFilter] = useState('all');
  if (!futureTimeline) return null;

  const { windows = [], summary = {}, monthly = [], baseline } = futureTimeline;
  const filtered = windows.filter((w) => zoneFilter === 'all' || w.zone === zoneFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-amber-400" />
            Best Time Period Finder (next {futureTimeline.horizonYears || 10} years)
          </h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Scanned week by week using your Dasha, Bhukti and Pratyantar, exact Jupiter, Saturn and Rahu ingress dates,
            Ashtakavarga strength and active yogas. Zones are relative to your own 10-year baseline, so green and red
            windows always mean &ldquo;better or worse than your usual&rdquo;.
          </p>
        </div>

        <div className="flex gap-1 p-1 rounded-xl bg-cosmos-950/70 border border-slate-800/80 text-xs" role="tablist">
          {[
            { id: 'all', label: `All (${windows.length})` },
            { id: 'green', label: `Green (${summary.greenCount || 0})` },
            { id: 'yellow', label: `Yellow (${summary.yellowCount || 0})` },
            { id: 'red', label: `Red (${summary.redCount || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={zoneFilter === t.id}
              onClick={() => setZoneFilter(t.id)}
              className={`px-3 py-1.5 rounded-lg font-medium ${
                zoneFilter === t.id ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 shadow' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {monthly.length > 0 && <Heatmap monthly={monthly} />}

      {summary.peakWindow && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="glass-card p-4 border border-emerald-500/30 flex items-start gap-3">
            <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs text-emerald-300 font-semibold">Best window ahead</div>
              <div className="font-display text-xl font-semibold text-slate-100 mt-0.5">{summary.peakWindow.rangeLabel}</div>
              <div className="text-xs text-slate-400">
                {summary.peakWindow.dashaLabel} &middot; {(summary.peakWindow.focusAreas || []).slice(0, 2).join(', ')}
              </div>
            </div>
          </div>

          {summary.cautionWindow && (
            <div className="glass-card p-4 border border-rose-500/30 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs text-rose-300 font-semibold">Slowest window ahead</div>
                <div className="font-display text-xl font-semibold text-slate-100 mt-0.5">{summary.cautionWindow.rangeLabel}</div>
                <div className="text-xs text-slate-400">
                  {summary.cautionWindow.dashaLabel} &middot; {(summary.cautionWindow.transitAlerts || []).join(', ') || 'Bhukti and transit pressure'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((w, idx) => (
          <WindowCard key={`${w.startJD}-${idx}`} w={w} />
        ))}
        {filtered.length === 0 && <div className="glass-card p-5 text-sm text-slate-400">No windows in this zone.</div>}
      </div>

      {baseline && (
        <p className="text-[11px] text-slate-500">
          Baseline score {baseline.mean} (green above {baseline.greenAbove}, red below {baseline.redBelow}). Astrology gives tendencies, not guarantees; use these windows to plan, not to decide alone.
        </p>
      )}
    </div>
  );
}
