(() => {
  'use strict';

  const { id, clone } = window.CookModel;
  const empty = () => ({ initialized: false, items: {} });
  const latency = 420;
  const signal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('moje-kucharka-v1') : null;
  let database;

  function openDatabase() {
    database ??= new Promise(resolve => {
      if (!window.indexedDB) { resolve(null); return; }
      const request = indexedDB.open('moje-kucharka-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('books');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
    return database;
  }

  async function ledger(scope, update) {
    const db = await openDatabase();
    if (!db) {
      const storageKey = `moje-kucharka.v1.ledger.${scope}`;
      const data = JSON.parse(localStorage.getItem(storageKey) || 'null') || empty();
      if (update) {
        update(data);
        localStorage.setItem(storageKey, JSON.stringify(data));
      }
      return data;
    }
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('books', update ? 'readwrite' : 'readonly');
      const books = transaction.objectStore('books');
      const request = books.get(scope);
      let data;
      let error;
      request.onsuccess = () => {
        try {
          data = request.result || empty();
          if (update) {
            update(data);
            books.put(data, scope);
          }
        } catch (reason) {
          error = reason;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(data);
      transaction.onabort = () => reject(error || transaction.error || new Error('Změnu se nepodařilo zapsat v tomto prohlížeči.'));
    });
  }

  class ApiError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  function endpoint(value) {
    let url;
    try { url = new URL(value.trim()); } catch { return ''; }
    if (url.origin !== 'https://script.google.com' || url.username || url.password || !/^\/macros\/s\/[a-zA-Z0-9_-]+\/exec\/?$/.test(url.pathname)) return '';
    return url.origin + url.pathname.replace(/\/$/, '');
  }

  function checked(response) {
    if (response?.ok === true) return response.data;
    if (response?.ok === false) throw new ApiError(response.code || 'SERVER', response.message || 'Google Apps Script požadavek odmítl.');
    throw new ApiError('TRANSPORT', 'Odkaz nevrátil odpověď kuchařky. Zkontroluj nasazení a přístup pro kohokoli.');
  }

  class Connection {
    constructor(url) {
      this.url = url;
      this.token = '';
      this.calls = new Map();
      this.onMessage = this.onMessage.bind(this);
    }

    async direct(request, timeout) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const response = await fetch(this.url, {
          method: 'POST',
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          redirect: 'follow',
          body: JSON.stringify(request),
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Google vrátil HTTP ' + response.status + '.');
        return await response.json();
      } finally {
        clearTimeout(timer);
      }
    }

    openRelay() {
      if (location.protocol === 'file:') return Promise.reject(new Error('Pro přihlášení otevři kuchařku na její nastavené webové adrese.'));
      if (this.frameReady) return this.frameReady;
      this.nonce = id() + id();
      this.frame = document.createElement('iframe');
      this.frame.title = 'Připojení ke Google Apps Scriptu';
      this.frame.hidden = true;
      this.frame.referrerPolicy = 'no-referrer';
      this.frame.src = `${this.url}?view=relay&nonce=${this.nonce}`;
      window.addEventListener('message', this.onMessage);
      this.frameReady = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('Google spojení se nepodařilo navázat. Vlastník kuchařky může ověřit autorizaci Apps Scriptu.'));
          this.closeRelay();
        }, 12000);
        this.ready = () => { clearTimeout(timer); resolve(); };
        this.abortRelay = () => { clearTimeout(timer); reject(new Error('Připojení bylo ukončeno.')); };
      });
      document.body.append(this.frame);
      return this.frameReady;
    }

    onMessage(event) {
      const message = event.data;
      if (!message || message.app !== 'moje-kucharka-v1' || message.nonce !== this.nonce) return;
      if (!/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+\.)+googleusercontent\.com)$/.test(event.origin)) return;
      if (message.type === 'ready' && !this.relayWindow) {
        this.relayWindow = event.source;
        this.relayOrigin = event.origin;
        this.ready();
        return;
      }
      if (event.source !== this.relayWindow || event.origin !== this.relayOrigin || message.type !== 'result') return;
      const call = this.calls.get(message.id);
      if (!call) return;
      clearTimeout(call.timer);
      this.calls.delete(message.id);
      call.resolve(message.response);
    }

    async relay(request, timeout) {
      await this.openRelay();
      const requestId = id();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.calls.delete(requestId);
          reject(new Error('Google Apps Script neodpověděl včas.'));
        }, timeout);
        this.calls.set(requestId, { resolve, reject, timer });
        this.relayWindow.postMessage({ app: 'moje-kucharka-v1', nonce: this.nonce, type: 'call', id: requestId, request }, this.relayOrigin);
      });
    }

    async open() {
      if (this.transport) return this.info;
      const request = { action: 'ping' };
      let data;
      try {
        data = checked(await this.direct(request, 9000));
        this.transport = this.direct;
      } catch (error) {
        if (error instanceof ApiError && error.code !== 'TRANSPORT') throw error;
        data = checked(await this.relay(request, 15000));
        this.transport = this.relay;
      }
      if (data?.service !== 'moje-kucharka-v1') {
        this.transport = null;
        throw new Error('Na této adrese neběží kompatibilní Google Apps Script kuchařky.');
      }
      this.info = data;
      return data;
    }

    async request(action, payload = {}, timeout = 45000) {
      this.connecting ??= this.open().catch(error => { this.connecting = null; throw error; });
      await this.connecting;
      return checked(await this.transport({ action, token: this.token, ...payload }, timeout));
    }

    closeRelay() {
      window.removeEventListener('message', this.onMessage);
      this.abortRelay?.();
      this.frame?.remove();
      this.frameReady = null;
      this.relayWindow = null;
      for (const call of this.calls.values()) {
        clearTimeout(call.timer);
        call.reject(new Error('Připojení bylo ukončeno.'));
      }
      this.calls.clear();
    }
  }

  class Store extends EventTarget {
    constructor(scope, api = null, read = ledger) {
      super();
      this.scope = scope;
      this.api = api;
      this.ledger = read;
      this.writes = Promise.resolve();
      this.writer = id();
      this.data = empty();
      this.status = api ? 'idle' : 'local';
      this.backoff = 1000;
      this.receive = event => {
        if (event.data === this.scope && !this.closed) {
          this.reload().then(() => { if (this.pending) this.schedule(); }).catch(error => this.storageError(error));
        }
      };
      signal?.addEventListener('message', this.receive);
      this.wake = () => { if (!document.hidden) this.schedule(0, true); };
      window.addEventListener('online', this.wake);
      document.addEventListener('visibilitychange', this.wake);
    }

    get pending() {
      return Object.values(this.data.items).filter(item => item.draft || item.flight).length;
    }

    get conflicts() {
      return Object.entries(this.data.items).filter(([, item]) => item.conflict);
    }

    get(key) {
      const item = this.data.items[key];
      return item?.draft ? item.draft.value : item?.value ?? null;
    }

    list(prefix) {
      return Object.keys(this.data.items).filter(key => key.startsWith(prefix)).map(key => this.get(key)).filter(Boolean);
    }

    changed() {
      this.dispatchEvent(new Event('change'));
    }

    setStatus(status, detail = '') {
      this.status = status;
      this.detail = detail;
      this.dispatchEvent(new Event('status'));
    }

    storageError(error) {
      this.setStatus('storage-error', error.message || 'V prohlížeči se nepodařilo uložit změnu.');
    }

    async reload() {
      this.data = await this.ledger(this.scope);
      this.changed();
    }

    update(action) {
      const job = this.writes.then(async () => {
        try {
          this.data = await this.ledger(this.scope, action);
          signal?.postMessage(this.scope);
          this.changed();
        } catch (error) {
          this.storageError(error);
          throw error;
        }
      });
      this.writes = job.catch(() => {});
      return job;
    }

    async init(seed) {
      await this.update(data => {
        if (data.initialized) return;
        data.initialized = true;
        if (seed?.items) {
          data.items = clone(seed.items);
        } else if (seed) {
          data.items.book = { rev: 0, value: seed.book };
          for (const recipe of seed.recipes) data.items['r:' + recipe.id] = { rev: 0, value: recipe };
        }
      });
      if (this.api) {
        this.schedule(0, true);
        this.periodic = setInterval(this.wake, 70000);
      }
    }

    async set(key, next, expected) {
      return this.setMany([[key, next, expected]]);
    }

    async setMany(changes) {
      for (const [, next] of changes) {
        if (next != null && JSON.stringify(next).length > 45000) throw new Error('Tento záznam je příliš dlouhý. Zkrať poznámky nebo rozděl recept.');
      }
      await this.update(data => {
        for (const [key, next, expected] of changes) {
          const item = data.items[key] ??= { rev: 0, value: null };
          const current = item.draft ? item.draft.value : item.value;
          if (JSON.stringify(current) === JSON.stringify(next)) continue;
          if (this.api) {
            const previousWriter = item.draft?.writer || item.writer;
            if (expected !== undefined && expected !== JSON.stringify(current) && previousWriter !== this.writer) item.conflict = true;
            item.draft = { op: id(), writer: this.writer, value: clone(next) };
          } else item.value = clone(next);
        }
      });
      if (this.api && this.pending) {
        this.setStatus('pending');
        this.schedule();
      }
    }

    schedule(delay = latency, pull = false) {
      if (!this.api || this.closed || this.authExpired) return;
      this.needsPull ||= pull;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.sync(), delay);
    }

    async stage() {
      const batch = [];
      await this.update(data => {
        for (const [key, item] of Object.entries(data.items)) {
          if (item.conflict || (!item.flight && !item.draft)) continue;
          if (!item.flight) item.flight = { ...item.draft, base: item.rev };
          batch.push({ key, op: item.flight.op, base: item.flight.base, value: item.flight.value });
          if (batch.length >= 15) break;
        }
      });
      return batch;
    }

    async flush() {
      const batch = await this.stage();
      if (!batch.length || this.closed) return;
      this.setStatus('saving');
      const reply = await this.api.request('save', { entries: batch });
      if (this.closed) return;
      if (!Array.isArray(reply) || reply.length !== batch.length) throw new Error('Chybí potvrzení zápisu z Google tabulky.');
      await this.update(data => {
        for (const result of reply) {
          const item = data.items[result.key];
          const sent = item?.flight;
          if (!sent || sent.op !== result.op) continue;
          item.value = result.conflict ? result.value : sent.value;
          item.rev = result.rev;
          if (result.conflict) {
            item.conflict = true;
            delete item.writer;
          } else {
            item.writer = sent.writer;
            if (item.draft?.op === sent.op) delete item.draft;
          }
          delete item.flight;
        }
      });
    }

    async pull() {
      const rows = await this.api.request('load');
      if (!Array.isArray(rows)) throw new Error('Data z Google tabulky mají neplatný formát.');
      await this.update(data => {
        for (const row of rows) {
          const item = data.items[row.key] ??= { rev: 0, value: null };
          if (row.rev <= item.rev || item.flight) continue;
          if (item.draft) item.conflict = true;
          item.rev = row.rev;
          item.value = row.value;
          delete item.writer;
        }
      });
    }

    async sync() {
      if (this.closed || this.authExpired) return;
      if (this.running) { this.rerun = true; return; }
      this.running = true;
      try {
        if (!navigator.onLine) { this.setStatus('offline'); return; }
        if (this.pending) await this.flush();
        if (this.needsPull && !this.closed) {
          this.needsPull = false;
          try { await this.pull(); }
          catch (error) { this.needsPull = true; throw error; }
        }
        this.backoff = 1000;
        if (Object.values(this.data.items).some(item => !item.conflict && (item.flight || item.draft))) this.schedule(0);
        else this.setStatus(this.conflicts.length ? 'conflict' : 'saved');
      } catch (error) {
        if (error.code === 'AUTH') {
          this.authExpired = true;
          this.setStatus('auth', 'Přihlas se znovu. Rozpracované změny jsou uložené v tomto prohlížeči.');
        } else {
          this.setStatus('offline', error.message);
          this.schedule(this.backoff);
          this.backoff = Math.min(30000, this.backoff * 2);
        }
      } finally {
        this.running = false;
        if (this.rerun) {
          this.rerun = false;
          this.schedule(0);
        }
      }
    }

    async resolve(key, keepLocal) {
      await this.update(data => {
        const item = data.items[key];
        if (!item?.conflict) return;
        if (keepLocal && item.draft) item.draft.op = id();
        else delete item.draft;
        delete item.conflict;
      });
      this.schedule(0, true);
    }

    close() {
      this.closed = true;
      clearTimeout(this.timer);
      clearInterval(this.periodic);
      signal?.removeEventListener('message', this.receive);
      window.removeEventListener('online', this.wake);
      document.removeEventListener('visibilitychange', this.wake);
    }
  }

  function base64(bytes) {
    let binary = '';
    for (let position = 0; position < bytes.length; position += 16384) {
      binary += String.fromCharCode(...bytes.subarray(position, position + 16384));
    }
    return btoa(binary);
  }

  async function newChallenge() {
    if (!crypto.subtle || location.protocol === 'file:') throw new Error('Přihlašování vyžaduje webovou adresu přes HTTPS nebo localhost.');
    const safe64 = bytes => base64(bytes).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const verifier = safe64(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = safe64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    return { verifier, challenge };
  }

  function blob(response) {
    const bytes = Uint8Array.from(atob(response.base64), char => char.charCodeAt(0));
    return new Blob([bytes], { type: response.mime });
  }

  window.CookSync = { endpoint, Store, Connection, ApiError, newChallenge, base64, blob, ledger };
})();
