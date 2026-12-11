import React, { useState } from 'react';
import { Sparkles, Clock, ShieldAlert, CheckCircle2, Target } from 'lucide-react';

const pct = (c) => `${Math.round((c || 0) * 100)}%`;

function WindowRow({ w }) {
  const live = w.isCurrent || w.manifestActiveNow;
  return (
    <div
      className={`rounded-xl border px-3 py-2 text-xs ${
        live
          ? 'bg-amber-500/15 border-amber-500/40 text-amber-100'
          : w.isPast
            ? 'bg-cosmos-950/30 border-slate-800/40 text-slate-500'
            : 'bg-cosmos-950/60 border-slate-800/80 text-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-semibold">{w.rangeLabel}</span>
        <span className="flex items-center gap-1.5">
          {live && <span className="px-1.5 py-0.5 rounded bg-amber-400 text-cosmos-950 text-[10px] font-bold">ACTIVE NOW</span>}
          <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 text-[10px]">{w.precision || w.transitSupport}</span>
          <span className="text-[10px] opacity-80">{pct(w.confidence)}</span>
        </span>
      </div>
      <div className="mt-0.5 text-[11px] opacity-80">
        {w.dashaLabel} Bhukti ({w.dashaRangeLabel || w.rangeLabel}) &middot; {w.matchType}
      </div>
      {w.manifestWindows?.length > 1 && (
        <div className="mt-0.5 text-[11px] opacity-80">
          Sharpest moments: {w.manifestWindows.map((m) => m.rangeLabel).join(', ')}
        </div>
      )}
    </div>
  );
}

function YogaCard({ y }) {
  const [showPast, setShowPast] = useState(false);
  const isDosha = y.polarity === 'challenging';
  const badgeColor = y.cancelled
    ? 'bg-slate-700/60 text-slate-300'
    : isDosha
      ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';

  const all = y.activationWindows || [];
  const upcoming = all.filter((w) => !w.isPast);
  const past = all.filter((w) => w.isPast);
  const best = y.bestUpcomingWindow;
  const listed = upcoming.slice(0, 5);

  return (
    <div className="glass-card p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-amber-400">{y.category}</span>
          <h4 className="text-base font-bold text-slate-100 flex items-center gap-2">
            {isDosha ? <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" /> : <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />}
            {y.name}
          </h4>
        </div>
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${badgeColor}`}>{y.strength}</span>
      </div>

      <p className="text-sm text-slate-300 leading-relaxed">{y.effect}</p>

      <div className="text-[11px] text-slate-400 bg-cosmos-950/50 px-3 py-2 rounded-lg border border-slate-800/70">
        <strong className="text-slate-300">Rule:</strong> {y.ruleMatched}
        {y.d9Verified && (
          <span className="ml-2 inline-flex items-center gap-1 text-emerald-400 font-medium">
            <CheckCircle2 className="w-3 h-3" /> D9 reinforced
          </span>
        )}
      </div>

      {best && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <Target className="w-3.5 h-3.5" /> {isDosha ? 'Most intense period' : 'Most likely to manifest'}
          </div>
          <div className="font-display text-lg font-semibold text-slate-100 mt-0.5">{best.rangeLabel}</div>
          <div className="text-[11px] text-slate-400">
            {best.dashaLabel} Bhukti, {best.precision} &middot; confidence {pct(best.confidence)}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> Activation windows (current and upcoming)
        </div>
        {listed.length ? (
          <div className="space-y-1.5">
            {listed.map((w, i) => <WindowRow key={`${w.dashaLabel}-${i}`} w={w} />)}
            {upcoming.length > listed.length && (
              <div className="text-[11px] text-slate-500">+ {upcoming.length - listed.length} later windows in your lifetime</div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No further activation window in the lifetime timeline.</p>
        )}

        {past.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowPast((v) => !v)}
              aria-expanded={showPast}
              className="text-[11px] font-medium text-slate-400 hover:text-amber-300"
            >
              {showPast ? 'Hide' : 'Show'} past windows ({past.length}) for validation
            </button>
            {showPast && (
              <div className="mt-1.5 space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {past.map((w, i) => <WindowRow key={`p-${w.dashaLabel}-${i}`} w={w} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function YogasPanel({ yogas = [] }) {
  const [filter, setFilter] = useState('all');

  const filtered = yogas.filter((y) => {
    if (filter === 'benefic') return y.polarity === 'benefic';
    if (filter === 'dosha') return y.polarity === 'challenging' || y.polarity === 'neutral';
    return true;
  });
  const activeNow = yogas.filter((y) => y.currentWindow && !y.cancelled);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-100">Vedic Yogas and &ldquo;When Will It Work?&rdquo;</h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Yogas are found by fixed rules on D1 and D9. Timing comes from the Dasha and Bhukti of the planets that form
            the yoga, narrowed by Pratyantar and the Jupiter plus Saturn double transit on exact ingress dates.
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-cosmos-950/70 border border-slate-800/80 text-xs" role="tablist">
          {['all', 'benefic', 'dosha'].map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg capitalize font-medium ${
                filter === tab ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 shadow' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab === 'dosha' ? 'Doshas' : tab}
            </button>
          ))}
        </div>
      </div>

      {activeNow.length > 0 && (
        <div className="glass-card p-4 border border-amber-500/30">
          <div className="text-xs font-semibold text-amber-300">Running in your current Bhukti</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeNow.map((y) => (
              <span key={y.id} className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                y.polarity === 'challenging'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
              >
                {y.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="glass-card p-6 text-sm text-slate-400">No yogas match this filter.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filtered.map((y) => <YogaCard key={y.id} y={y} />)}
        </div>
      )}
    </div>
  );
}
