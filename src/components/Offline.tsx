import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { config, mockupData } from '../config';
import { useMedia } from '../useMedia';
import { AppMockup } from './AppMockup';
import { Device } from './Device';
import { MockIcon } from './MockIcon';
import { Signal } from './Signal';
import './Offline.css';

const copy = config.offline;
const SETS = mockupData.workout.exercises.reduce((sum, { sets }) => sum + sets.length, 0);
const SET_MS = 1150;
/** Square to the viewer, because the waves around it are its own outline. */
const UPRIGHT = { rx: 0, ry: 0 };

export function Offline() {
  // On the server, and with reduced motion, the section simply shows how it ends.
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const [lost, setLost] = useState(false);
  /** The switch, or the visitor's own connection, overrules the scene. */
  const [switched, setSwitched] = useState<boolean | null>(null);
  const [count, setCount] = useState(0);
  /** Whether the visitor's own connection dropped while they were here. */
  const [cutOff, setCutOff] = useState(false);
  const section = useRef<HTMLElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const seen = useInView(phone, { once: true, amount: 0.5 });
  const inView = useInView(phone, { amount: 0.25 });
  const offline = switched ?? (lost || !plays);
  const logged = plays ? count : SETS;

  // It waits off screen with a full signal and an empty log. Shown for the
  // first time, the signal goes, and the workout doesn't.
  useEffect(() => {
    if (!seen) return;
    const cut = window.setTimeout(() => setLost(true), 1900);
    return () => window.clearTimeout(cut);
  }, [seen]);

  useEffect(() => {
    if (!inView || !seen || count >= SETS) return;
    const timer = window.setTimeout(() => setCount((sets) => sets + 1), SET_MS);
    return () => window.clearTimeout(timer);
  }, [inView, seen, count]);

  // The real thing counts too.
  useEffect(() => {
    const cut = () => {
      setSwitched(true);
      setCutOff(true);
    };
    const back = () => setSwitched(false);
    window.addEventListener('offline', cut);
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('offline', cut);
      window.removeEventListener('online', back);
    };
  }, []);

  const { signal } = copy;
  return (
    <section id="offline" ref={section} className="offline" data-ground="night" data-signal={offline ? 'off' : 'on'} aria-labelledby="offline-title">
      <Signal on={!offline} source={phone} />
      <div className="offline-layout wrap">
        <div className="offline-text">
          <h2 id="offline-title" className="title">
            <span className="sr-only">{signal.off} {signal.noun} {copy.promise}</span>
            <span className="offline-signal" aria-hidden="true">
              <span className="offline-swap"><b>{signal.off}</b><b>{signal.on}</b></span> {signal.noun}
            </span>
            <span className="offline-promise" aria-hidden="true">{copy.promise}</span>
          </h2>
          <p className="lede">{copy.description}</p>
          <p className="offline-account">{copy.accountNote}</p>
          <button
            type="button"
            className="offline-switch"
            role="switch"
            aria-checked={offline}
            onClick={() => setSwitched(!offline)}
          >
            <span className="offline-track"><i><MockIcon name={offline ? 'wifiOff' : 'wifi'} /></i></span>
            {copy.switchLabel}
          </button>
          <p className="offline-status">
            {offline ? copy.offlineStatus : copy.onlineStatus}{' '}
            <b>{logged} {logged === 1 ? 'set' : 'sets'}</b> {copy.savedLabel}
            {/* The scene plays by itself, so only a real disconnection is worth interrupting someone for. */}
            <span aria-live="polite">{cutOff && copy.visitorNote}</span>
          </p>
        </div>

        <div className="offline-stage" aria-hidden="true">
          <div className="offline-phone" ref={phone}>
            <Device pose={UPRIGHT}>
              <AppMockup screen="log" logged={logged} signal={!offline} />
            </Device>
          </div>
        </div>
      </div>

      <dl className="offline-details wrap">
        {copy.details.map((detail) => (
          <div key={detail.title}>
            <dt>{detail.title}</dt>
            <dd>{detail.description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
