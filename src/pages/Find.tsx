import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, normalizeCode } from '../api';
import { MapCanvas } from '../components/MapCanvas';
import { TopBar } from '../components/Chrome';
import { fetchRoute, formatAgo, formatCoord, formatDistance, formatDuration, prettyCode } from '../geo';
import type { FindResult, Point, RouteLine } from '../types';

export function Find() {
  const { code: raw = '' } = useParams();
  const code = normalizeCode(raw);
  const navigate = useNavigate();
  const [draft, setDraft] = useState(code);
  const [result, setResult] = useState<FindResult | null>(null);
  const [error, setError] = useState('');
  const [seeker, setSeeker] = useState<Point | null>(null);
  const [geoNote, setGeoNote] = useState('');
  const [placing, setPlacing] = useState(false);
  const [profile, setProfile] = useState<'foot' | 'driving'>('foot');
  const [route, setRoute] = useState<RouteLine | null>(null);
  const [manual, setManual] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const manualRef = useRef(false);
  const placingRef = useRef(false);
  placingRef.current = placing;

  useEffect(() => {
    document.title = 'Find a path · Locator';
  }, []);

  useEffect(() => {
    if (code.length !== 6) {
      setError('Enter the 6-character code from the Captain.');
      setResult(null);
      return;
    }
    let stop = false;
    let timer = 0;

    async function load() {
      try {
        const next = await api<FindResult>(`/api/find/${code}`);
        if (stop) return;
        setResult(next);
        setError('');
        document.title = `Path to ${next.captain} · Locator`;
      } catch (err) {
        if (stop) return;
        setResult(null);
        setError(err instanceof ApiError ? err.message : 'Could not look up that code.');
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return;
      }
      if (!stop) timer = window.setTimeout(load, 4000);
    }

    load();
    const clock = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.clearInterval(clock);
    };
  }, [code]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoNote('This browser has no location service. Place yourself on the map to start the path.');
      return;
    }
    if (!window.isSecureContext) {
      setGeoNote('This page cannot read device location. Place yourself on the map to start the path.');
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (manualRef.current || placingRef.current) return;
        setSeeker({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (window.isSecureContext) setGeoNote('');
      },
      () => setGeoNote('Location is unavailable. Place yourself on the map to start the path.'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const captain: Point | null = result?.lat != null && result.lng != null ? { lat: result.lat, lng: result.lng } : null;
  const bucket = (point: Point | null) => point ? `${Math.round(point.lat * 4000)}:${Math.round(point.lng * 4000)}` : '';

  useEffect(() => {
    if (!captain || !seeker) {
      setRoute(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      fetchRoute(seeker, captain, profile, ctrl.signal)
        .then(setRoute)
        .catch((error) => {
          if (!(error instanceof DOMException && error.name === 'AbortError')) setRoute(null);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
    // Bucketed coordinates avoid asking for a new route on every tiny GPS tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket(captain), bucket(seeker), profile]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (draft.length === 6) navigate(`/find/${draft}`);
  }

  const stale = Boolean(result?.updatedAt && now - new Date(result.updatedAt).getTime() > 120_000);
  const fitToken = `${captain ? 'c' : ''}${seeker ? 's' : ''}${route && !route.approximate ? 'r' : route ? 'd' : ''}${profile}`;

  return (
    <div className="stage">
      <TopBar>
        <Link className="btn ghost" to="/">Home</Link>
      </TopBar>
      <div className={`map-wrap ${placing ? 'placing' : ''}`}>
        <MapCanvas
          captain={captain}
          captainLabel={result?.captain ?? 'Captain'}
          seeker={seeker}
          route={route?.points ?? null}
          dashed={route?.approximate}
          placing={placing}
          fitToken={fitToken}
          onPlace={(lat, lng) => {
            manualRef.current = true;
            setManual(true);
            setSeeker({ lat, lng });
            setPlacing(false);
            setGeoNote('');
          }}
        />
      </div>
      <aside className="panel">
        <form className="code-row" onSubmit={onSubmit}>
          <label className="sr" htmlFor="lookup">Code</label>
          <input
            id="lookup"
            value={draft}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setDraft(normalizeCode(event.target.value))}
          />
          <button className="btn" type="submit">Go</button>
        </form>
        {error && !result && <p className="banner bad">{error}</p>}
        {result && (
          <>
            <p className="eyebrow">Path to</p>
            <h2>{result.captain}</h2>
            <p className="note">Code {prettyCode(result.code)}</p>
            {captain ? (
              <>
                <p className="coords">{formatCoord(captain.lat, captain.lng)}</p>
                <p className="note">Updated {result.updatedAt ? formatAgo(result.updatedAt) : 'just now'}</p>
                {stale && <p className="banner">The Captain’s pin has not moved for a while. The last point is still shown.</p>}
              </>
            ) : (
              <p className="banner">This code is valid. {result.captain} has not shared a position yet.</p>
            )}
          </>
        )}
        <div className="segment" role="group" aria-label="How you are traveling">
          <button type="button" aria-pressed={profile === 'foot'} onClick={() => setProfile('foot')}>Walk</button>
          <button type="button" aria-pressed={profile === 'driving'} onClick={() => setProfile('driving')}>Drive</button>
        </div>
        {route && (
          <p className="eta" aria-live="polite">
            {formatDistance(route.distance)}
            {route.duration != null ? ` · ${formatDuration(route.duration)}` : ''}
            {route.approximate ? ' · direct line' : ''}
          </p>
        )}
        {route?.approximate && <p className="note">Road routing is unavailable, so this is a straight line to the exact point.</p>}
        {route && route.steps.length > 0 && (
          <ol className="steps">
            {route.steps.map((step, index) => (
              <li key={`${step.text}-${index}`}>
                <span>{step.text}</span>
                <span className="dist">{step.distance ? formatDistance(step.distance) : ''}</span>
              </li>
            ))}
          </ol>
        )}
        {geoNote && <p className="banner">{geoNote}</p>}
        {placing && <p className="banner">Click the map where you are. The path will start there.</p>}
        <div className="row">
          <button className="btn ghost" type="button" onClick={() => setPlacing((value) => !value)}>
            {placing ? 'Cancel placing' : 'I am somewhere else on the map'}
          </button>
          {manual && (
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                manualRef.current = false;
                setManual(false);
                setPlacing(false);
                navigator.geolocation?.getCurrentPosition((pos) => {
                  if (manualRef.current) return;
                  setSeeker({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                  setGeoNote('');
                });
              }}
            >
              Use my location
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
