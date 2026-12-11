import React, { useState, useEffect } from 'react';
import { Check, HelpCircle, X, Award, CalendarClock } from 'lucide-react';
import { apiFetch } from '../api/client';

const VERDICTS = [
  { id: 'yes', label: 'Yes, this happened', icon: Check, on: 'bg-emerald-500 text-white border-emerald-400' },
  { id: 'partial', label: 'Partly', icon: HelpCircle, on: 'bg-amber-500 text-cosmos-950 border-amber-400' },
  { id: 'no', label: 'No', icon: X, on: 'bg-rose-500 text-white border-rose-400' },
];

export default function PastAuditPanel({ profileId, pastAudit }) {
  const [feedbackMap, setFeedbackMap] = useState({});
  const [stats, setStats] = useState(null);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profileId) return;
    apiFetch(`/feedback/${profileId}`)
      .then((data) => {
        const map = {};
        (data.items || []).forEach((it) => { map[it.eventId] = it.verdict; });
        setFeedbackMap(map);
        setStats(data.stats);
      })
      .catch(() => {});
  }, [profileId]);

  async function submitVerdict(ev, verdict) {
    setSavingId(ev.eventId);
    setError('');
    try {
      const data = await apiFetch('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          profileId,
          eventId: ev.eventId,
          rangeLabel: ev.rangeLabel,
          category: ev.category,
          astroBasis: ev.astroBasis,
          verdict,
        }),
      });
      setFeedbackMap((prev) => ({ ...prev, [ev.eventId]: verdict }));
      setStats(data.stats);
    } catch (e) {
      setError(e.message || 'Could not save your answer. Please try again.');
    } finally {
      setSavingId('');
    }
  }

  if (!pastAudit) return null;
  const answered = pastAudit.events?.filter((e) => feedbackMap[e.eventId]).length || 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-100">Life Audit: check the past first</h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Each event below comes from your Dasha lord plus Jupiter and Saturn on exact dates, or a Saturn/Jupiter
            milestone. Tell us honestly what matched. That is how you can judge how far to trust the forecasts.
          </p>
        </div>

        {stats && stats.total > 0 && (
          <div className="glass-card px-4 py-2.5 flex items-center gap-2 border border-amber-500/40">
            <Award className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-300">
              Your match rate: <strong className="text-amber-300 text-sm">{stats.accuracyPercent}%</strong> ({stats.yes} of {stats.total} confirmed)
            </span>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{error}</div>
      )}

      {!pastAudit.eligible ? (
        <div className="glass-card p-6 text-sm text-slate-400">{pastAudit.reason}</div>
      ) : (
        <>
          <div className="text-xs text-slate-400">
            {answered} of {pastAudit.events.length} answered
          </div>
          <ol className="space-y-3">
            {pastAudit.events.map((ev, i) => {
              const current = feedbackMap[ev.eventId];
              const tone = ev.polarity === 'challenging'
                ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
              return (
                <li key={ev.eventId} className="glass-card p-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="font-display text-3xl font-semibold text-amber-400/50 leading-none">{i + 1}</span>
                      <div>
                        <div className="text-xs font-semibold text-amber-400">{ev.category}</div>
                        <h4 className="font-display text-xl font-semibold text-slate-100 leading-tight">{ev.rangeLabel}</h4>
                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5" />
                          Age about {ev.ageRange}{ev.dashaLabel ? ` · ${ev.dashaLabel}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className={`px-2 py-0.5 rounded-md border font-semibold ${tone}`}>
                        {ev.polarity === 'challenging' ? 'Pressure phase' : 'Favourable phase'}
                      </span>
                      {ev.confidence && (
                        <span className="px-2 py-0.5 rounded-md border border-slate-700/70 text-slate-300">
                          Signal strength {Math.round(ev.confidence * 100)}%
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-200 leading-relaxed">{ev.predictedTheme}</p>

                  <ul className="flex flex-wrap gap-1.5">
                    {(ev.factors?.length ? ev.factors : String(ev.astroBasis || '').split(' • ')).map((f, k) => (
                      <li key={k} className="px-2.5 py-1 rounded-lg bg-cosmos-950/50 border border-slate-800/70 text-[11px] text-slate-400">{f}</li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Did this match your life?">
                    <span className="text-xs text-slate-400 mr-1">Did something like this happen in this period?</span>
                    {VERDICTS.map((btn) => {
                      const Icon = btn.icon;
                      const active = current === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          aria-pressed={active}
                          disabled={savingId === ev.eventId}
                          onClick={() => submitVerdict(ev, btn.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 ${
                            active ? btn.on : 'bg-cosmos-950/50 border-slate-700/80 text-slate-300 hover:border-amber-400/60'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" /> {btn.label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ol>
          {pastAudit.method && <p className="text-[11px] text-slate-500">{pastAudit.method}</p>}
        </>
      )}
    </div>
  );
}
