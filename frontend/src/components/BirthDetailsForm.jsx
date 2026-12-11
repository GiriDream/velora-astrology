import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Sparkles, AlertTriangle, Loader2, Pencil } from 'lucide-react';
import { apiFetch } from '../api/client';

const FIELD =
  'w-full px-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:border-amber-400';

const DEFAULT_PLACE = {
  placeName: 'Chennai, Tamil Nadu, India',
  lat: 13.0827,
  lon: 80.2707,
  tzIdentifier: 'Asia/Kolkata',
};

const normTime = (t) => {
  const [h = '0', m = '0', s = '0'] = String(t || '').split(':');
  return [h, m, s].map((x) => String(Number(x) || 0).padStart(2, '0')).join(':');
};

/**
 * Create a new chart, or (when `initialProfile` is passed) edit an existing one.
 * onSaved receives the API response: { profile, timeline, birthChanged? }
 */
export default function BirthDetailsForm({
  onSaved, onCancel, initialProfile = null, initialLabel = 'Self', isPrimary = true,
}) {
  const editing = Boolean(initialProfile);
  const start = initialProfile?.birthInput;

  const [name, setName] = useState(start?.name || '');
  const [gender, setGender] = useState(start?.gender || 'male');
  const [dateLocal, setDateLocal] = useState(start?.dateLocal || '1993-08-14');
  const [timeLocal, setTimeLocal] = useState(start?.timeLocal || '09:42');
  const [placeQuery, setPlaceQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedPlace, setSelectedPlace] = useState(
    start
      ? { placeName: start.placeName, lat: start.lat, lon: start.lon, tzIdentifier: start.tzIdentifier }
      : DEFAULT_PLACE
  );
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const searchTimerRef = useRef(null);
  const searchSeqRef = useRef(0);

  useEffect(() => () => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
  }, []);

  // In edit mode, warn when the change affects the astronomical chart itself
  const chartWillChange = editing && (
    dateLocal !== start.dateLocal
    || normTime(timeLocal) !== normTime(start.timeLocal)
    || Math.abs(Number(selectedPlace.lat) - Number(start.lat)) > 1e-6
    || Math.abs(Number(selectedPlace.lon) - Number(start.lon)) > 1e-6
    || selectedPlace.tzIdentifier !== start.tzIdentifier
  );

  function handlePlaceSearch(val) {
    setPlaceQuery(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setSearching(false);
      setSuggestions([]);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const data = await apiFetch(`/geocode/search?q=${encodeURIComponent(trimmed)}`);
        if (seq === searchSeqRef.current) {
          setSuggestions(data.results || []);
        }
      } catch {
        if (seq === searchSeqRef.current) {
          setSuggestions([]);
        }
      } finally {
        if (seq === searchSeqRef.current) {
          setSearching(false);
        }
      }
    }, 250);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        gender,
        dateLocal,
        timeLocal,
        placeName: selectedPlace.placeName,
        lat: selectedPlace.lat,
        lon: selectedPlace.lon,
        tzIdentifier: selectedPlace.tzIdentifier,
      };
      const data = editing
        ? await apiFetch(`/kundli/${initialProfile._id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiFetch('/kundli', { method: 'POST', body: JSON.stringify({ ...payload, label: initialLabel, isPrimary }) });
      onSaved(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass-card p-6 space-y-5 max-w-2xl mx-auto animate-rise">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-100 flex items-center gap-2">
            {editing ? <Pencil className="w-5 h-5 text-amber-400" /> : <Sparkles className="w-5 h-5 text-amber-400" />}
            {editing ? 'Edit birth details' : 'Generate your Kundli'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Sidereal zodiac, Lahiri Ayanamsa, time zone and daylight saving found automatically from the place.
          </p>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="text-sm text-slate-400 hover:text-slate-100">
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {chartWillChange && (
        <div role="status" className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Changing the date, time or place recalculates every section. Your Life Audit answers and AI chat history for this chart will be cleared, because they belonged to the old chart.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="bd-name" className="block text-xs font-medium text-slate-300 mb-1">Full name</label>
          <input id="bd-name" type="text" required placeholder="e.g., Arjun Sharma" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="bd-gender" className="block text-xs font-medium text-slate-300 mb-1">Gender (used for the marriage karaka)</label>
          <select id="bd-gender" value={gender} onChange={(e) => setGender(e.target.value)} className={FIELD}>
            <option value="male">Male (Venus karaka)</option>
            <option value="female">Female (Jupiter karaka)</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="bd-date" className="block text-xs font-medium text-slate-300 mb-1">Date of birth</label>
          <input id="bd-date" type="date" required value={dateLocal} onChange={(e) => setDateLocal(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="bd-time" className="block text-xs font-medium text-slate-300 mb-1">Exact time of birth (24h)</label>
          <input id="bd-time" type="time" step="1" required value={timeLocal} onChange={(e) => setTimeLocal(e.target.value)} className={FIELD} />
        </div>
      </div>

      <div className="relative">
        <label htmlFor="bd-place" className="block text-xs font-medium text-slate-300 mb-1">
          {editing ? 'Change place of birth (optional)' : 'Place of birth'}
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-amber-400 absolute left-3 top-2.5" />
          <input
            id="bd-place"
            type="text"
            placeholder="Type a city, e.g. Chennai, Mumbai, London"
            value={placeQuery}
            onChange={(e) => handlePlaceSearch(e.target.value)}
            className={`${FIELD} pl-9 pr-8`}
            autoComplete="off"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin text-amber-400 absolute right-3 top-2.5" />}
        </div>

        {suggestions.length > 0 && (
          <div className="absolute z-20 mt-1 w-full rounded-xl bg-cosmos-800 border border-slate-700 shadow-xl max-h-48 overflow-y-auto">
            {suggestions.map((s, idx) => (
              <button
                key={`${s.placeName}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedPlace(s);
                  setPlaceQuery(s.placeName);
                  setSuggestions([]);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-amber-500/15 border-b border-slate-700/50 last:border-none"
              >
                <div className="font-medium text-slate-100">{s.placeName}</div>
                <div className="text-slate-400">
                  {s.lat.toFixed(4)}, {s.lon.toFixed(4)} &middot; {s.tzIdentifier}
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="mt-2 px-3 py-2 rounded-xl bg-cosmos-950/60 border border-slate-800 text-xs text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
          <span><strong>Selected:</strong> {selectedPlace.placeName}</span>
          <span><strong>Lat/Lon:</strong> {selectedPlace.lat}, {selectedPlace.lon}</span>
          <span><strong>Time zone:</strong> {selectedPlace.tzIdentifier}</span>
        </div>
      </div>

      <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {loading
          ? 'Calculating ephemeris, yogas and 100-year Dasha...'
          : editing ? 'Save changes and recalculate' : 'Compute Kundli and Life Audit'}
      </button>
    </form>
  );
}
