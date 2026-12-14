// The service worker's entry (phase 20): Vite builds it to /sw.js (vite.config.ts),
// a plain script with no imports left, so the browser can run it as it is. All the
// behaviour is in worker.ts and rules.ts.
import { setUpWorker, type ScopeLike } from "./worker.ts";

// The worker's `self` has the worker's own types; the app's compiler only knows the
// page's, so the one cast is here.
setUpWorker(self as unknown as ScopeLike, __WEB_COMMIT__, (request) => fetch(request));
