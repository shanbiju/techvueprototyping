import { useState } from 'react';

const LOGO = '/branding/techvue-logo-192.png';
const CYCLE_MS = 2600;

/**
 * The TechVue logo "printed" layer by layer. Its styles live in index.html, because the same
 * animation is shown there before any JavaScript has loaded.
 */
export function LogoLoader({ label = 'Loading', fullScreen = false }: { label?: string; fullScreen?: boolean }) {
  // Picks up the animation where the index.html copy left off, so it doesn't restart
  const [delay] = useState(() => `-${Math.round(performance.now() % CYCLE_MS)}ms`);
  return (
    <div role="status" className={`tv-loader ${fullScreen ? 'tv-loader-screen' : 'tv-loader-inline'}`} style={{ '--tv-delay': delay } as React.CSSProperties}>
      <div className="tv-loader-stage" aria-hidden="true">
        <img className="tv-loader-ghost" src={LOGO} alt="" />
        <img className="tv-loader-print" src={LOGO} alt="" />
        <div className="tv-loader-head"><i /></div>
      </div>
      <div className="tv-loader-label">{label}</div>
    </div>
  );
}
