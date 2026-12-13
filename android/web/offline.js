(() => {
  'use strict';
  const S = window.CookSync, M = window.CookModel;
  const dirty = item => Boolean(item?.draft || item?.flight || item?.conflict);
  const preference = data => data.offline ??= { all: false, ids: [], videos: false };
  const wanted = (data, id) => preference(data).all || data.offline.ids.includes(id);
  const locked = (data, id) => dirty(data.items['r:' + id]) || dirty(data.items['c:' + id]);
  const summary = value => {
    const { id, title, servings, prep, cook, total, updated, category, tags, ingredients } = M.recipe(value);
    return { id, title, servings, prep, cook, total, updated, category, tags,
      ingredients: ingredients.map(({ name, phrase }) => ({ name, phrase })) };
  };

  function merge(data, rows, only = '') {
    if (!Array.isArray(rows)) throw new Error('Z Googlu nepřišel seznam receptů.');
    const saved = new Set(preference(data).ids);
    for (const row of rows) {
      const key = row.key;
      if (!/^(book|[rc]:[a-zA-Z0-9_-]{1,100})$/.test(key) || !Number.isSafeInteger(row.rev)) continue;
      const id = key.slice(2);
      if (only && id !== only) continue;
      const full = key === 'book' || preference(data).all || saved.has(id) || locked(data, id);
      if (!full && key.startsWith('c:')) continue;
      // A late catalog reply may arrive after the user requested a download.
      if (full && row.summary) continue;
      const item = data.items[key] ??= { rev: 0, value: null };
      if (item.flight || row.rev < item.rev || (row.rev === item.rev && !(full && item.summary))) continue;
      if (item.draft) item.conflict = true;
      item.rev = row.rev;
      item.summary = Boolean(!full && row.value);
      item.value = item.summary ? summary(row.value) : row.value;
      delete item.writer;
      if (!row.value && key.startsWith('r:') && !locked(data, id)) saved.delete(id);
    }
    preference(data).ids = [...saved];
    if (!only) data.lastPull = Date.now();
  }

  function select(data, all, ids, videos) {
    const keep = new Set(ids);
    for (const [key, item] of Object.entries(data.items)) {
      if (!key.startsWith('r:')) continue;
      const id = key.slice(2);
      if (locked(data, id)) keep.add(id);
      if (all || keep.has(id)) continue;
      if (item.value && !item.summary) {
        item.value = summary(item.value);
        item.summary = true;
        delete item.writer;
      }
      delete data.items['c:' + id];
    }
    data.offline = { all, ids: all ? [] : [...keep], videos };
  }

  // Blobs are separate from recipe transactions. Reading one photo never
  // deserializes the rest of the media collection.
  let db;
  async function mediaIO(action) {
    db ??= new Promise((resolve, reject) => {
      const open = indexedDB.open('kucharka-media-v1', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('files');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const connection = await db;
    return new Promise((resolve, reject) => {
      const tx = connection.transaction('files', 'readwrite');
      const request = action(tx.objectStore('files'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error || new Error('Nedostatek místa pro přílohu.'));
    });
  }

  class OfflineStore extends S.Store {
    constructor(...args) {
      super(...args);
      this.fetching = new Map();
      this.mediaStatus = '';
      this.prefix = this.scope + '|';
    }

    get selection() { return preference(this.data); }
    isLocal(id) { return Boolean(this.get('r:' + id)) && !this.data.items['r:' + id].summary; }
    locked(id) { return locked(this.data, id); }

    update(change) {
      return super.update(data => {
        change(data);
        const prefs = preference(data);
        if (!prefs.all) {
          const ids = new Set(prefs.ids);
          for (const [key, item] of Object.entries(data.items)) {
            if (key !== 'book' && dirty(item)) ids.add(key.slice(2));
          }
          prefs.ids = [...ids];
        }
      });
    }

    // Never submit an index entry as a complete recipe, even in a bulk edit.
    async setMany(changes) {
      for (const [key] of changes) {
        if (key !== 'book' && this.data.items['r:' + key.slice(2)]?.summary)
          throw new Error('Nejdřív stáhni všechny recepty, kterých se tato změna týká.');
      }
      return super.setMany(changes);
    }

    async select(all, ids, videos = this.selection.videos) {
      await this.update(data => select(data, all, ids, videos));
      this.prepareMedia();
      this.schedule(0, true);
    }

    async download(id) {
      if (this.isLocal(id)) return;
      if (!navigator.onLine) throw new Error('Tento recept je zatím v cloudu. Ke stažení potřebuješ internet.');
      const rows = await this.api.request('load', { mobile: { only: id } });
      if (this.closed) return;
      await this.update(data => {
        if (!wanted(data, id)) preference(data).ids.push(id);
        merge(data, rows, id);
      });
      if (!this.isLocal(id)) throw new Error('Recept už není dostupný. Obnov seznam receptů.');
      this.prepareMedia();
    }

    async pull() {
      const { all, ids } = this.selection;
      const rows = await this.api.request('load', { mobile: { all, ids } });
      if (this.closed) return;
      await this.update(data => merge(data, rows));
      this.prepareMedia();
    }

    async flush() {
      await super.flush();
      if (!this.closed) this.prepareMedia();
    }

    files() {
      const files = new Map();
      for (const row of this.list('r:')) {
        if (!this.isLocal(row.id)) continue;
        for (const file of M.recipe(row).media) {
          if (file.size <= 12 * 1024 * 1024 && (file.kind === 'image' || this.selection.videos))
            files.set(file.id, file);
        }
      }
      return files;
    }

    async media(id) {
      if (this.fetching.has(id)) return this.fetching.get(id);
      const task = this.loadMedia(id).finally(() => this.fetching.delete(id));
      this.fetching.set(id, task);
      return task;
    }

    async loadMedia(id) {
      const key = this.prefix + id;
      const existing = await mediaIO(files => files.get(key));
      if (existing) return existing;
      if (this.closed || !navigator.onLine) throw new Error('Příloha zatím není v telefonu.');
      const value = await this.api.request('media-read', { id }, 90000);
      if (!M.mediaKind(value.mime)) throw new Error('Nepodporovaný typ přílohy.');
      const blob = S.blob(value);
      if (!this.closed && this.files().has(id)) await mediaIO(files => files.put(blob, key));
      return blob;
    }

    prepareMedia() {
      if (this.closed) return;
      if (this.mediaRunning) { this.mediaAgain = true; return; }
      this.mediaRunning = true;
      this.syncFiles().catch(() => this.report('Přílohy nelze uložit. Zkontroluj místo v telefonu.')).finally(() => {
        this.mediaRunning = false;
        if (this.mediaAgain) { this.mediaAgain = false; this.prepareMedia(); }
      });
    }

    report(text) {
      this.mediaStatus = text;
      this.dispatchEvent(new Event('media'));
    }

    async syncFiles() {
      const needed = this.files();
      const keys = await mediaIO(files => files.getAllKeys(IDBKeyRange.bound(this.prefix, this.prefix + '\uffff')));
      if (this.closed) return;
      const stored = new Set(keys.map(key => key.slice(this.prefix.length)));
      const stale = keys.filter(key => !needed.has(key.slice(this.prefix.length)));
      if (stale.length) await mediaIO(files => { for (const key of stale) files.delete(key); });
      let done = 0;
      for (const id of needed.keys()) {
        if (this.closed || this.mediaAgain) return;
        if (stored.has(id)) done++;
        else {
          this.report('Stahuji přílohy · ' + done + ' / ' + needed.size);
          try { await this.media(id); done++; }
          catch { /* Retry on the next sync, including after a network interruption. */ }
        }
      }
      this.report(needed.size ? 'Přílohy v telefonu · ' + done + ' / ' + needed.size +
        (done < needed.size ? ' · Další pokus při synchronizaci.' : '') : '');
    }

    async purgeMedia() {
      await mediaIO(files => files.delete(IDBKeyRange.bound(this.prefix, this.prefix + '\uffff')));
    }
  }

  window.CookOffline = { OfflineStore, merge, select };
})();
