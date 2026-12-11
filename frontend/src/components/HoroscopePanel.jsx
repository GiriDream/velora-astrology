import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Home, Star, Link2, Flower2, Download } from 'lucide-react';
import { apiFetch, apiDownload } from '../api/client';
import { UI, useLang } from '../i18n';

const LABEL_STYLE = {
  'Very favourable': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Favourable: 'bg-green-500/15 text-green-300 border-green-500/30',
  Mixed: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Needs care': 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Challenging: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'Very strong': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Strong: 'bg-green-500/15 text-green-300 border-green-500/30',
  Moderate: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Challenged: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Weak: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  high: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  supportive: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

function Badge({ styleKey, text }) {
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${LABEL_STYLE[styleKey] || 'bg-slate-800 text-slate-300 border-slate-700'}`}>
      {text}
    </span>
  );
}

function List({ title, items, tone }) {
  if (!items?.length) return null;
  const color = tone === 'good' ? 'text-emerald-300' : tone === 'bad' ? 'text-rose-300' : 'text-amber-300';
  return (
    <div className="space-y-1.5">
      <h5 className={`text-xs font-bold uppercase tracking-wide ${color}`}>{title}</h5>
      <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  );
}

function Collapsible({ title, right, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="glass-card p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-3 text-left" aria-expanded={open}>
        <span className="font-bold text-slate-100 text-sm">{title}</span>
        <span className="flex items-center gap-2 shrink-0">
          {right}
          {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </span>
      </button>
      {open && <div className="mt-3 space-y-2 text-xs text-slate-300 leading-relaxed">{children}</div>}
    </div>
  );
}

export function LangToggle() {
  const [lang, setLang] = useLang();
  return (
    <div className="inline-flex rounded-full border border-slate-700 overflow-hidden text-xs" role="group" aria-label={UI[lang].language}>
      {[['en', 'English'], ['ta', 'தமிழ்']].map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setLang(id)}
          aria-pressed={lang === id}
          className={`px-3 py-1.5 font-semibold transition ${lang === id ? 'bg-amber-500/25 text-amber-200' : 'bg-cosmos-950/60 text-slate-300 hover:text-white'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function RemedyCard({ item, t }) {
  const rows = [
    [t.why, item.reasons.join('; ')],
    [t.deity, item.deity],
    [t.day, item.day],
    [t.mantra, `${item.mantra}. ${item.japa}`],
    [t.charity, item.charity],
    [t.conduct, item.lifestyle],
    [t.colour, item.colour],
    [t.temple, item.temple],
    [t.fasting, item.fasting],
    [t.stone, item.gemstone],
  ].filter(([, v]) => v);
  return (
    <div className="glass-card p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-slate-100 text-sm">{item.planetLabel}</h4>
        <Badge styleKey={item.priority} text={item.priorityText} />
      </div>
      <dl className="space-y-1.5 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="text-amber-300 font-semibold shrink-0 w-20">{k}</dt>
            <dd className="text-slate-300 leading-relaxed">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function HoroscopePanel({ profileId }) {
  const [lang] = useLang();
  const t = UI[lang];
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState('overall');
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/horoscope/${profileId}?lang=${lang}`)
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(e.message || 'Could not build the reading.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profileId, lang]);

  async function downloadPdf() {
    setPdfBusy(true);
    setError('');
    try {
      await apiDownload(`/report/${profileId}?lang=${lang}`, `velora-horoscope-${lang}.pdf`);
    } catch (e) {
      setError(e.message || 'Could not create the PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  const SECTIONS = [
    { id: 'overall', icon: BookOpen }, { id: 'areas', icon: Star }, { id: 'houses', icon: Home },
    { id: 'planets', icon: Star }, { id: 'remedies', icon: Flower2 }, { id: 'links', icon: Link2 },
  ];

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Horoscope sections">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(s.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${active ? 'bg-amber-500/20 border-amber-500/50 text-amber-200' : 'bg-cosmos-950/60 border-slate-800 text-slate-300 hover:border-slate-600'}`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.sections[s.id]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <LangToggle />
        <button
          type="button"
          onClick={downloadPdf}
          disabled={pdfBusy}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500 text-cosmos-950 hover:bg-amber-400 disabled:opacity-60 transition"
        >
          <Download className="w-3.5 h-3.5" /> {pdfBusy ? t.preparing : t.downloadPdf}
        </button>
      </div>
    </div>
  );

  if (loading && !data) {
    return <div role="status" className="glass-card p-8 text-sm text-slate-300 text-center">{t.loading}</div>;
  }
  if (error && !data) {
    return <div role="alert" className="glass-card p-6 text-sm text-rose-300">{error}</div>;
  }
  if (!data) return null;

  const { reading, remedies } = data;
  const { overall } = reading;

  return (
    <div className="space-y-4">
      {header}
      {error && <div role="alert" className="text-xs text-rose-300">{error}</div>}
      <div className={loading ? 'opacity-60 transition' : 'transition'} aria-busy={loading}>
        {section === 'overall' && (
          <div className="glass-card p-5 space-y-4">
            <div>
              <h3 className="font-bold text-amber-300 text-base">{t.reading}</h3>
              <p className="text-sm text-slate-100 font-semibold mt-0.5">{overall.headline}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {t.period}: {reading.summary.currentPeriod || 'n/a'} &middot; {t.moonStar}: {reading.summary.moonNakshatra}
              </p>
            </div>
            <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
              {overall.paragraphs.map((p) => <p key={p}>{p}</p>)}
            </div>
            <div className="grid md:grid-cols-3 gap-4 pt-2 border-t border-slate-800/70">
              <List title={t.strengths} items={overall.strengths} tone="good" />
              <List title={t.challenges} items={overall.challenges} tone="bad" />
              <List title={t.opportunities} items={overall.opportunities} />
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{reading.disclaimer}</p>
          </div>
        )}

        {section === 'areas' && (
          <div className="space-y-3">
            {reading.areas.map((a, i) => (
              <Collapsible key={a.id} defaultOpen={i === 0} title={a.title} right={<Badge styleKey={a.label} text={a.labelText} />}>
                <p className="text-slate-200">{a.narrative}</p>
              </Collapsible>
            ))}
          </div>
        )}

        {section === 'houses' && (
          <div className="space-y-3">
            {reading.houses.map((h) => (
              <Collapsible key={h.house} title={`${t.house} ${h.house}: ${h.name} (${h.short})`} right={<Badge styleKey={h.strength} text={h.strengthText} />}>
                <p className="text-slate-400">{h.significance}</p>
                <p className="text-slate-200">{h.reading}</p>
              </Collapsible>
            ))}
          </div>
        )}

        {section === 'planets' && (
          <div className="space-y-3">
            {reading.planets.map((p) => (
              <Collapsible key={p.planet} title={`${p.planetLabel} - ${p.sign}: ${p.nakshatra.name}, ${t.pada} ${p.nakshatra.pada}`} right={<Badge styleKey={p.strengthLabel} text={p.strengthText} />}>
                <p className="text-slate-400">
                  {t.house} {p.house} &middot; {p.degree} &middot; {t.starLord} {p.nakshatra.lordLabel} &middot; {t.padaAim}: {p.padaAim} &middot; {t.navamsa}: {p.navamsaSign}
                </p>
                <p className="text-slate-200">{p.reading}</p>
              </Collapsible>
            ))}
          </div>
        )}

        {section === 'remedies' && remedies && (
          <div className="space-y-3">
            <div className="glass-card p-4 space-y-1">
              <h4 className="font-bold text-amber-300 text-sm">{t.remedyIntro}</h4>
              <p className="text-xs text-slate-300 leading-relaxed">{remedies.summary}</p>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {remedies.items.map((it) => <RemedyCard key={it.planet} item={it} t={t} />)}
            </div>
            <div className="glass-card p-4 grid md:grid-cols-2 gap-4">
              <List title={t.note} items={remedies.cautions} tone="bad" />
              <List title={t.tips} items={remedies.general} />
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{remedies.disclaimer}</p>
          </div>
        )}

        {section === 'links' && (
          <div className="glass-card p-5 space-y-2">
            <h4 className="font-bold text-amber-300 text-sm">{t.interactions}</h4>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              {reading.interactions.map((i) => <li key={i.text}>{i.text}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
