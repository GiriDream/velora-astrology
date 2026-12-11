/**
 * report/pdfReport.js: renders the complete horoscope report (reading + remedies + monthly forecast) as a PDF.
 * English or Tamil. Tamil text needs a Tamil font and Latin text/digits need a Latin font, so every string is
 * split into script runs and drawn with the matching bundled Noto Sans font (SIL Open Font License).
 */
const path = require('path');
const PDFDocument = require('pdfkit');

const FONT_DIR = path.join(__dirname, '..', '..', 'assets', 'fonts');
const COLORS = { ink: '#1e293b', muted: '#64748b', accent: '#b45309', rule: '#cbd5e1', head: '#0f172a' };
const RATING_COLORS = { excellent: '#16a34a', good: '#84cc16', average: '#fbbf24', careful: '#fb923c', difficult: '#ef4444' };

const LABELS = {
  en: {
    title: 'Velora Astrology', subtitle: 'Complete Horoscope Report',
    birth: 'Birth details', name: 'Name', born: 'Born', place: 'Place', ascendant: 'Ascendant', moon: 'Moon', period: 'Running period',
    reading: 'Your Complete Reading', strengths: 'Strengths', challenges: 'Challenges', opportunities: 'Opportunities & timing',
    areas: 'Life Areas', houses: '12 Houses (Bhavas)', planets: 'Planets, Nakshatras & Padas', links: 'How the Chart Factors Connect',
    remedies: 'Remedies (optional, traditional)', forecast: 'Forecast', note: 'Important note',
    why: 'Why', mantra: 'Mantra', day: 'Day', deity: 'Deity', charity: 'Charity', lifestyle: 'Conduct', colour: 'Colour', temple: 'Temple', fasting: 'Fasting', gem: 'Stone',
    house: 'House', lord: 'Lord', page: 'Page', of: 'of', weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bestWorst: 'Calendar: green is more supportive, orange/red needs extra care; a dark dot marks Chandrashtama (Moon in your 8th).',
  },
  ta: {
    title: 'வெலோரா ஜோதிடம்', subtitle: 'முழு ஜாதக அறிக்கை',
    birth: 'பிறப்பு விவரங்கள்', name: 'பெயர்', born: 'பிறப்பு', place: 'இடம்', ascendant: 'லக்னம்', moon: 'சந்திரன்', period: 'நடப்பு காலகட்டம்',
    reading: 'உங்கள் முழு ஜாதக பலன்', strengths: 'பலங்கள்', challenges: 'சவால்கள்', opportunities: 'வாய்ப்புகள் மற்றும் காலம்',
    areas: 'வாழ்க்கைத் துறைகள்', houses: '12 வீடுகள் (பாவங்கள்)', planets: 'கிரகங்கள், நட்சத்திரங்கள் மற்றும் பாதங்கள்', links: 'ஜாதகக் காரணிகள் எவ்வாறு இணைகின்றன',
    remedies: 'பரிகாரங்கள் (விருப்பத்துக்குரியவை, பாரம்பரியமானவை)', forecast: 'மாதப் பலன்', note: 'முக்கியக் குறிப்பு',
    why: 'காரணம்', mantra: 'மந்திரம்', day: 'கிழமை', deity: 'தெய்வம்', charity: 'தானம்', lifestyle: 'நடத்தை', colour: 'நிறம்', temple: 'கோயில்', fasting: 'விரதம்', gem: 'கல்',
    house: 'வீடு', lord: 'அதிபதி', page: 'பக்கம்', of: '/', weekdays: ['ஞா', 'தி', 'செ', 'பு', 'வி', 'வெ', 'ச'], bestWorst: 'நாள்காட்டி: பச்சை அதிக ஆதரவு, ஆரஞ்சு/சிவப்பு கூடுதல் கவனம்; கருப்பு புள்ளி சந்திராஷ்டமத்தைக் குறிக்கும்.',
  },
};

const isTamilChar = (ch) => /[\u0B80-\u0BFF\u200C\u200D]/.test(ch);

function splitRuns(text) {
  const runs = [];
  for (const ch of String(text)) {
    const f = isTamilChar(ch) ? 'T' : 'L';
    if (runs.length && runs[runs.length - 1].f === f) runs[runs.length - 1].t += ch;
    else runs.push({ f, t: ch });
  }
  return runs;
}

class Writer {
  constructor(doc) {
    this.doc = doc;
    doc.registerFont('L', path.join(FONT_DIR, 'NotoSans-Regular.woff'));
    doc.registerFont('LB', path.join(FONT_DIR, 'NotoSans-Bold.woff'));
    doc.registerFont('T', path.join(FONT_DIR, 'NotoSansTamil-Regular.woff'));
    doc.registerFont('TB', path.join(FONT_DIR, 'NotoSansTamil-Bold.woff'));
    this.width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  }

