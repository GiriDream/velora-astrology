import React, { useState } from 'react';
import { Clock, ChevronDown, ChevronRight, Sparkles, Calendar } from 'lucide-react';

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function LordDetailCard({ title, period, accent = 'text-amber-300' }) {
  if (!period) return null;
  const d = period.details || {};
  return (
    <div className="glass-card p-4 space-y-2 border-amber-500/25">
      <div className="flex items-center justify-between">
        <span className={`text-[11px] uppercase tracking-wider font-semibold ${accent}`}>{title}</span>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
          ACTIVE
        </span>
      </div>
      <div className="text-xl font-bold text-slate-100">{period.lord}</div>
      <div className="text-xs text-amber-200 font-medium">
        {fmtDate(period.startDate)} — {fmtDate(period.endDate)}
      </div>
      <div className="text-xs text-slate-400 space-y-0.5 pt-1 border-t border-slate-800/80">
        <div>
          Placed in <strong>{d.sign}</strong> (House {d.house}) • {d.nakshatra} P{d.pada}
        </div>
        <div>
          Owns Houses: <strong>{d.ownsHouses?.length ? d.ownsHouses.join(', ') : 'Node (Shadow)'}</strong> • Nature:{' '}
          <span className="capitalize">{d.functionalNature}</span>
        </div>
        {d.taraBala && (
          <div>
            Tara Bala: <strong className={d.taraBala.quality === 'favorable' ? 'text-emerald-300' : d.taraBala.quality === 'challenging' ? 'text-rose-300' : 'text-slate-200'}>
              {d.taraBala.name}
            </strong>
          </div>
        )}
        {d.shadbalaRatio != null && (
          <div>
            Shadbala Ratio: <strong>{d.shadbalaRatio}x</strong> ({d.shadbalaRatio >= 1 ? 'Strong' : 'Moderate'})
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashaPanel({
  currentDasha,
  dashaTimeline,
  rasiName,
  lagnaName,
  asOfDate,
  yearDays,
  onSimulate,
}) {
  const activeMdLord = currentDasha?.mahadasha?.lord;
  const activeAdLord = currentDasha?.antardasha?.lord;
  const [expandedMd, setExpandedMd] = useState(null);
  const [expandedAd, setExpandedAd] = useState(null);
  const [localDate, setLocalDate] = useState(asOfDate || new Date().toISOString().slice(0, 10));
  const [localYearDays, setLocalYearDays] = useState(String(yearDays || dashaTimeline?.yearDays || 365.25));

  const mahadashas = dashaTimeline?.mahadashas || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-400" />
            Current Dasha-Bhukti Analyzer (Nadakkura Dasha Palan)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Lagna: <strong className="text-slate-200">{lagnaName}</strong> •
            Janma Rasi: <strong className="text-amber-300">{rasiName}</strong> •
            Nakshatra: <strong className="text-slate-200">{dashaTimeline?.nakshatraAtBirth?.name} (Pada {dashaTimeline?.nakshatraAtBirth?.pada})</strong> •
            Balance: {dashaTimeline?.balanceAtBirth?.lord} ({dashaTimeline?.balanceAtBirth?.remainingYears} yrs)
          </p>
        </div>

        {/* Reference Date & Year Convention Controls */}
        {onSimulate && (
          <div className="flex flex-wrap items-center gap-2 bg-cosmos-900/90 border border-slate-800 rounded-xl px-3 py-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-slate-400">As of:</span>
            <input
              type="date"
              value={localDate}
              onChange={(e) => {
                setLocalDate(e.target.value);
                onSimulate(e.target.value, Number(localYearDays));
              }}
              className="bg-cosmos-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100 text-xs"
            />
            <select
              value={localYearDays}
              onChange={(e) => {
                setLocalYearDays(e.target.value);
                onSimulate(localDate, Number(e.target.value));
              }}
              className="bg-cosmos-950 border border-slate-700 rounded-lg px-2 py-1 text-slate-100 text-xs"
              title="Vimshottari year length convention"
            >
              <option value="365.25">365.25d (JHora / Solar)</option>
              <option value="365.2425">365.2425d (Gregorian)</option>
              <option value="360">360d (Savana Year)</option>
            </select>
          </div>
        )}
      </div>

      {/* Currently Running MD / AD / PD */}
      {currentDasha ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <LordDetailCard title="Running Maha Dasha (Dasha)" period={currentDasha.mahadasha} />
            <LordDetailCard title="Running Antar Dasha (Bhukti)" period={currentDasha.antardasha} accent="text-indigo-300" />
            <LordDetailCard title="Running Pratyantar Dasha" period={currentDasha.pratyantardasha} accent="text-emerald-300" />
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> What {currentDasha.mahadasha?.lord} Dasha &amp; {currentDasha.antardasha?.lord} Bhukti Activate ({fmtDate(currentDasha.asOfISO)})
              </h4>
              <span className="text-xs text-slate-300">
                Activated Houses: <strong>{(currentDasha.activeHouses || []).map((h) => `H${h}`).join(', ')}</strong>
              </span>
            </div>
            <ul className="list-disc list-inside text-xs text-slate-200 space-y-1">
              {(currentDasha.themes || []).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            {currentDasha.insights?.length > 0 && (
              <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">Deep Jyotish Synthesis</div>
                {currentDasha.insights.map((ins, i) => (
                  <p key={i} className="text-xs text-slate-300 leading-relaxed">&bull; {ins}</p>
                ))}
              </div>
            )}
            <div className="text-xs text-slate-400 pt-1">
              Dasha Score: <strong className="text-slate-200">{currentDasha.scores?.dashaScore}</strong> •
              Transit Score: <strong className="text-slate-200">{currentDasha.scores?.transitScore}</strong> •
              Combined Zone: <strong className="uppercase text-amber-300">{currentDasha.scores?.zone}</strong>
            </div>
          </div>
        </>
      ) : (
        <div className="glass-card p-5 text-sm text-slate-400">
          Current Dasha information is not available for this profile date.
        </div>
      )}

      {/* 100-Year Vimshottari Explorer */}
      <div className="glass-card p-5 space-y-3">
        <h4 className="text-sm font-bold text-slate-100">Complete Vimshottari Dasha &amp; Bhukti Timeline (Birth to Age 100)</h4>
        <div className="space-y-2">
          {mahadashas.map((md) => {
            const isCurrentMd = md.lord === activeMdLord && md.startJD === currentDasha?.mahadasha?.startJD;
            const mdKey = `${md.lord}-${md.startJD}`;
            const isOpen = expandedMd !== null ? expandedMd === mdKey : isCurrentMd;
            return (
              <div
                key={mdKey}
                className={`rounded-xl border ${
                  isCurrentMd ? 'border-amber-500/50 bg-amber-500/5' : 'border-slate-800 bg-cosmos-950/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedMd(isOpen ? '__closed__' : mdKey)}
                  className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2">
                    {isOpen ? <ChevronDown className="w-4 h-4 text-amber-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                    <span className="font-bold text-sm text-slate-100">{md.lord} Maha Dasha</span>
                    {isCurrentMd && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500 text-cosmos-950 font-bold">
                        CURRENT DASHA
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    {fmtDate(md.startDate)} — {fmtDate(md.endDate)} ({md.years} yrs)
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-3 pt-1 space-y-1.5 border-t border-slate-800/70">
                    {(md.antardashas || []).map((ad) => {
                      const isCurrentAd = isCurrentMd && ad.lord === activeAdLord && ad.startJD === currentDasha?.antardasha?.startJD;
                      const adKey = `${md.lord}-${ad.lord}-${ad.startJD}`;
                      const adOpen = expandedAd !== null ? expandedAd === adKey : isCurrentAd;
                      return (
                        <div
                          key={adKey}
                          className={`rounded-lg border px-3 py-2 ${
                            isCurrentAd ? 'border-indigo-400/60 bg-indigo-500/10' : 'border-slate-800/70 bg-cosmos-900/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedAd(adOpen ? '__closed__' : adKey)}
                            className="w-full flex flex-wrap items-center justify-between gap-2 text-left text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-100">
                                {md.lord} Dasha &rarr; {ad.lord} Bhukti
                              </span>
                              {isCurrentAd && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500 text-white font-bold">
                                  CURRENT BHUKTI
                                </span>
                              )}
                            </div>
                            <span className="text-slate-400">
                              {fmtDate(ad.startDate)} — {fmtDate(ad.endDate)}
                            </span>
                          </button>

                          {adOpen && ad.pratyantardashas?.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-slate-800/60 grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                              {ad.pratyantardashas.map((pd) => {
                                const isCurrentPd = isCurrentAd && pd.lord === currentDasha?.pratyantardasha?.lord && pd.startJD === currentDasha?.pratyantardasha?.startJD;
                                return (
                                  <div
                                    key={`${adKey}-${pd.lord}`}
                                    className={`px-2 py-1 rounded text-[11px] border ${
                                      isCurrentPd
                                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200 font-semibold'
                                        : 'border-slate-800/60 text-slate-400'
                                    }`}
                                  >
                                    <div>{pd.lord} {isCurrentPd ? '(Now)' : ''}</div>
                                    <div className="text-[10px] opacity-80">{fmtDate(pd.startDate)} – {fmtDate(pd.endDate)}</div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
