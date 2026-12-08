import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api';
import { TopBar } from '../components/Chrome';
import type { User } from '../types';
import { useSession } from '../useSession';

export function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const navigate = useNavigate();
  const user = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  useEffect(() => {
    document.title = signup ? 'Create a Captain · Locator' : 'Captain sign in · Locator';
  }, [signup]);

  useEffect(() => {
    if (user) navigate('/captain', { replace: true });
  }, [user, navigate]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (signup && password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api<{ user: User }>(signup ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      navigate('/captain', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach Locator.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <TopBar>
        <Link className="btn ghost" to="/">Find a code</Link>
      </TopBar>
      <main className="auth-wrap">
        <form className="card stack" onSubmit={onSubmit}>
          <div>
            <p className="eyebrow">{signup ? 'New Captain' : 'Welcome back'}</p>
            <h2>{signup ? 'Create your account' : 'Sign in'}</h2>
          </div>
          <label htmlFor="username">
            Captain name
            <input
              id="username"
              autoComplete="username"
              value={username}
              required
              minLength={3}
              maxLength={20}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label htmlFor="password">
            Password
            <input
              id="password"
              type="password"
              autoComplete={signup ? 'new-password' : 'current-password'}
              value={password}
              required
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {signup && (
            <label htmlFor="confirm">
              Confirm password
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                required
                minLength={8}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
          )}
          <p className="note">
            {signup
              ? '3–20 letters, numbers, or underscores. Password of at least 8 characters.'
              : 'This account is the one that shares a position.'}
          </p>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Working…' : signup ? 'Create account' : 'Sign in'}
          </button>
          <p className="note">
            {signup ? (
              <>Already a Captain? <Link to="/login">Sign in</Link></>
            ) : (
              <>New here? <Link to="/signup">Create a Captain account</Link></>
            )}
          </p>
        </form>
      </main>
    </div>
  );
}
