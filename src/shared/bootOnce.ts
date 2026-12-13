/// <reference types="vite/client" />

/*
 * The boot screen runs once per page load: on every visit and every refresh, but not again
 * when the app swaps between its desktop and phone layouts, and (in development) not on a
 * hot reload. Vite's hot updates keep the flag in the module's hot data; when an update
 * needs a full page reload instead, a note in sessionStorage carries it over that reload.
 */
const NOTE = 'ta_hot_reload';
let seen = !!import.meta.hot?.data?.bootSeen;
if (import.meta.hot) {
  try {
    if (sessionStorage.getItem(NOTE) === '1') { seen = true; sessionStorage.removeItem(NOTE); }
  } catch { /* storage blocked */ }
  import.meta.hot.on('vite:beforeFullReload', () => {
    if (!seen) return;
    try { sessionStorage.setItem(NOTE, '1'); } catch { /* storage blocked */ }
  });
  import.meta.hot.dispose((data) => { data.bootSeen = seen; });
}

/** Whether the boot screen has already run in this page load. */
export const bootSeen = () => seen;
/** The boot screen has run (however it ended). */
export const markBootSeen = () => { seen = true; };
