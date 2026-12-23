import { useState } from 'react';
import { Link } from 'react-router-dom';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="CodeLens, home">
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M0 0h32v32H0z" fill="var(--ink)" /><path d="M3 3h14v17H3zM20 3h9v9h-9zM3 23h14v6H3z" fill="var(--floor)" /><path d="M20 15h9v14h-9z" fill="var(--mark)" /></svg>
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
  return <button type="button" className="plain" onClick={flip}>{theme === 'dark' ? 'Light' : 'Dark'}</button>;
}
