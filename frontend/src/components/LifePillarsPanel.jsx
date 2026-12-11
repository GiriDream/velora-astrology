import React, { useState } from 'react';
import { Heart, Briefcase } from 'lucide-react';

export default function LifePillarsPanel({ lifePillars }) {
  const [tab, setTab] = useState('marriage');
  if (!lifePillars) return null;

  const { marriage, career } = lifePillars;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-100">Deep-Dive Life Pillars</h3>
          <p className="text-xs text-slate-400">
            D1 + D9/D10 + Shadbala + Double Transit (Jupiter &amp; Saturn) Timing Synthesis
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-cosmos-950 border border-slate-800 text-xs">
          <button
            onClick={() => setTab('marriage')}
            className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 ${
              tab === 'marriage' ? 'bg-amber-500 text-cosmos-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Heart className="w-3.5 h-3.5" /> Marriage &amp; Relationships
          </button>
          <button
            onClick={() => setTab('career')}
            className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 ${
              tab === 'career' ? 'bg-amber-500 text-cosmos-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" /> Job &amp; Career
          </button>
        </div>
      </div>

      {tab === 'marriage' && marriage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-card p-5 space-y-3">
            <h4 className="font-bold text-amber-300 text-sm">7th House, Kalatrakaraka &amp; D9 Navamsa</h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">7th House Sign</div>
                <div className="font-bold text-slate-100 mt-0.5">{marriage.seventhHouse.sign}</div>
                <div className="text-slate-400 mt-1">Lord: {marriage.seventhLordDetails.planet} (H{marriage.seventhLordDetails.placedInHouse})</div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">Kalatrakaraka ({marriage.kalatrakaraka.planet})</div>
                <div className="font-bold text-slate-100 mt-0.5">{marriage.kalatrakaraka.sign} (H{marriage.kalatrakaraka.house})</div>
                <div className="text-slate-400 mt-1">Dignity: {marriage.kalatrakaraka.dignity}</div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">D9 Navamsa Ascendant</div>
                <div className="font-bold text-slate-100 mt-0.5">{marriage.navamsaD9.d9Ascendant}</div>
                <div className="text-slate-400 mt-1">D9 7th Lord: {marriage.navamsaD9.d9SeventhLord}</div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">Manglik Check</div>
                <div className="font-bold text-slate-100 mt-0.5">{marriage.manglikStatus}</div>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{marriage.partnerTraits}</p>
          </div>

          <div className="glass-card p-5 space-y-3">
            <h4 className="font-bold text-amber-300 text-sm">Double-Transit Marriage Timing Windows</h4>
            {marriage.timingWindows?.length ? (
              <div className="space-y-2">
                {marriage.timingWindows.map((w, i) => (
                  <div key={i} className="p-3 rounded-xl bg-cosmos-950 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-100">{w.rangeLabel}</div>
                      <div className="text-xs text-slate-400">{w.triggerReason}</div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300">
                      {Math.round(w.probabilityScore * 100)}% align
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No strong Double Transit marriage trigger in this 10-year span.</p>
            )}
          </div>

          {marriage.marriageType && (
            <div className="glass-card p-5 space-y-3 lg:col-span-2">
              <h4 className="font-bold text-amber-300 text-sm">Love vs Arranged Marriage Tendency</h4>
              <div className="space-y-2" role="group" aria-label="Love versus arranged marriage percentages">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300 font-semibold">Love marriage</span>
                    <span className="font-bold text-rose-300">{marriage.marriageType.lovePercent}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-cosmos-950 border border-slate-800 overflow-hidden">
                    <div className="h-full bg-rose-400" style={{ width: `${marriage.marriageType.lovePercent}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300 font-semibold">Arranged marriage</span>
                    <span className="font-bold text-emerald-300">{marriage.marriageType.arrangedPercent}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-cosmos-950 border border-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-400" style={{ width: `${marriage.marriageType.arrangedPercent}%` }} />
                  </div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                <div className="text-sm font-bold text-slate-100">{marriage.marriageType.verdict}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Tendency: {marriage.marriageType.tendencyStrength} • Evidence found in chart: {marriage.marriageType.evidenceLevel}
                </div>
              </div>
              {marriage.marriageType.factors.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {marriage.marriageType.factors.map((f) => (
                    <li key={f.id} className="flex items-start gap-2">
                      <span className={`mt-0.5 shrink-0 px-1.5 py-0.5 rounded font-semibold ${f.side === 'love' ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {f.side === 'love' ? 'Love' : 'Arranged'} +{f.weight}
                      </span>
                      <span className="text-slate-300"><span className="font-semibold">{f.label}.</span> <span className="text-slate-400">{f.evidence}</span></span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-slate-500 leading-relaxed">{marriage.marriageType.disclaimer}</p>
            </div>
          )}
        </div>
      )}

      {tab === 'career' && career && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-card p-5 space-y-3">
            <h4 className="font-bold text-amber-300 text-sm">10th House, D10 Dasamsa &amp; Job vs Business</h4>
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <div className="text-xs text-amber-300 font-semibold">Suitability Verdict</div>
              <div className="text-sm font-bold text-slate-100 mt-0.5">{career.suitability.verdict}</div>
              <div className="text-xs text-slate-400 mt-1">
                Service/Job Score: {career.suitability.jobScore} • Business/Enterprise Score: {career.suitability.businessScore}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">10th House &amp; Lord</div>
                <div className="font-bold text-slate-100 mt-0.5">{career.tenthHouse.sign} ({career.tenthLordDetails.planet})</div>
                <div className="text-slate-400 mt-1">Placed in H{career.tenthLordDetails.placedInHouse} ({career.tenthLordDetails.dignity})</div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950 border border-slate-800">
                <div className="text-slate-400">D10 Dasamsa</div>
                <div className="font-bold text-slate-100 mt-0.5">Asc: {career.dasamsaD10.d10Ascendant}</div>
                <div className="text-slate-400 mt-1">D10 10th Lord: {career.dasamsaD10.d10TenthLord}</div>
              </div>
            </div>
            <p className="text-xs text-slate-300">
              <strong>Recommended Domains:</strong> {career.suggestedDomains}
            </p>
          </div>

          <div className="glass-card p-5 space-y-3">
            <h4 className="font-bold text-amber-300 text-sm">Career Growth &amp; Promotion Windows</h4>
            {career.growthWindows?.length ? (
              <div className="space-y-2">
                {career.growthWindows.map((w, i) => (
                  <div key={i} className="p-3 rounded-xl bg-cosmos-950 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-100">{w.rangeLabel}</div>
                      <div className="text-xs text-slate-400">{w.triggerReason}</div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300">
                      {Math.round(w.probabilityScore * 100)}% boost
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Steady incremental growth across upcoming Bhukti cycles.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
