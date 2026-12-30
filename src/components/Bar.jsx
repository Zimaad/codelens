import Icon from './Icon';
import { useState } from 'react';
import { Link } from 'react-router-dom';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="CodeLens, home">
      <svg viewBox="0 0 32 34" fill="currentColor" aria-hidden="true">
        <path d="m16 0 15 8.5L16 17 1 8.5Z" fill="var(--mark)" />
        <path d="m1 12 13.5 7.7V34L1 26.3zm30 0-13.5 7.7V34L31 26.3z" />
      </svg>
      CodeLens
    </Link>
  );
}

export function ThemeButton() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('codelens:theme', next);
    } catch { /* The choice just will not be remembered. */ }
    setTheme(next);
  };
  const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`;
  return <button type="button" className="theme-button" onClick={flip} aria-label={label} title={label}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} /></button>;
}
