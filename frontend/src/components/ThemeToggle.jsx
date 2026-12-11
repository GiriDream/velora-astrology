import React, { useState } from 'react';
import { Moon, Sun as SunIcon } from 'lucide-react';

function currentTheme() {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(currentTheme);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // storage can be blocked; theme still applies for this session
    }
    setTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/70 bg-cosmos-900/60 text-slate-300 backdrop-blur hover:text-amber-300 hover:border-amber-400/60 ${className}`}
    >
      {theme === 'dark' ? <SunIcon className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
