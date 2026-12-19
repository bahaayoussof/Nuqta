import { type ReactNode, useEffect, useState } from 'react';

import { needsStartupUpdate, runStartupUpdate } from './appUpdate';

/**
 * Keeps the native splash up (by rendering nothing) while an embedded launch fetches the newest
 * update: after a fresh install or "Clear data" the app opens on the newest version, not on the
 * older one inside the APK. Any other launch renders at once. See appUpdate.ts.
 */
export function StartupUpdateGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => !needsStartupUpdate());

  useEffect(() => {
    if (open) return;
    let alive = true;
    void runStartupUpdate().finally(() => {
      if (alive) setOpen(true);
    });
    return () => {
      alive = false;
    };
    // Runs once per launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return open ? <>{children}</> : null;
}
