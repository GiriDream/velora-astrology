import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../api/client';
import { UI, useLang } from '../i18n';
import { LangToggle } from './HoroscopePanel';

const RATING_COLORS = { excellent: '#16a34a', good: '#84cc16', average: '#fbbf24', careful: '#fb923c', difficult: '#ef4444' };

const todayLocal = () => new Date().toLocaleDateString('en-CA');
const shiftDate = (iso, unit, n) => {
  const d = new Date(`${iso}T12:00:00`);
  if (unit === 'month') d.setMonth(d.getMonth() + n);
  else d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};

function Bullets({ title, items, color }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-1.5">
      <h5 className={`text-xs font-bold uppercase tracking-wide ${color}`}>{title}</h5>
      <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
        {items.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </div>
  );
}

export default function ForecastPanel({ profileId }) {
  const [lang] = useLang();
  const t = UI[lang];
  const f = t.forecast;
  const [range, setRange] = useState('day');
  const [date, setDate] = useState(todayLocal());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/forecast/${profileId}?range=${range}&date=${date}&lang=${lang}`)
      .then((d) => { if (active) setData(d.forecast); })
      .catch((e) => { if (active) setError(e.message || 'Could not build the forecast.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profileId, range, date, lang]);

  const unit = range === 'month' ? 'month' : 'day';

  const controls = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="inline-flex rounded-full border border-slate-700 overflow-hidden text-xs" role="group">
          {[['day', f.day], ['month', f.month]].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              aria-pressed={range === id}
              className={`px-3 py-1.5 font-semibold ${range === id ? 'bg-amber-500/25 text-amber-200' : 'bg-cosmos-950/60 text-slate-300 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setDate((d) => shiftDate(d, unit, -1))} aria-label={f.prev} className="p-1.5 rounded-full border border-slate-700 text-slate-300 hover:text-white">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setDate((d) => shiftDate(d, unit, 1))} aria-label={f.next} className="p-1.5 rounded-full border border-slate-700 text-slate-300 hover:text-white">
          <ChevronRight className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setDate(todayLocal())} className="px-3 py-1.5 rounded-full border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white">
          {f.today}
        </button>
        <input
          type="date"
          value={date}
          min="1900-01-01"
          max="2200-12-31"
          aria-label={f.pickDate}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="bg-cosmos-950/60 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200"
        />
      </div>
      <LangToggle />
    </div>
  );

  if (loading && !data) return <div role="status" className="glass-card p-8 text-sm text-slate-300 text-center">{f.loading}</div>;
  if (error && !data) return <div role="alert" className="glass-card p-6 text-sm text-rose-300">{error}</div>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      {controls}
      {error && <div role="alert" className="text-xs text-rose-300">{error}</div>}
      <div className={loading ? 'opacity-60 transition' : 'transition'} aria-busy={loading}>
        {data.range === 'day' ? (
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="glass-card p-5 space-y-3 lg:col-span-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-amber-300 text-base">{data.headline}</h3>
                  <p className="text-[11px] text-slate-400">{data.date}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-bold" style={{ color: RATING_COLORS[data.rating] }}>{data.score.toFixed(1)}<span className="text-xs text-slate-400">/5</span></div>
                </div>
              </div>
              <div className="h-2 rounded-full bg-cosmos-950 border border-slate-800 overflow-hidden" role="img" aria-label={`${f.score} ${data.score} / 5`}>
                <div className="h-full" style={{ width: `${(data.score / 5) * 100}%`, background: RATING_COLORS[data.rating] }} />
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{data.summary}</p>
              <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/70">
                <Bullets title={f.dos} items={data.dos} color="text-emerald-300" />
                <Bullets title={f.avoids} items={data.avoids} color="text-rose-300" />
              </div>
              <Bullets title={f.gochara} items={data.gochara} color="text-amber-300" />
              {data.dasha && <p className="text-xs text-slate-300 leading-relaxed"><span className="text-amber-300 font-semibold">{f.dasha}:</span> {data.dasha}</p>}
              <p className="text-xs text-slate-400">{data.colour}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">{data.disclaimer}</p>
            </div>
            {data.panchangam && (
              <div className="glass-card p-5 space-y-2 h-fit">
                <h4 className="font-bold text-amber-300 text-sm">{f.panchang}</h4>
                <dl className="space-y-1.5 text-xs">
                  {[[f.tithi, data.panchangam.tithi], [f.nakshatra, data.panchangam.nakshatra], [f.sunrise, data.panchangam.sunrise],
                    [f.sunset, data.panchangam.sunset], [f.rahu, data.panchangam.rahuKalam], [f.yama, data.panchangam.yamagandam], [f.abhijit, data.panchangam.abhijit]]
                    .filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <dt className="text-slate-400">{k}</dt>
                        <dd className="text-slate-200 text-right">{v}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            )}
          </div>
        ) : (
          <div className="glass-card p-5 space-y-4">
            <div>
              <h3 className="font-bold text-amber-300 text-base">{data.headline}</h3>
              <p className="text-sm text-slate-200 leading-relaxed mt-1">{data.summary}</p>
              <p className="text-sm text-slate-300 leading-relaxed mt-1">{data.advice}</p>
            </div>
            <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label={data.monthLabel}>
              {f.wd.map((w) => <div key={w} className="text-center text-[11px] font-semibold text-slate-400">{w}</div>)}
              {Array.from({ length: new Date(`${data.days[0].date}T12:00:00`).getDay() }).map((_, i) => <div key={`pad-${i}`} />)}
              {data.days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => { setDate(d.date); setRange('day'); }}
                  title={`${d.date}: ${d.ratingText} (${d.score.toFixed(1)})`}
                  className="relative rounded-lg py-2 text-center text-slate-900 hover:ring-2 hover:ring-white/70 transition"
                  style={{ background: RATING_COLORS[d.rating] }}
                >
                  <div className="text-sm font-bold">{Number(d.date.slice(8))}</div>
                  <div className="text-[10px] opacity-80">{d.score.toFixed(1)}</div>
                  {d.chandrashtama && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-slate-900" />}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">{f.legend}</p>
            <div className="grid md:grid-cols-2 gap-4">
              <Bullets title={f.gochara} items={data.gochara} color="text-amber-300" />
              {data.dasha && <p className="text-xs text-slate-300 leading-relaxed"><span className="text-amber-300 font-semibold">{f.dasha}:</span> {data.dasha}</p>}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{data.disclaimer}</p>
          </div>
        )}
      </div>
    </div>
  );
}
