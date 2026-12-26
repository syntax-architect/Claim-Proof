/* Isolated ticking IST clock so parent TopBar does not re-render every second. */

import { memo, useEffect, useState } from 'react';
import { formatIST } from '../../lib/dateUtils';

export const LiveClock = memo(function LiveClock() {
  const [clock, setClock] = useState(() => formatIST(Date.now()));

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setClock(formatIST(Date.now()));
    }, 1000);
    const onVisibility = () => {
      if (!document.hidden) setClock(formatIST(Date.now()));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div className="hidden font-mono text-xs text-slate-400 mono-tabular xl:block" aria-live="off">
      {clock}
    </div>
  );
});
