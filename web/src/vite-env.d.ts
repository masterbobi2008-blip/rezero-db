/// <reference types="vite/client" />

/** The commit the web app was built from (7 hex characters), or "local" (vite.config.ts). */
declare const __WEB_COMMIT__: string;

/** The built files in /assets/ the service worker keeps at install (vite.config.ts writes them into /sw.js; empty in tests and on the laptop's dev server). */
declare const __PRECACHE__: readonly string[];
