import { useEffect, useState } from 'react';

/**
 * Tiny language store (English / Tamil) shared by the Full Reading, Remedies and Forecast panels.
 * Only the harmless language choice is kept in localStorage.
 */
const KEY = 'velora_lang';
const listeners = new Set();

function readInitial() {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'ta' ? 'ta' : 'en';
  } catch {
    return 'en';
  }
}

let current = readInitial();

export function useLang() {
  const [lang, setLangState] = useState(current);
  useEffect(() => {
    const fn = () => setLangState(current);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  const setLang = (next) => {
    current = next === 'ta' ? 'ta' : 'en';
    try { localStorage.setItem(KEY, current); } catch { /* storage unavailable */ }
    listeners.forEach((fn) => fn());
  };
  return [lang, setLang];
}

export const UI = {
  en: {
    sections: { overall: 'Final Prediction', areas: 'Life Areas', houses: '12 Houses', planets: 'Planets & Nakshatras', remedies: 'Remedies', links: 'How It Connects' },
    reading: 'Your Complete Horoscope Reading',
    period: 'Current period', moonStar: 'Moon star',
    strengths: 'Strengths', challenges: 'Challenges', opportunities: 'Opportunities & timing',
    loading: 'Preparing your full horoscope reading...', downloadPdf: 'Download PDF report', preparing: 'Preparing PDF...',
    house: 'House', pada: 'pada', starLord: 'Star-lord', padaAim: 'Pada aim', navamsa: 'Navamsa',
    interactions: 'How the chart factors interact',
    remedyIntro: 'Traditional, optional practices', why: 'Why', deity: 'Deity', day: 'Day', mantra: 'Mantra', charity: 'Charity',
    conduct: 'Conduct', colour: 'Colour', temple: 'Temple', fasting: 'Fasting', stone: 'Stone', note: 'Please note', tips: 'General tips',
    language: 'Language',
    forecast: {
      day: 'Day', month: 'Month', today: 'Today', loading: 'Preparing your forecast...', dos: 'Good for', avoids: 'Take care with',
      gochara: 'Planet transits', dasha: 'Running period', panchang: 'Panchangam (birth place)', tithi: 'Tithi', nakshatra: 'Nakshatra',
      sunrise: 'Sunrise', sunset: 'Sunset', rahu: 'Rahu Kalam', yama: 'Yamagandam', abhijit: 'Abhijit', score: 'Score',
      legend: 'Tap a day to see its details. Dot = Chandrashtama.', prev: 'Previous', next: 'Next', pickDate: 'Pick a date',
      wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    },
    transits: {
      title: 'Live Planetary Transit Predictions',
      subtitle: 'Astronomical Lahiri sidereal transits for Jupiter (Guru), Saturn (Shani), Rahu & Ketu personalized to your birth chart.',
      loading: 'Calculating live ephemeris positions & personalized transit effects...',
      today: 'Today',
      previewDate: 'Preview date',
      notifications: 'Important Transit Alerts & Upcoming Changes',
      liveSnapshot: 'Live Sidereal Positions',
      fromLagna: 'From Lagna',
      fromMoon: 'From Moon (Rasi)',
      nakshatra: 'Nakshatra',
      pada: 'Pada',
      retrograde: 'Retrograde',
      currentPeriod: 'Current Transit',
      upcomingPeriod: 'Upcoming',
      daysLeft: 'days left',
      startsIn: 'Starts in',
      days: 'days',
      complete: 'complete',
      selectPeriod: 'Inspect transit window',
      chartFactors: 'Birth Chart Factors Activated',
      positiveTitle: 'Positive Effects',
      negativeTitle: 'Challenging / Watch Points',
      domainsTitle: 'Life-Area Effects (7 Pillars)',
      upcomingSchedule: 'Upcoming Planetary Transit Calendar (6-Year View)',
      doubleTransit: 'Double Transit Active on Houses',
      guidance: 'Traditional Guidance',
      favorable: 'Favorable',
      mixed: 'Mixed',
      challenging: 'Challenging',
      strengthLabel: 'Positive',
      cautionLabel: 'Caution',
      natalOccupants: 'Natal Planets in Sign',
      aspectsCast: 'Aspects Cast (Graha Drishti)',
      ashtakavarga: 'Ashtakavarga Strength',
      taraDasha: 'Nakshatra & Dasha Link',
      noneInSign: 'No natal planets in this sign',
      retroReturn: 'Retrograde Re-entry',
      houseWord: 'House',
      planetCol: 'Planet',
      signCol: 'Sign',
      datesCol: 'Start → End Dates',
      effectCol: 'Effect',
    },
  },
  ta: {
    sections: { overall: 'இறுதிப் பலன்', areas: 'வாழ்க்கைத் துறைகள்', houses: '12 வீடுகள்', planets: 'கிரகங்கள் & நட்சத்திரங்கள்', remedies: 'பரிகாரங்கள்', links: 'இணைப்புகள்' },
    reading: 'உங்கள் முழு ஜாதக பலன்',
    period: 'நடப்பு காலகட்டம்', moonStar: 'சந்திர நட்சத்திரம்',
    strengths: 'பலங்கள்', challenges: 'சவால்கள்', opportunities: 'வாய்ப்புகள் மற்றும் காலம்',
    loading: 'உங்கள் முழு ஜாதக பலன் தயாராகிறது...', downloadPdf: 'PDF அறிக்கையைப் பதிவிறக்குக', preparing: 'PDF தயாராகிறது...',
    house: 'வீடு', pada: 'பாதம்', starLord: 'நட்சத்திர அதிபதி', padaAim: 'பாத நோக்கம்', navamsa: 'நவாம்சம்',
    interactions: 'ஜாதகக் காரணிகள் எவ்வாறு இணைகின்றன',
    remedyIntro: 'பாரம்பரிய, விருப்பத்துக்குரிய நடைமுறைகள்', why: 'காரணம்', deity: 'தெய்வம்', day: 'கிழமை', mantra: 'மந்திரம்', charity: 'தானம்',
    conduct: 'நடத்தை', colour: 'நிறம்', temple: 'கோயில்', fasting: 'விரதம்', stone: 'கல்', note: 'முக்கியக் குறிப்பு', tips: 'பொதுவான குறிப்புகள்',
    language: 'மொழி',
    forecast: {
      day: 'நாள்', month: 'மாதம்', today: 'இன்று', loading: 'உங்கள் பலன் தயாராகிறது...', dos: 'நல்லது', avoids: 'கவனம் தேவை',
      gochara: 'கிரகப் பெயர்ச்சி', dasha: 'நடப்பு காலகட்டம்', panchang: 'பஞ்சாங்கம் (பிறந்த இடம்)', tithi: 'திதி', nakshatra: 'நட்சத்திரம்',
      sunrise: 'சூரிய உதயம்', sunset: 'சூரிய அஸ்தமனம்', rahu: 'ராகு காலம்', yama: 'எமகண்டம்', abhijit: 'அபிஜித்', score: 'மதிப்பெண்',
      legend: 'ஒரு நாளைத் தொட்டால் விவரம் தெரியும். புள்ளி = சந்திராஷ்டமம்.', prev: 'முந்தையது', next: 'அடுத்தது', pickDate: 'தேதியைத் தேர்ந்தெடுக்கவும்',
      wd: ['ஞா', 'தி', 'செ', 'பு', 'வி', 'வெ', 'ச'],
    },
    transits: {
      title: 'நிகழ்நேர கிரகப் பெயர்ச்சி பலன்கள்',
      subtitle: 'உங்கள் பிறப்பு ஜாதகத்தின் அடிப்படையில் குரு, சனி, ராகு மற்றும் கேது பெயர்ச்சி தேதிகள் மற்றும் தனிப்பயன் பலன்கள்.',
      loading: 'நிகழ்நேர கிரக நிலைகளும் உங்கள் ஜாதகப் பலன்களும் கணிக்கப்படுகின்றன...',
      today: 'இன்று',
      previewDate: 'தேதி தேர்வு',
      notifications: 'முக்கிய கிரகப் பெயர்ச்சி அறிவிப்புகள் & எச்சரிக்கைகள்',
      liveSnapshot: 'நிகழ்நேர கிரக நிலைகள்',
      fromLagna: 'லக்னத்திலிருந்து',
      fromMoon: 'ராசியிலிருந்து (சந்திரன்)',
      nakshatra: 'நட்சத்திரம்',
      pada: 'பாதம்',
      retrograde: 'வக்ரம்',
      currentPeriod: 'நடப்பு பெயர்ச்சி',
      upcomingPeriod: 'வரவிருக்கும் பெயர்ச்சி',
      daysLeft: 'நாட்கள் மீதி',
      startsIn: 'தொடக்கம்:',
      days: 'நாட்களில்',
      complete: 'நிறைவு',
      selectPeriod: 'பெயர்ச்சி காலத்தைத் தேர்ந்தெடுக்கவும்',
      chartFactors: 'ஜாதகத்தில் தூண்டப்படும் அம்சங்கள்',
      positiveTitle: 'நற்பலன்கள் (Positive Effects)',
      negativeTitle: 'கவனம் தேவைப்படும் அம்சங்கள்',
      domainsTitle: '7 வாழ்க்கைத் துறைகளில் தாக்கம்',
      upcomingSchedule: 'வரவிருக்கும் கிரகப் பெயர்ச்சி கால அட்டவணை',
      doubleTransit: 'குரு-சனி இரட்டைப் பெயர்ச்சி வீடுகள்',
      guidance: 'பாரம்பரிய வழிகாட்டுதல்',
      favorable: 'சாதகம்',
      mixed: 'கலவை',
      challenging: 'கவனம்',
      strengthLabel: 'நன்மை',
      cautionLabel: 'எச்சரிக்கை',
      natalOccupants: 'இந்த ராசியில் உள்ள பிறப்பு கிரகங்கள்',
      aspectsCast: 'பார்வை விழும் வீடுகள்',
      ashtakavarga: 'அஷ்டகவர்க்க பலம்',
      taraDasha: 'நட்சத்திரம் & தசா தொடர்பு',
      noneInSign: 'பிறப்பு கிரகங்கள் எதுவும் இல்லை',
      retroReturn: 'வக்ர மறுபிரவேசம்',
      houseWord: 'வீடு',
      planetCol: 'கிரகம்',
      signCol: 'ராசி',
      datesCol: 'தொடக்கம் → முடிவு தேதி',
      effectCol: 'பலன்',
    },
  },
};
