import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { normalizeCode } from '../api';
import { TopBar } from '../components/Chrome';
import { useSession } from '../useSession';

export function Home() {
  const navigate = useNavigate();
  const user = useSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Locator';
  }, []);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Enter the 6-character code from the Captain.');
      return;
    }
    navigate(`/find/${code}`);
  }

  return (
    <div className="page">
      <TopBar>
        {user ? (
          <Link className="btn" to="/captain">Your map</Link>
        ) : user === null ? (
          <Link className="btn ghost" to="/login">Captain sign in</Link>
        ) : null}
      </TopBar>
      <main className="hero">
        <div>
          <p className="eyebrow">A live point, and the way to it</p>
          <h1>Hold the point. Share the code.</h1>
          <p className="lede">
            Sign in as a Captain and Locator keeps your position on the map.
            Someone who loses the way enters your code and gets a path to that exact spot.
          </p>
          {user === null && (
            <p className="note">
              Are you the Captain? <Link to="/signup">Create an account</Link>
            </p>
          )}
        </div>
        <form className="find-card stack" onSubmit={onSubmit}>
          <label htmlFor="code">
            Find a Captain
            <input
              id="code"
              value={code}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="AB3 K7Q"
              onChange={(event) => {
                setCode(normalizeCode(event.target.value));
                setError('');
              }}
            />
          </label>
          <p className="note">Codes are six letters or numbers. They leave out O, 0, I, and 1 so they can be read aloud.</p>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary" type="submit">Find the path</button>
        </form>
      </main>
    </div>
  );
}
