# SmartStock EPOS coding guide

- Preserve existing retail workflows, UI branding and demo labels unless a change is requested.
- The app is a static single-file HTML/CSS/JavaScript prototype. No build or server is required. Keep offline-critical assets same-origin or embedded.
- `sw.js` caches the application HTML for offline navigation. Keep cache updates safe and avoid deleting business data during service worker upgrades.
- Completed sales live in IndexedDB and are replayed against generated demo stock on reload. Avoid double-applying transactions or silently resetting receipts. Do not describe other state as durable until persistence is implemented and tested.
- Test billing, refunds, stock updates, forecasts, replenishment and offline reloads after changes. Use an isolated browser profile for test data.
- Never add credentials or private customer records to this public repository. Client-side demo login is not production authentication.
- Prefer feature branches and preview deployments for significant changes; review before merging to main.
