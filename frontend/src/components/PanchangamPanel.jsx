import React, { useEffect, useState } from 'react';
import { Sun, Moon, Clock } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function PanchangamPanel({ profile }) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const lat = profile?.birthInput?.lat ?? 13.0827;
  const lon = profile?.birthInput?.lon ?? 80.2707;
  const tz = profile?.birthInput?.tzIdentifier ?? 'Asia/Kolkata';

  useEffect(() => {
    setLoading(true);
    apiFetch(`/panchangam?date=${date}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`)
      .then((res) => setData(res.panchangam))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [date, lat, lon, tz]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Sun className="w-5 h-5 text-amber-400" /> Daily Panchangam
          </h3>
          <p className="text-xs text-slate-400">
            Location: {profile?.birthInput?.placeName || 'Chennai, India'} ({tz})
          </p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
        />
      </div>

      {loading || !data ? (
        <div className="glass-card p-6 text-sm text-slate-400">Computing Panchangam...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="glass-card p-4 space-y-1">
            <div className="text-xs text-amber-400 font-semibold">Vara (Day)</div>
            <div className="text-base font-bold text-slate-100">{data.vara.weekday}</div>
            <div className="text-xs text-slate-400">Planetary Lord: {data.vara.lord}</div>
          </div>

          <div className="glass-card p-4 space-y-1">
            <div className="text-xs text-amber-400 font-semibold">Tithi (Lunar Day)</div>
            <div className="text-base font-bold text-slate-100">{data.tithi.name} (#{data.tithi.number})</div>
            <div className="text-xs text-slate-400">{data.tithi.paksha} • {data.tithi.elapsedPercent}% elapsed</div>
          </div>

          <div className="glass-card p-4 space-y-1">
            <div className="text-xs text-amber-400 font-semibold flex items-center gap-1">
              <Moon className="w-3.5 h-3.5" /> Nakshatra
            </div>
            <div className="text-base font-bold text-slate-100">{data.nakshatra.name} (Pada {data.nakshatra.pada})</div>
            <div className="text-xs text-slate-400">Lord: {data.nakshatra.lord}</div>
          </div>

          <div className="glass-card p-4 space-y-1">
            <div className="text-xs text-amber-400 font-semibold">Nithya Yoga &amp; Karana</div>
            <div className="text-base font-bold text-slate-100">{data.yoga.name}</div>
            <div className="text-xs text-slate-400">Karana: {data.karana.name}</div>
          </div>

          <div className="glass-card p-4 space-y-1">
            <div className="text-xs text-amber-400 font-semibold">Sunrise &amp; Sunset</div>
            <div className="text-sm font-bold text-slate-100">
              {data.sunTimes.sunrise || 'N/A'} — {data.sunTimes.sunset || 'N/A'}
            </div>
            <div className="text-xs text-slate-400">Solar Noon: {data.sunTimes.solarNoon || 'N/A'}</div>
          </div>

          <div className="glass-card p-4 space-y-1 border-rose-500/30">
            <div className="text-xs text-rose-300 font-semibold flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Inauspicious &amp; Abhijit Windows
            </div>
            <div className="text-xs text-slate-200">
              <strong>Rahu Kalam:</strong> {data.muhurtas.rahuKalam?.range || 'N/A'}
            </div>
            <div className="text-xs text-slate-400">
              Yamagandam: {data.muhurtas.yamagandam?.range || 'N/A'} • Gulika: {data.muhurtas.gulikaKalam?.range || 'N/A'}
            </div>
            <div className="text-xs text-emerald-300">
              Abhijit Muhurta: {data.muhurtas.abhijit?.range || 'N/A'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