  ensure(space) {
    const { doc } = this;
    if (doc.y + space > doc.page.height - doc.page.margins.bottom - 30) doc.addPage();
  }

  write(text, { size = 10, bold = false, color = COLORS.ink, indent = 0, gap = 4, lineGap = 2, align = 'left', x = null } = {}) {
    const { doc } = this;
    const runs = splitRuns(text);
    if (!runs.length) return;
    const left = x ?? doc.page.margins.left + indent;
    const width = this.width - indent;
    doc.fillColor(color).fontSize(size);
    doc.x = left;
    runs.forEach((r, i) => {
      const opts = { width, align, lineGap, continued: i < runs.length - 1 };
      doc.font(r.f + (bold ? 'B' : ''));
      // NOTE: pdfkit drops the options object when x is undefined, so options go second for follow-up runs.
      if (i === 0) doc.text(r.t, left, doc.y, opts);
      else doc.text(r.t, opts);
    });
    doc.moveDown(gap / 10);
    doc.x = doc.page.margins.left;
  }

  h1(text) { this.ensure(60); this.write(text, { size: 16, bold: true, color: COLORS.head, gap: 3 }); this.rule(); }

  h2(text, color = COLORS.accent) { this.ensure(48); this.write(text, { size: 11.5, bold: true, color, gap: 2 }); }

  p(text, opts = {}) { this.write(text, { size: 10, ...opts }); }

  bullet(text, indent = 10) {
    this.ensure(26);
    const { doc } = this;
    const y = doc.y;
    doc.font('L').fontSize(10).fillColor(COLORS.accent).text('•', doc.page.margins.left + indent - 8, y, { lineBreak: false });
    doc.y = y;
    this.write(text, { size: 9.5, indent: indent + 4, gap: 2 });
  }

  kv(label, value) {
    if (!value) return;
    this.write(`${label}: ${value}`, { size: 9.5, indent: 6, gap: 2 });
  }

  rule() {
    const { doc } = this;
    const y = doc.y + 1;
    doc.moveTo(doc.page.margins.left, y).lineTo(doc.page.margins.left + this.width, y).lineWidth(0.6).strokeColor(COLORS.rule).stroke();
    doc.y = y + 6;
  }
}

function drawCalendar(w, labels, forecast) {
  const { doc } = w;
  const cell = { w: 68, h: 34 };
  const left = doc.page.margins.left;
  w.ensure(cell.h * 7 + 20);
  // weekday header
  let y = doc.y;
  labels.weekdays.forEach((name, i) => {
    const runs = splitRuns(name);
    doc.fillColor(COLORS.muted).fontSize(8.5);
    runs.forEach((run, k) => {
      doc.font(`${run.f}B`);
      if (k === 0) doc.text(run.t, left + i * cell.w, y, { width: cell.w, align: 'center', lineBreak: false });
    });
  });
  y += 14;
  const first = new Date(`${forecast.days[0].date}T00:00:00Z`).getUTCDay();
  forecast.days.forEach((d, idx) => {
    const pos = first + idx;
    const col = pos % 7;
    const row = Math.floor(pos / 7);
    const cx = left + col * cell.w;
    const cy = y + row * cell.h;
    doc.rect(cx + 1, cy + 1, cell.w - 2, cell.h - 2).fill(RATING_COLORS[d.rating]);
    doc.fillColor('#0f172a').font('LB').fontSize(10).text(String(Number(d.date.slice(8))), cx + 5, cy + 4, { lineBreak: false });
    doc.font('L').fontSize(8).text(d.score.toFixed(1), cx + 5, cy + 19, { lineBreak: false });
    if (d.chandrashtama) {
      doc.circle(cx + cell.w - 13, cy + 11, 6.5).fill('#1e293b');
      doc.fillColor('#ffffff').font('LB').fontSize(8).text('8', cx + cell.w - 16, cy + 7.5, { lineBreak: false });
    }
  });
  const rows = Math.ceil((first + forecast.days.length) / 7);
  doc.y = y + rows * cell.h + 6;
  doc.x = left;
}

/**
 * @returns {Promise<Buffer>}
 */
