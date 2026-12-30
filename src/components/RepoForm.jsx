import Icon from './Icon';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseRepoInput } from '../lib/github';
import Btn from './Btn';

export function repoPath({ owner, repo, ref, file }) {
  const query = new URLSearchParams({ ...(ref && { ref }), ...(file && { file, view: 'code' }) }).toString();
  return `/${owner}/${repo}${query ? `?${query}` : ''}`;
}

export default function RepoForm({ autoFocus = false, label = 'GitHub repository' }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const id = useId();
  const submit = (event) => {
    event.preventDefault();
    const target = parseRepoInput(value);
    if (!target) return setError(value.trim() ? 'Use a GitHub address, or owner/repo.' : 'Enter a repository first.');
    return navigate(repoPath(target));
  };
  return (
    <form className="repo-form" onSubmit={submit} noValidate>
      <label htmlFor={id}>{label}</label>
      <div>
        <Icon name="github" size={22} />
        <input id={id} value={value} onChange={(e) => { setValue(e.target.value); setError(''); }} placeholder="GitHub URL or owner/repo" autoFocus={autoFocus} autoComplete="off" autoCapitalize="off" spellCheck="false" aria-invalid={Boolean(error)} aria-describedby={`${id}-error`} />
        <Btn type="submit">Explore <Icon name="arrow" /></Btn>
      </div>
      <p id={`${id}-error`} role="alert">{error}</p>
    </form>
  );
}
