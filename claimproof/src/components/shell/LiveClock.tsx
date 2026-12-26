/* Isolated ticking IST clock so parent TopBar does not re-render every second. */

import { memo, useEffect, useState } from 'react';
import { formatIST, formatISTTime } from '../../lib/dateUtils';

export const LiveClock = memo(function LiveClock() {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 1000);
    const onVisibility = () => {
      if (!document.hidden) setNowMs(Date.now());
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div
      className="hidden shrink-0 whitespace-nowrap font-mono text-xs text-slate-400 mono-tabular xl:block"
      aria-live="off"
    >
      <span className="min-[1440px]:hidden">{formatISTTime(nowMs)}</span>
      <span className="hidden min-[1440px]:inline">{formatIST(nowMs)}</span>
    </div>
  );
});
