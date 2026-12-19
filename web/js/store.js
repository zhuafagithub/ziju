/* 字句 · 本机存储（IndexedDB 优先，localStorage 兜底） */
(function (global) {
  'use strict';

  const DB_NAME = 'ziju-db';
  const DB_VERSION = 1;
  const STORE = 'pieces';
  const FALLBACK_KEY = 'ziju:pieces:fallback';

  let dbPromise = null;
  let fallbackPieces = [];

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) { reject(new Error('indexedDB unavailable')); return; }
      let req;
      try {
        req = global.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
      req.onblocked = () => reject(new Error('indexedDB blocked'));
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
    return dbPromise;
  }

  function idbRequest(mode, makeRequest) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(STORE, mode);
      } catch (err) {
        reject(err);
        return;
      }
      const req = makeRequest(tx.objectStore(STORE));
      let result;
      if (req) req.onsuccess = () => { result = req.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('indexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('indexedDB transaction aborted'));
    }));
  }

  function loadFallback() {
    try {
      const raw = global.localStorage.getItem(FALLBACK_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      fallbackPieces = Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      fallbackPieces = [];
    }
  }

  function saveFallback() {
    try {
      global.localStorage.setItem(FALLBACK_KEY, JSON.stringify(fallbackPieces));
      return true;
    } catch (err) {
      return false;
    }
  }

  function probeLocalStorage() {
    try {
      const key = 'ziju:probe';
      global.localStorage.setItem(key, '1');
      global.localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  const Store = {
    mode: 'idb',

    async init() {
      this.mode = 'idb';
      try {
        await this.getAll();
        return this.mode;
      } catch (err) {
        dbPromise = null;
        if (probeLocalStorage()) {
          loadFallback();
          this.mode = 'local';
        } else {
          fallbackPieces = [];
          this.mode = 'memory';
        }
        return this.mode;
      }
    },

    async getAll() {
      if (this.mode === 'idb') {
        const rows = await idbRequest('readonly', (store) => store.getAll());
        return Array.isArray(rows) ? rows : [];
      }
      return fallbackPieces.map((piece) => ({ ...piece }));
    },

    async put(piece) {
      if (this.mode === 'idb') {
        await idbRequest('readwrite', (store) => store.put(piece));
        return;
      }
      const copy = { ...piece };
      const index = fallbackPieces.findIndex((item) => item.id === copy.id);
      if (index >= 0) fallbackPieces[index] = copy;
      else fallbackPieces.push(copy);
      if (this.mode === 'local' && !saveFallback()) {
        throw new Error('localStorage write failed');
      }
    },

    async remove(id) {
      if (this.mode === 'idb') {
        await idbRequest('readwrite', (store) => store.delete(id));
        return;
      }
      const before = fallbackPieces.length;
      fallbackPieces = fallbackPieces.filter((piece) => piece.id !== id);
      if (this.mode === 'local' && before !== fallbackPieces.length && !saveFallback()) {
        throw new Error('localStorage write failed');
      }
    },

    async clear() {
      if (this.mode === 'idb') {
        await idbRequest('readwrite', (store) => store.clear());
        return;
      }
      fallbackPieces = [];
      if (this.mode === 'local' && !saveFallback()) {
        throw new Error('localStorage write failed');
      }
    }
  };

  global.ZijuStore = Store;
})(window);
