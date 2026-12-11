import React from 'react';
import {
  Sparkles, ArrowRight, Compass, CalendarRange, CheckCircle2, Bot, Clock,
  Heart, Sun, Users, Check,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import ZodiacWheel from './ZodiacWheel';

const CAPABILITIES = [
  { icon: CheckCircle2, title: 'Check the past first', desc: 'See 3 to 5 turning points from your own history and mark each one Yes, Partly or No before you trust any forecast.' },
  { icon: Clock, title: 'Dasha and Bhukti explorer', desc: 'Browse the full 100-year Vimshottari tree and jump to any date to see what was running.' },
  { icon: Heart, title: 'Marriage and career', desc: 'D9 and D10 are cross-checked with the double-transit rule, plus a job vs. business fit score.' },
  { icon: Bot, title: 'AI chat that cannot guess', desc: 'Answers come only from your saved chart data, so placements and dates are never invented.' },
];

const STEPS = [
  { title: 'Enter your birth details', desc: 'Date, exact time and city. We find coordinates and time zone, and warn you about daylight-saving edge cases.' },
  { title: 'We calculate everything', desc: 'Lahiri sidereal positions, D1/D9/D10, Shadbala, yogas and a 100-year Dasha. All plain math, no language model involved.' },
  { title: 'Audit, plan and ask', desc: 'Confirm past events on the Life Audit tab, explore green and red windows, then ask the AI astrologer.' },
];

export default function LandingPage({ onGetStarted, onSignIn }) {
  return (
    <div className="min-h-screen text-slate-100 relative overflow-x-hidden">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/60 bg-cosmos-950/60 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="icon-tile !h-9 !w-9"><Sparkles className="w-[18px] h-[18px]" /></span>
            <span className="font-display text-lg font-semibold tracking-tight text-slate-100">Velora Astrology</span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-amber-300">Features</a>
            <a href="#accuracy" className="hover:text-amber-300">Life audit</a>
            <a href="#workflow" className="hover:text-amber-300">How it works</a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={onSignIn} className="btn-ghost !py-2 !px-4 !text-xs hidden sm:inline-flex">Sign in</button>
            <button onClick={onGetStarted} className="btn-primary !py-2 !px-4 !text-xs">
              Get started <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="relative max-w-7xl mx-auto px-5 pt-14 pb-20 lg:pt-20 lg:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-7">
            <span className="chip animate-rise">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-twinkle" />
              Built on exact Lahiri sidereal astronomy
            </span>

            <h1
              className="animate-rise text-[2.6rem] sm:text-6xl font-semibold leading-[1.04] text-slate-100"
              style={{ animationDelay: '80ms' }}
            >
              Your birth chart, read with dates attached.
            </h1>

            <p
              className="animate-rise text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed"
              style={{ animationDelay: '160ms' }}
            >
              Velora Astrology works out your D1, D9 and D10 charts, yogas and a 100-year Dasha from real planetary positions,
              then shows <em className="not-italic font-semibold text-slate-100">when</em> each period is likely to work for you.
              Start by checking it against your own past.
            </p>

            <div className="animate-rise flex flex-wrap items-center gap-3" style={{ animationDelay: '240ms' }}>
              <button onClick={onGetStarted} className="btn-primary !px-6 !py-3.5 !text-[15px]">
                Create your Kundli <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={onSignIn} className="btn-ghost !px-6 !py-3.5 !text-[15px]">
                I already have an account
              </button>
            </div>

            <ul className="animate-rise flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300 pt-2" style={{ animationDelay: '320ms' }}>
              {['North and South Indian charts', '20+ yogas with activation dates', 'Dark and light mode'].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" /> {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Wheel + floating sample cards */}
          <div className="lg:col-span-6 relative mx-auto w-full max-w-[560px]">
            <ZodiacWheel className="w-full h-auto drop-shadow-[0_0_60px_rgba(124,92,255,.35)]" />

            <div className="glass-card absolute -left-2 top-[8%] sm:-left-8 p-3.5 w-52 animate-float">
              <div className="text-xs text-slate-400">Running now (sample)</div>
              <div className="font-display text-xl font-semibold text-slate-100 mt-0.5">Saturn › Jupiter</div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                <div className="h-full w-[62%] rounded-full bg-gradient-to-r from-amber-400 to-orange-400" />
              </div>
            </div>

            <div className="glass-card absolute -right-2 bottom-[10%] sm:-right-6 p-3.5 w-56 animate-float" style={{ animationDelay: '-3s' }}>
              <div className="text-xs text-slate-400">Past event check (sample)</div>
              <div className="text-sm font-semibold text-slate-100 mt-0.5">Did a big change happen around 2019?</div>
              <div className="mt-2 flex gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300">Yes</span>
                <span className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300">Partly</span>
                <span className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300">No</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature showcase */}
      <section id="features" className="relative max-w-7xl mx-auto px-5 py-16 space-y-10">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl sm:text-4xl font-semibold text-slate-100">Every reading traces back to a degree.</h2>
          <p className="text-slate-300 leading-relaxed">
            No generic sun-sign filler. Each prediction points to planetary degrees, nakshatra padas and Shadbala, so you can see why it was said.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[
            {
              img: '/images/kundli-geometry.jpg', alt: 'Kundli geometry and divisional charts', icon: Compass,
              kicker: 'Charts and yoga timing', title: 'D1, D9, D10 and “when will it work?”',
              body: 'Switch between South and North Indian styles. Rajayogas, Parivartana, Pancha Mahapurusha, Gajakesari, Neecha Bhanga and doshas are detected, then matched to the month and year their Dasha and transits line up.',
            },
            {
              img: '/images/planetary-transits.jpg', alt: 'Planetary transits and double transit timing', icon: CalendarRange,
              kicker: 'Transits and zones', title: 'Sade Sati, green and red windows',
              body: 'Current Dasha, Bhukti and Pratyantar are combined with live Saturn, Jupiter, Rahu and Ketu transits. Peak periods for career and marriage come from the double-transit rule.',
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <article key={f.title} className="glass-card overflow-hidden group">
                <div className="h-56 overflow-hidden relative">
                  <img src={f.img} alt={f.alt} className="w-full h-full object-cover group-hover:scale-105 transition duration-700" />
                  <div className="absolute inset-0 bg-gradient-to-t from-cosmos-900 via-cosmos-900/30 to-transparent" />
                </div>
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                    <Icon className="w-4 h-4" /> {f.kicker}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-slate-100">{f.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{f.body}</p>
                </div>
              </article>
            );
          })}
        </div>

        <div id="accuracy" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="glass-card p-5 space-y-3">
                <span className="icon-tile"><Icon className="w-5 h-5" /></span>
                <h4 className="font-semibold text-slate-100">{item.title}</h4>
                <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Workflow (a real sequence, so numbered) */}
      <section id="workflow" className="relative max-w-7xl mx-auto px-5 py-16 border-t border-slate-800/60">
        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-100 max-w-xl">Three steps from birth time to a plan.</h2>

        <ol className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {STEPS.map((s, i) => (
            <li key={s.title} className="glass-card p-6 relative">
              <span className="font-display text-5xl font-semibold text-amber-400/30 leading-none">{i + 1}</span>
              <h3 className="mt-3 font-semibold text-slate-100">{s.title}</h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">{s.desc}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 glass-card p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 bg-gradient-to-r from-cosmos-900/80 via-cosmos-900/60 to-amber-500/15">
          <div className="space-y-3">
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-slate-100">Audit your past. Time your next move.</h3>
            <p className="text-sm text-slate-300 flex flex-wrap items-center gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Sun className="w-4 h-4 text-amber-400" /> Daily Panchangam</span>
              <span className="inline-flex items-center gap-1.5"><Users className="w-4 h-4 text-amber-400" /> 36-point Gun Milan</span>
              <span className="inline-flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-amber-400" /> Yoga activation dates</span>
            </p>
          </div>
          <button onClick={onGetStarted} className="btn-primary !px-6 !py-3.5 shrink-0">
            Open my dashboard <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <footer className="relative border-t border-slate-800/60 py-7 text-center text-xs text-slate-500">
        Velora Astrology &middot; Crafted by Giri &middot; Lahiri sidereal calculations (Swiss Ephemeris or Astronomy Engine) and an AI layer limited to your computed chart data.
      </footer>
    </div>
  );
}
