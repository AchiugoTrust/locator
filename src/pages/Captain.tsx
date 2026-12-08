import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api';
import { MapCanvas } from '../components/MapCanvas';
import { TopBar } from '../components/Chrome';
import { distanceMeters, formatAgo, formatCoord, prettyCode } from '../geo';
import type { CaptainStatus, Point } from '../types';

export function Captain() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<CaptainStatus | null>(null);
  const [geoNote, setGeoNote] = useState('');
  const [sendError, setSendError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [manual, setManual] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [copied, setCopied] = useState('');
  const [confirmCode, setConfirmCode] = useState(false);
  const [rotating, setRotating] = useState(false);
  const manualRef = useRef(false);
  const sentRef = useRef<Point & { t: number } | null>(null);
  const inflight = useRef(false);
  const pending = useRef<Point | null>(null);

  useEffect(() => {
    document.title = 'Your position · Locator';
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<CaptainStatus>('/api/captain')
      .then((next) => {
        if (!cancelled) setStatus(next);
      })
      .catch((error) => {
        if (!cancelled && error instanceof ApiError && error.status === 401) navigate('/login', { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const publish = useCallback((lat: number, lng: number, force = false) => {
    const now = Date.now();
    const prev = sentRef.current;
    if (!force && prev) {
      const moved = distanceMeters(prev, { lat, lng });
      const elapsed = now - prev.t;
      if (!(elapsed > 15000 || (moved > 12 && elapsed > 3000))) return;
    }
    if (inflight.current) {
      if (force) pending.current = { lat, lng };
      return;
    }
    inflight.current = true;
    setStatus((current) => current ? { ...current, lat, lng, updatedAt: new Date().toISOString() } : current);
    api<CaptainStatus>('/api/captain/location', {
      method: 'POST',
      body: JSON.stringify({ lat, lng }),
    })
      .then((next) => {
        sentRef.current = { lat, lng, t: Date.now() };
        setStatus(next);
        setSendError('');
      })
      .catch(() => setSendError('Could not update your position. Locator will keep trying.'))
      .finally(() => {
        inflight.current = false;
        const next = pending.current;
        pending.current = null;
        if (next) publish(next.lat, next.lng, true);
      });
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoNote('This browser has no location service. Place yourself on the map.');
      return;
    }
    if (!window.isSecureContext) {
      setGeoNote('This page is not a secure context, so the browser will not share device location. Place yourself on the map.');
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (manualRef.current) return;
        setAccuracy(pos.coords.accuracy);
        if (window.isSecureContext) setGeoNote('');
        publish(pos.coords.latitude, pos.coords.longitude);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGeoNote('Location is blocked. Allow it in the browser, or place yourself on the map.');
        } else if (!manualRef.current) {
          setGeoNote('No device location yet. Place yourself on the map, or try again.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [publish]);

  async function copy(value: string, which: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      setCopied('fail');
    }
  }

  async function rotateCode() {
    setRotating(true);
    try {
      const next = await api<CaptainStatus>('/api/captain/code', { method: 'POST' });
      setStatus(next);
      setConfirmCode(false);
    } catch (error) {
      setSendError(error instanceof ApiError ? error.message : 'Could not replace the code.');
    } finally {
      setRotating(false);
    }
  }

  function followDevice() {
    manualRef.current = false;
    setManual(false);
    setPlacing(false);
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setAccuracy(pos.coords.accuracy);
        setGeoNote('');
        publish(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => setGeoNote('Still no device location. Place yourself on the map.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }

  async function signOut() {
    await api('/api/auth/logout', { method: 'POST' });
    navigate('/');
  }

  if (!status) {
    return (
      <div className="page">
        <TopBar />
        <main className="auth-wrap"><p className="note">Opening your map…</p></main>
      </div>
    );
  }

  const pin: Point | null = status.lat != null && status.lng != null ? { lat: status.lat, lng: status.lng } : null;
  const shareLink = `${window.location.origin}/find/${status.code}`;

  return (
    <div className="stage">
      <TopBar>
        <span className="who">{status.username}</span>
        <button className="btn ghost" type="button" onClick={signOut}>Sign out</button>
      </TopBar>
      <div className={`map-wrap ${placing ? 'placing' : ''}`}>
        <MapCanvas
          captain={pin}
          captainLabel="You"
          captainAccuracy={manual ? null : accuracy}
          seeker={null}
          route={null}
          placing={placing}
          fitToken={pin ? 'c' : 'none'}
          onPlace={(lat, lng) => {
            manualRef.current = true;
            setManual(true);
            setPlacing(false);
            setAccuracy(null);
            setGeoNote('');
            publish(lat, lng, true);
          }}
        />
      </div>
      <aside className="panel">
        <p className="eyebrow">Captain</p>
        <h2>Your code</h2>
        <p className="code" aria-label={`Share code ${status.code}`}>{prettyCode(status.code)}</p>
        <div className="row">
          <button className="btn" type="button" onClick={() => copy(status.code, 'code')}>
            {copied === 'code' ? 'Copied' : 'Copy code'}
          </button>
          <button className="btn ghost" type="button" onClick={() => copy(shareLink, 'link')}>
            {copied === 'link' ? 'Copied' : 'Copy link'}
          </button>
        </div>
        {copied === 'fail' && <p className="form-error">Copy was blocked. Select the code and copy it yourself.</p>}
        <p className="note">Anyone with this code can see a path to you. Share it only with people you want to find you.</p>
        {pin ? (
          <p className="live"><i />{manual ? 'Sharing a pin you placed' : 'Sharing this device'} · {status.updatedAt ? formatAgo(status.updatedAt) : 'now'}</p>
        ) : (
          <p className="note">Waiting for a position. Your code already works; the path appears once a point is set.</p>
        )}
        {pin && <p className="coords">{formatCoord(pin.lat, pin.lng)}</p>}
        {geoNote && <p className="banner">{geoNote}</p>}
        {placing && <p className="banner">Click the map to set your exact position.</p>}
        {sendError && <p className="banner bad">{sendError}</p>}
        <div className="row">
          <button
            className="btn ghost"
            type="button"
            onClick={() => setPlacing((value) => !value)}
          >
            {placing ? 'Cancel placing' : 'Place me on the map'}
          </button>
          {manual && (
            <button className="btn ghost" type="button" onClick={followDevice}>Follow this device</button>
          )}
        </div>
        <div className="split">
          {confirmCode ? (
            <>
              <p className="note">The current code will stop working.</p>
              <div className="row">
                <button className="btn primary" type="button" disabled={rotating} onClick={rotateCode}>
                  {rotating ? 'Replacing…' : 'Replace code'}
                </button>
                <button className="btn ghost" type="button" onClick={() => setConfirmCode(false)}>Keep it</button>
              </div>
            </>
          ) : (
            <button className="btn ghost" type="button" onClick={() => setConfirmCode(true)}>New code</button>
          )}
        </div>
      </aside>
    </div>
  );
}
