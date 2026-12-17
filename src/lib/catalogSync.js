// Visitors' catalog: served from localStorage, fetched only when it changes.
//
// 1. The saved copy (if any) is shown at once, with no request.
// 2. Firestore signals/catalog holds the current version. Its listener costs
//    one read per visit plus one per change. When the version differs from
//    the saved copy, the new one is fetched from /api/catalog?v=<version>,
//    which the CDN serves from cache after the first request.
// 3. First visit (nothing saved): /api/catalog is fetched straight away,
//    without waiting for Firestore; its body carries its version.
// 4. If the signal fails or stays silent for SIGNAL_TIMEOUT_MS (a network
//    that blocks Firestore), /api/catalog is fetched once without a version,
//    so a saved copy can't go stale forever.
import { app as firebaseApp } from "../firebase/config";

const KEY = "imt.catalog";
// Coalesces the bursts of versions a bulk edit produces.
const DEBOUNCE_MS = 1000;
const SIGNAL_TIMEOUT_MS = 10_000;

const readSaved = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.data && saved.version !== undefined ? saved : null;
  } catch {
    return null;
  }
};

const save = (version, data) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version, data }));
  } catch {
    // Storage full or blocked (private mode): keep working from memory.
  }
};

// onData(raw) gets { categories, vehicles, company } as api/catalog.js
// returns them. fetchCatalog(version | null) does the request. Returns an
// unsubscribe function.
export const watchCatalog = ({ fetchCatalog, onData, onError }) => {
  let current = readSaved();
  let latest = null; // newest version the signal has announced
  let loading = false;
  let stopped = false;
  let timer = null;
  let unsub = () => {};

  // One request at a time; when it ends, catch up if the signal moved on.
  const load = async (version) => {
    loading = true;
    let ok = false;
    try {
      const data = await fetchCatalog(version);
      if (stopped) return;
      const got = data.version ?? version ?? 0;
      // An unversioned CDN copy can be older than what we already have.
      if (current && got < current.version) return;
      current = { version: got, data };
      save(current.version, data);
      onData(data);
      ok = true;
    } catch (err) {
      if (!stopped && !current) onError?.(err);
    } finally {
      loading = false;
    }
    if (ok && latest > current.version) schedule();
  };

  const schedule = () => {
    if (loading || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => load(latest), DEBOUNCE_MS);
  };

  if (current) onData(current.data);
  else load(null);

  // No signal: check the CDN copy once instead of trusting the saved one.
  let heard = false;
  const noSignal = () => {
    if (heard || stopped) return;
    heard = true;
    if (current && !loading) load(null);
  };
  const silence = setTimeout(noSignal, SIGNAL_TIMEOUT_MS);

  import("firebase/firestore")
    .then(({ doc, getFirestore, onSnapshot }) => {
      if (stopped) return;
      unsub = onSnapshot(
        doc(getFirestore(firebaseApp), "signals", "catalog"),
        (snap) => {
          // A snapshot from the local cache doesn't prove the server is reachable.
          if (!snap.metadata.fromCache) heard = true;
          const version = snap.data()?.version;
          if (!version) return;
          latest = version;
          // Versions are timestamps; only a newer one means new data.
          if (!current || version > current.version) schedule();
        },
        (err) => {
          console.warn("Sinyal katalog tidak tersedia:", err.message);
          noSignal();
        }
      );
    })
    .catch((err) => {
      console.warn("Firestore gagal dimuat:", err.message);
      noSignal();
    });

  return () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(silence);
    unsub();
  };
};
