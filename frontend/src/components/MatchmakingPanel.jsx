import React, { useState } from 'react';
import { Users, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function MatchmakingPanel({ profile }) {
  const [partnerName, setPartnerName] = useState('Meera');
  const [partnerGender, setPartnerGender] = useState('female');
  const [dateLocal, setDateLocal] = useState('1995-03-22');
  const [timeLocal, setTimeLocal] = useState('16:15');
  const [placeName, setPlaceName] = useState('Bengaluru, India');
  const [lat, setLat] = useState(12.9716);
  const [lon, setLon] = useState(77.5946);
  const [tzIdentifier, setTzIdentifier] = useState('Asia/Kolkata');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function runMatch(e) {
    e.preventDefault();
    if (!profile?._id) return;
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/matchmaking', {
        method: 'POST',
        body: JSON.stringify({
          partnerAProfileId: profile._id,
          partnerB: {
            name: partnerName,
            gender: partnerGender,
            dateLocal,
            timeLocal,
            placeName,
            lat: Number(lat),
            lon: Number(lon),
            tzIdentifier,
          },
        }),
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <Users className="w-5 h-5 text-amber-400" /> Kundli Matchmaking (Ashtakoota Gun Milan)
        </h3>
        <p className="text-xs text-slate-400">
          36-Point Porutham / Gun Milan + Manglik, Nadi, Bhakoot &amp; Rajju Dosha checks against {profile?.birthInput?.name}
        </p>
      </div>

      <form onSubmit={runMatch} className="glass-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Partner Name</label>
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Birth Date</label>
            <input
              type="date"
              required
              value={dateLocal}
              onChange={(e) => setDateLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Birth Time (24h)</label>
            <input
              type="time"
              required
              value={timeLocal}
              onChange={(e) => setTimeLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Birth Place</label>
            <input
              type="text"
              required
              value={placeName}
              onChange={(e) => setPlaceName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Lat / Lon</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.0001"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full px-2 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
              />
              <input
                type="number"
                step="0.0001"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                className="w-full px-2 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">IANA Timezone</label>
            <input
              type="text"
              required
              value={tzIdentifier}
              onChange={(e) => setTzIdentifier(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cosmos-950 border border-slate-700 text-xs text-slate-100"
            />
          </div>
        </div>
        {error && <div className="text-xs text-rose-300">{error}</div>}
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-cosmos-950 font-semibold text-xs flex items-center gap-2"
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Compute 36-Point Gun Milan
        </button>
      </form>

      {result && (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-400">
                {result.partnerA.name} ({result.partnerA.rasi} / {result.partnerA.nakshatra}) &times;{' '}
                {result.partnerB.name} ({result.partnerB.rasi} / {result.partnerB.nakshatra})
              </div>
              <div className="text-2xl font-bold text-amber-300 mt-1">
                {result.compatibility.totalScore} / 36 Points
                <span className="ml-3 text-sm font-semibold text-slate-200">
                  ({result.compatibility.verdict})
                </span>
              </div>
            </div>
            <div className="text-xs space-y-1">
              <div>
                Manglik Balance:{' '}
                <strong className={result.compatibility.manglikComparison.balanced ? 'text-emerald-300' : 'text-rose-300'}>
                  {result.compatibility.manglikComparison.balanced ? 'Balanced' : 'Mismatch'}
                </strong>
              </div>
              <div>
                Rajju Porutham:{' '}
                <strong className={result.compatibility.rajju.compatible ? 'text-emerald-300' : 'text-amber-300'}>
                  {result.compatibility.rajju.partnerA} / {result.compatibility.rajju.partnerB}
                </strong>
              </div>
            </div>
          </div>

          {result.compatibility.doshas.length > 0 ? (
            <div className="glass-card p-4 border-rose-500/30 space-y-1.5">
              <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Dosha Alerts
              </div>
              {result.compatibility.doshas.map((d, i) => (
                <div key={i} className="text-xs text-slate-300">
                  <strong>{d.name}:</strong> {d.description}
                </div>
              ))}
            </div>
          ) : (
            <div className="glass-card p-4 border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> No major Nadi, Bhakoot, or Manglik mismatch detected.
            </div>
          )}

          <div className="glass-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-cosmos-950 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Koota</th>
                  <th className="px-4 py-2.5">Score</th>
                  <th className="px-4 py-2.5">Analysis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {result.compatibility.kootas.map((k) => (
                  <tr key={k.name}>
                    <td className="px-4 py-2.5 font-semibold text-slate-100">{k.name}</td>
                    <td className="px-4 py-2.5 text-amber-300 font-bold">{k.score} / {k.max}</td>
                    <td className="px-4 py-2.5 text-slate-400">{k.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
