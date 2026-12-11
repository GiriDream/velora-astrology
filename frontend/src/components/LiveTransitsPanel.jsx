import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Coins,
  Heart,
  HeartHandshake,
  Home,
  Orbit,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { UI, useLang } from '../i18n';
import { LangToggle } from './HoroscopePanel';

const todayISO = () => new Date().toLocaleDateString('en-CA');

const POLARITY_STYLES = {
  favorable: {
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/30',
  },
  mixed: {
    pill: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    border: 'border-amber-500/30',
  },
  challenging: {
    pill: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/30',
  },
};

const DOMAIN_ICONS = {
  career: Briefcase,
  finance: Coins,
  marriage: Heart,
  relationships: HeartHandshake,
  health: ShieldAlert,
  family: Home,
  personalLife: User,
};

const PLANET_ACCENTS = {
  Jupiter: 'text-amber-300 border-amber-400/40 bg-amber-500/10',
  Saturn: 'text-sky-300 border-sky-400/40 bg-sky-500/10',
  Rahu: 'text-purple-300 border-purple-400/40 bg-purple-500/10',
  Ketu: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/10',
};

export default function LiveTransitsPanel({ profileId }) {
  const [lang] = useLang();
  const labels = UI[lang].transits;

  const [date, setDate] = useState(todayISO);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedPlanet, setSelectedPlanet] = useState('Jupiter');
  const [selectedIntervalId, setSelectedIntervalId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ lang });
    if (date) qs.set('date', date);
    apiFetch(`/transits/${profileId}?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setData(res.transits);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load live planetary transits.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [profileId, lang, date]);

  const selectPlanet = (pKey, intervalId = null) => {
    setSelectedPlanet(pKey);
    setSelectedIntervalId(intervalId);
  };

  // Reset selected period only when viewing a different profile
  useEffect(() => {
    setSelectedIntervalId(null);
  }, [profileId]);

  if (loading && !data) {
    return (
      <div role="status" className="glass-card p-8 text-sm text-slate-300 flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-amber-300" /> {labels.loading}
      </div>
    );
  }

  if (error && !data) {
    return <div role="alert" className="glass-card p-6 text-sm text-rose-300">{error}</div>;
  }

  if (!data) return null;

  const planetOrder = data.planetOrder || ['Jupiter', 'Saturn', 'Rahu', 'Ketu'];
  const planetBlock = data.planets?.[selectedPlanet];
  const allIntervals = planetBlock ? [planetBlock.current, ...(planetBlock.upcoming || [])] : [];
  const activePeriod = allIntervals.find((iv) => iv.id === selectedIntervalId) || planetBlock?.current;
  const polarityStyle = POLARITY_STYLES[activePeriod?.polarity || 'mixed'];

  const ctx = data.chartContext || {};

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
              <Orbit className="w-4 h-4" />
              <span>{data.ephemerisDriver} &middot; {data.ayanamsaSystem}</span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-100">{labels.title}</h2>
            <p className="text-xs text-slate-400 max-w-2xl">{labels.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>{labels.previewDate}:</span>
              <input
                type="date"
                value={date}
                min="1940-01-01"
                max="2100-12-31"
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="bg-cosmos-950/70 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-100"
              />
            </label>
            <button
              type="button"
              onClick={() => setDate(todayISO())}
              className="px-3 py-1 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:text-amber-300"
            >
              {labels.today}
            </button>
            <LangToggle />
          </div>
        </div>

        {/* Personalized Birth Chart Reference Strip */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/70 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-cosmos-950/70 border border-slate-800 text-slate-300">
            Lagna: <strong className="text-amber-300">{ctx.lagnaNameLocal}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-cosmos-950/70 border border-slate-800 text-slate-300">
            Rasi: <strong className="text-amber-300">{ctx.moonSignNameLocal}</strong>
          </span>
          {ctx.nakshatraNameLocal && (
            <span className="px-2.5 py-1 rounded-full bg-cosmos-950/70 border border-slate-800 text-slate-300">
              {labels.nakshatra}: <strong className="text-slate-100">{ctx.nakshatraNameLocal}</strong> ({labels.pada} {ctx.nakshatraPada})
            </span>
          )}
          {ctx.currentDasha?.mahadasha && (
            <span className="px-2.5 py-1 rounded-full bg-cosmos-950/70 border border-slate-800 text-slate-300">
              Dasha: <strong className="text-indigo-300">{ctx.currentDasha.mahadashaLocal} &rsaquo; {ctx.currentDasha.antardashaLocal}</strong>
            </span>
          )}
          {data.doubleTransitHouses?.length > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              {labels.doubleTransit}: <strong>{data.doubleTransitHouses.map((d) => `H${d.house}`).join(', ')}</strong>
            </span>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Important Transit Notifications */}
      {data.notifications?.length > 0 && (
        <section className="glass-card p-5 space-y-3" aria-label={labels.notifications}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Bell className="w-4 h-4" />
            <span>{labels.notifications}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.notifications.map((n) => {
              const badgeClass = n.severity === 'positive'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : n.severity === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-sky-500/35 bg-sky-500/10 text-sky-200';
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (n.planet) selectPlanet(n.planet);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition hover:brightness-110 ${badgeClass}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold">{n.title}</span>
                    {n.date && (
                      <span className="text-[11px] font-mono opacity-85 shrink-0">{n.date}</span>
                    )}
                  </div>
                  <p className="text-xs opacity-90 leading-relaxed">{n.message}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4 Live Planet Snapshot Cards */}
      <section className="space-y-3" aria-label={labels.liveSnapshot}>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">{labels.liveSnapshot} ({data.referenceDate})</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {planetOrder.map((pKey) => {
            const p = data.planets?.[pKey];
            if (!p) return null;
            const isSelected = selectedPlanet === pKey;
            const cur = p.current;
            const live = p.live;
            const pStyle = POLARITY_STYLES[cur.polarity];
            return (
              <button
                key={pKey}
                type="button"
                onClick={() => selectPlanet(pKey)}
                aria-pressed={isSelected}
                className={`text-left glass-card p-4 space-y-2.5 transition cursor-pointer ${
                  isSelected
                    ? 'ring-2 ring-amber-400/80 border-amber-400/60 bg-cosmos-900/90'
                    : 'hover:border-slate-600/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-lg border text-xs font-bold ${PLANET_ACCENTS[pKey]}`}>
                    {p.title}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${pStyle.pill}`}>
                    {labels[cur.polarity]}
                  </span>
                </div>

                <div>
                  <div className="font-display text-xl font-semibold text-slate-100 flex items-center gap-2">
                    <span>{live.signNameLocal}</span>
                    <span className="text-xs font-mono text-amber-300">{live.degreeArc}</span>
                    {live.retrograde && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">
                        {labels.retrograde}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {live.nakshatra?.localName} ({labels.pada} {live.nakshatra?.pada})
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-800/70">
                  <div>
                    <div className="text-slate-500">{labels.fromLagna}</div>
                    <div className="font-semibold text-slate-200">{labels.houseWord} {cur.houseFromLagna}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{labels.fromMoon}</div>
                    <div className="font-semibold text-slate-200">{labels.houseWord} {cur.houseFromMoon}</div>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                    <span>{cur.startDate}</span>
                    <span>&rarr;</span>
                    <span>{cur.endDate}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-amber-500"
                      style={{ width: `${cur.progressPercent || 5}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>{cur.progressPercent}% {labels.complete}</span>
                    <span>{cur.daysRemaining} {labels.daysLeft}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Detailed Inspector for Selected Planet + Period */}
      {planetBlock && activePeriod && (
        <section className={`glass-card p-6 space-y-5 ${polarityStyle.border}`}>
          {/* Window Selector Tabs (Current + Upcoming Sign Transits) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold text-slate-100">
                {planetBlock.title} &mdash; {activePeriod.signNameLocal}
              </h3>
              <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${polarityStyle.pill}`}>
                {labels[activePeriod.polarity]} ({activePeriod.score > 0 ? `+${activePeriod.score}` : activePeriod.score})
              </span>
            </div>

            <div className="text-xs text-slate-400">{labels.selectPeriod}:</div>
            <div className="flex flex-wrap gap-2">
              {allIntervals.map((iv) => {
                const isSelectedIv = iv.id === activePeriod.id;
                return (
                  <button
                    key={iv.id}
                    type="button"
                    onClick={() => setSelectedIntervalId(iv.id)}
                    className={`px-3 py-2 rounded-xl border text-left text-xs transition ${
                      isSelectedIv
                        ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                        : 'border-slate-700/80 bg-cosmos-950/60 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{iv.signNameLocal}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800/80">
                        {iv.isCurrent ? labels.currentPeriod : labels.upcomingPeriod}
                      </span>
                      {iv.isRetroReturn && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200">
                          {labels.retroReturn}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] opacity-85 mt-0.5">
                      {iv.startDate} &rarr; {iv.endDate}
                      {iv.isUpcoming && iv.daysUntilStart > 0 && ` (${labels.startsIn} ${iv.daysUntilStart} ${labels.days})`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Executive Overview */}
          <div className="p-4 rounded-xl bg-cosmos-950/60 border border-slate-800/80 text-sm text-slate-200 leading-relaxed">
            {activePeriod.overview}
            {activePeriod.specialPhases?.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activePeriod.specialPhases.map((sp) => (
                  <span key={sp} className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-xs font-semibold text-amber-200">
                    {sp}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Personalized Kundali Factors Grid */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">{labels.chartFactors}</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800/80 space-y-1">
                <div className="text-slate-400 font-semibold">{labels.fromLagna} / {labels.fromMoon}</div>
                <div className="text-slate-100 font-semibold">
                  Lagna H{activePeriod.houseFromLagna} ({activePeriod.houseFromLagnaType}) &middot; Rasi H{activePeriod.houseFromMoon}
                </div>
                <div className="text-slate-400">
                  Sign Lord: {activePeriod.signLordLocal}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800/80 space-y-1">
                <div className="text-slate-400 font-semibold">{labels.natalOccupants}</div>
                <div className="text-slate-100">
                  {activePeriod.natalOccupants?.length
                    ? activePeriod.natalOccupants.map((o) => `${o.localName} (${o.dignity})`).join(', ')
                    : labels.noneInSign}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800/80 space-y-1">
                <div className="text-slate-400 font-semibold">{labels.aspectsCast}</div>
                <div className="text-slate-200 space-y-0.5">
                  {activePeriod.aspectsCast?.map((a) => (
                    <div key={a.offset}>
                      {a.offset}th &rarr; H{a.houseFromLagna} ({a.signName})
                      {a.natalPlanets?.length > 0 && (
                        <span className="text-amber-300"> [{a.natalPlanets.map((np) => np.localName).join(', ')}]</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800/80 space-y-1">
                <div className="text-slate-400 font-semibold">
                  {activePeriod.ashtakavarga ? labels.ashtakavarga : labels.taraDasha}
                </div>
                {activePeriod.ashtakavarga && (
                  <div className="text-slate-100 font-semibold">
                    BAV: {activePeriod.ashtakavarga.bav}/8 &middot; SAV: {activePeriod.ashtakavarga.sav} ({activePeriod.ashtakavarga.strength})
                  </div>
                )}
                <div className="text-slate-300">
                  {activePeriod.taraBala
                    ? `${activePeriod.taraBala.name}`
                    : activePeriod.signNakshatras?.map((n) => n.localName).join(', ')}
                </div>
                {activePeriod.dashaLink?.active && (
                  <div className="text-indigo-300 font-medium">
                    Dasha Sync: {activePeriod.dashaLink.mdLord}-{activePeriod.dashaLink.adLord}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Positive & Challenging Effects */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <CheckCircle2 className="w-4 h-4" /> {labels.positiveTitle}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc pl-4 leading-relaxed">
                {activePeriod.positiveEffects?.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
                <AlertTriangle className="w-4 h-4" /> {labels.negativeTitle}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc pl-4 leading-relaxed">
                {activePeriod.negativeEffects?.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>

          {/* 7 Life Areas Breakdown */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">{labels.domainsTitle}</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {(data.domainOrder || Object.keys(activePeriod.domains || {})).map((key) => {
                const dom = activePeriod.domains?.[key];
                if (!dom) return null;
                const Icon = DOMAIN_ICONS[key] || Sparkles;
                const dStyle = POLARITY_STYLES[dom.rating || 'mixed'];
                return (
                  <div key={key} className="p-4 rounded-xl bg-cosmos-950/60 border border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-sm text-slate-100">
                        <Icon className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>{dom.label}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${dStyle.pill}`}>
                        {labels[dom.rating]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{dom.summary}</p>
                    <div className="text-[11px] space-y-1 pt-1 border-t border-slate-800/70">
                      <div className="text-emerald-300">
                        <strong>{labels.strengthLabel}:</strong> <span className="text-slate-300">{dom.positive}</span>
                      </div>
                      <div className="text-amber-300">
                        <strong>{labels.cautionLabel}:</strong> <span className="text-slate-400">{dom.caution}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Traditional Guidance */}
          {activePeriod.remedyHint && (
            <div className="p-3.5 rounded-xl bg-cosmos-950/40 border border-slate-800/70 text-xs text-slate-300">
              <strong className="text-amber-300">{labels.guidance}:</strong> {activePeriod.remedyHint}
            </div>
          )}
        </section>
      )}

      {/* Chronological Upcoming Planetary Transit Calendar */}
      {data.upcomingTimeline?.length > 0 && (
        <section className="glass-card p-5 space-y-3" aria-label={labels.upcomingSchedule}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <CalendarClock className="w-4 h-4 text-amber-300" />
            <span>{labels.upcomingSchedule}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-semibold">{labels.planetCol}</th>
                  <th className="py-2 pr-3 font-semibold">{labels.signCol}</th>
                  <th className="py-2 pr-3 font-semibold">{labels.datesCol}</th>
                  <th className="py-2 pr-3 font-semibold">{labels.fromLagna} / {labels.fromMoon}</th>
                  <th className="py-2 pr-3 font-semibold">{labels.effectCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.upcomingTimeline.map((item) => {
                  const pStyle = POLARITY_STYLES[item.polarity || 'mixed'];
                  return (
                    <tr
                      key={item.id}
                      onClick={() => selectPlanet(item.planet, item.id)}
                      className="cursor-pointer hover:bg-slate-800/30 transition"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-slate-100">
                        {data.planets?.[item.planet]?.localName || item.planet}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200">{item.signNameLocal}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">
                        {item.startDate} &rarr; {item.endDate}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        Lagna H{item.houseFromLagna} &middot; Moon H{item.houseFromMoon}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${pStyle.pill}`}>
                          {labels[item.polarity]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
