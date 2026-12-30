/* IndexedDB-tallennus. Kaikki tiedot pidetään lisäksi muistissa. */
(function () {
  'use strict';
  const STORES = ['workouts', 'sports', 'exercises', 'meta', 'places'];
  let db;
  const done = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error || new Error('Tallennus epäonnistui')); });
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('harjoituspaivakirja', 2);
    r.onupgradeneeded = () => STORES.filter((n) => !r.result.objectStoreNames.contains(n)).forEach((n) => r.result.createObjectStore(n, { keyPath: 'id' }));
    r.onsuccess = () => { db = r.result; db.onclose = () => { db = null; }; db.onversionchange = () => { db.close(); db = null; }; ok(); };
    r.onerror = () => no(r.error);
  });
  /* iOS voi katkaista yhteyden taustalla: avataan tarvittaessa uudelleen. */
  async function tx(stores, mode) {
    if (!db) await open();
    try { return db.transaction(stores, mode); } catch (_) { await open(); return db.transaction(stores, mode); }
  }
  const all = async (n) => { const t = await tx([n], 'readonly'); const r = t.objectStore(n).getAll(); await done(t); return r.result; };
  async function put(n, items) {
    const t = await tx([n], 'readwrite'); const st = t.objectStore(n);
    [].concat(items).forEach((i) => st.put(i)); await done(t);
  }
  /* Usean taulun kirjoitus yhtenä kokonaisuutena: joko kaikki tai ei mitään. */
  async function putMany(o) {
    const t = await tx(Object.keys(o), 'readwrite');
    for (const n in o) o[n].forEach((i) => t.objectStore(n).put(i));
    await done(t);
  }
  const del = async (n, id) => { const t = await tx([n], 'readwrite'); t.objectStore(n).delete(id); await done(t); };
  const clear = async () => { const t = await tx(STORES, 'readwrite'); STORES.forEach((n) => t.objectStore(n).clear()); await done(t); };
  window.DB = { all, put, putMany, del, clear };
})();
