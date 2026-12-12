// Two stores behind the same functions:
//  - remote store: the real Express + SQLite API (when the server is running)
//  - local store:  everything in the browser (the static portfolio demo, where there is no server)
// connect() asks the API for a health check and picks one. The rest of the app never needs to know which.
import { createRemoteStore } from './remoteStore.js';

export { ApiError, fieldErrors } from './errors.js';

export async function connect() {
  try {
    // The static build ships a stub api/health ({ ok: false, service: 'static-demo' }, status 200), so demo mode is
    // detected without a failing request (no red 404 in the console); the Express server answers it for real.
    const res = await fetch('api/health', { signal: AbortSignal.timeout(2000), headers: { Accept: 'application/json' } });
    const data = res.ok ? await res.json() : null;
    if (data?.ok && data.service === 'auto-showroom') return createRemoteStore();
  } catch {
    // No API answering (static hosting): fall through to browser storage.
  }
  // Loaded on demand: the remote build does not need the demo seed and hashing code up front.
  const { createLocalStore } = await import('./localStore.js');
  return createLocalStore({ storage: window.localStorage });
}
