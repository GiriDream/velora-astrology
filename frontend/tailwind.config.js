import colors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

/**
 * Theme tokens live in CSS variables so the same Tailwind classes
 * (text-slate-100, bg-cosmos-900, text-amber-300 ...) work in dark AND light mode.
 * Light mode mirrors each scale (shade 300 <-> 700, 100 <-> 900 ...), so contrast is kept automatically.
 */
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const FAMILIES = ['slate', 'amber', 'emerald', 'rose', 'indigo', 'orange', 'sky'];

const COSMOS = {
  dark: { 950: '#0a0920', 900: '#12102e', 800: '#1c1942', 700: '#2a2660' },
  light: { 950: '#f3f1ff', 900: '#ffffff', 800: '#ebe8fa', 700: '#d9d4f3' },
};

const rgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const themeColors = {};
const darkVars = {};
const lightVars = {};

FAMILIES.forEach((fam) => {
  themeColors[fam] = {};
  SHADES.forEach((s) => {
    themeColors[fam][s] = `rgb(var(--${fam}-${s}) / <alpha-value>)`;
    darkVars[`--${fam}-${s}`] = rgb(colors[fam][s]);
    lightVars[`--${fam}-${s}`] = rgb(colors[fam][1000 - s]);
  });
});

themeColors.cosmos = {};
Object.keys(COSMOS.dark).forEach((s) => {
  themeColors.cosmos[s] = `rgb(var(--cosmos-${s}) / <alpha-value>)`;
  darkVars[`--cosmos-${s}`] = rgb(COSMOS.dark[s]);
  lightVars[`--cosmos-${s}`] = rgb(COSMOS.light[s]);
});

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ...themeColors,
        saffron: { 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['Fraunces', 'Georgia', 'Cambria', 'serif'],
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-9px)' },
        },
        spinSlow: { to: { transform: 'rotate(360deg)' } },
        spinRev: { to: { transform: 'rotate(-360deg)' } },
        twinkle: {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        rise: 'rise .6s cubic-bezier(.2,.7,.2,1) both',
        float: 'float 7s ease-in-out infinite',
        'spin-slow': 'spinSlow 140s linear infinite',
        'spin-rev': 'spinRev 200s linear infinite',
        twinkle: 'twinkle 3.5s ease-in-out infinite',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ':root': {
          ...darkVars,
          '--card': '18 16 46',
          '--line': '112 104 200',
          '--shadow-card': '0 14px 44px -14px rgb(0 0 0 / .6), inset 0 1px 0 rgb(255 255 255 / .06)',
        },
        ':root.light': {
          ...lightVars,
          '--card': '255 255 255',
          '--line': '190 182 232',
          '--shadow-card': '0 14px 44px -18px rgb(70 50 170 / .28), inset 0 1px 0 rgb(255 255 255 / .9)',
        },
      });
    }),
  ],
};