function renderReport({ lang = 'en', birth = {}, reading, remedies, forecast }) {
  const L = lang === 'ta' ? 'ta' : 'en';
  const labels = LABELS[L];
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margins: { top: 54, bottom: 54, left: 50, right: 50 }, bufferPages: true,
      info: { Title: `${labels.title}: ${labels.subtitle}`, Author: 'Velora Astrology', Creator: 'Velora Astrology' },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      const w = new Writer(doc);

      // ---------- title block
      w.write(labels.title, { size: 24, bold: true, color: COLORS.accent, gap: 1 });
      w.write(labels.subtitle, { size: 13, color: COLORS.muted, gap: 6 });
      w.rule();
      w.h2(labels.birth, COLORS.head);
      w.kv(labels.name, birth.name);
      w.kv(labels.born, [birth.dateLocal, birth.timeLocal].filter(Boolean).join('  '));
      w.kv(labels.place, birth.placeName);
      w.kv(labels.ascendant, reading.summary.lagna);
      w.kv(labels.moon, `${reading.summary.moonSign} / ${reading.summary.moonNakshatra}`);
      w.kv(labels.period, reading.summary.currentPeriod);
      doc.moveDown(0.8);

      // ---------- overall
      w.h1(labels.reading);
      w.write(reading.overall.headline, { size: 11.5, bold: true, color: COLORS.head, gap: 5 });
      reading.overall.paragraphs.forEach((t) => w.p(t, { gap: 6 }));
      [[labels.strengths, reading.overall.strengths], [labels.challenges, reading.overall.challenges], [labels.opportunities, reading.overall.opportunities]].forEach(([title, items]) => {
        if (!items?.length) return;
        w.h2(title);
        items.forEach((t) => w.bullet(t));
        doc.moveDown(0.3);
      });

      // ---------- life areas
      doc.addPage();
      w.h1(labels.areas);
      reading.areas.forEach((a) => {
        w.h2(`${a.title}  ·  ${a.labelText}`);
        w.p(a.narrative, { gap: 7 });
      });

      // ---------- houses
      doc.addPage();
      w.h1(labels.houses);
      reading.houses.forEach((h) => {
        w.h2(`${labels.house} ${h.house}: ${h.name} (${h.short})  ·  ${h.strengthText}`);
        w.write(h.significance, { size: 9, color: COLORS.muted, indent: 0, gap: 2 });
        w.p(h.reading, { gap: 6 });
      });

      // ---------- planets
      doc.addPage();
      w.h1(labels.planets);
      reading.planets.forEach((p) => {
        w.h2(`${p.planetLabel}: ${p.sign}, ${p.nakshatra.name} (${p.nakshatra.pada})  ·  ${p.strengthText}`);
        w.p(p.reading, { gap: 6 });
      });

      // ---------- interactions
      w.h1(labels.links);
      reading.interactions.forEach((i) => w.bullet(i.text));

      // ---------- remedies
      if (remedies) {
        doc.addPage();
        w.h1(labels.remedies);
        w.p(remedies.summary, { gap: 6 });
        remedies.items.forEach((it) => {
          w.h2(`${it.planetLabel}  ·  ${it.priorityText}`);
          w.kv(labels.why, it.reasons.join('; '));
          w.kv(labels.deity, it.deity);
          w.kv(labels.day, it.day);
          w.kv(labels.mantra, `${it.mantra}. ${it.japa}`);
          w.kv(labels.charity, it.charity);
          w.kv(labels.lifestyle, it.lifestyle);
          w.kv(labels.colour, it.colour);
          w.kv(labels.temple, it.temple);
          w.kv(labels.fasting, it.fasting);
          w.kv(labels.gem, it.gemstone);
          doc.moveDown(0.4);
        });
        w.h2(labels.note, COLORS.head);
        remedies.cautions.forEach((t) => w.bullet(t));
        remedies.general.forEach((t) => w.bullet(t));
      }

      // ---------- monthly forecast
      if (forecast) {
        w.ensure(420);
        w.h1(`${labels.forecast}: ${forecast.monthLabel}`);
        w.p(forecast.summary, { gap: 5 });
        w.p(forecast.advice, { gap: 5 });
        forecast.gochara.forEach((t) => w.bullet(t));
        if (forecast.dasha) w.bullet(forecast.dasha);
        doc.moveDown(0.5);
        w.write(labels.bestWorst, { size: 8.5, color: COLORS.muted, gap: 3 });
        drawCalendar(w, labels, forecast);
        w.write(forecast.disclaimer, { size: 8.5, color: COLORS.muted });
      }

      // ---------- disclaimer
      w.ensure(60);
      doc.moveDown(0.6);
      w.rule();
      w.write(reading.disclaimer, { size: 8.5, color: COLORS.muted });

      // ---------- footers
      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i += 1) {
        doc.switchToPage(range.start + i);
        const bottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        const text = `${labels.title}  ·  ${labels.page} ${i + 1} ${labels.of} ${range.count}`;
        doc.font(L === 'ta' ? 'T' : 'L').fontSize(8).fillColor(COLORS.muted);
        // draw Latin and Tamil runs separately on the footer line
        let fx = doc.page.margins.left;
        const fy = doc.page.height - 36;
        splitRuns(text).forEach((r) => {
          doc.font(r.f).fontSize(8);
          doc.text(r.t, fx, fy, { lineBreak: false });
          fx += doc.widthOfString(r.t);
        });
        doc.page.margins.bottom = bottom;
      }
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { renderReport };
