(() => {
  'use strict';
  const M = window.CookModel, S = window.CookSync;
  const catalogKey = 'profily:v2';
  const activeKey = 'moje-kucharka.profil.v2';
  const rounds = 600000;
  const text = new TextEncoder();
  const decode = new TextDecoder();
  const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const random = size => crypto.getRandomValues(new Uint8Array(size));
  const normalize = name => name.trim().normalize('NFKC').toLocaleLowerCase('cs-CZ');
  const scope = id => 'profil:' + id;
  const invalid = 'Heslo není správné. Zkus to znovu.';
  const failed = new Map();

  function requireCrypto() {
    if (!globalThis.crypto?.subtle) throw new Error('Otevři kuchařku v aktuálním prohlížeči přes HTTPS nebo z rozbaleného souboru index.html.');
  }

  function nameOf(raw) {
    const name = raw.trim().normalize('NFKC');
    if (name.length < 2 || name.length > 64 || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]+$/u.test(name)) {
      throw new Error('Zadej jméno dlouhé 2 až 64 znaků. Může obsahovat mezery, třeba Jana Nováková.');
    }
    return name;
  }

  function checkPassword(password, repeat) {
    if ([...password].length < 4 || password.length > 256) throw new Error('Heslo musí mít 4 až 256 znaků.');
    if (password !== repeat) throw new Error('Obě hesla se musí shodovat.');
  }

  async function passwordKey(password, salt) {
    requireCrypto();
    const material = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function vault(key) {
    requireCrypto();
    return crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  }

  async function encrypt(key, aad, content) {
    const iv = random(12);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(aad) }, key, content);
    return { iv: S.base64(iv), data: S.base64(new Uint8Array(encrypted)) };
  }

  async function decrypt(key, aad, encrypted) {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(encrypted.iv), additionalData: text.encode(aad) }, key, bytes(encrypted.data));
  }

  async function wrap(id, password, key) {
    const salt = random(24);
    const master = await passwordKey(password, salt);
    return { salt: S.base64(salt), cipher: await encrypt(master, 'heslo:' + id, bytes(key)) };
  }

  async function unwrap(profile, password) {
    try {
      if (!profile?.secret || !password || password.length > 256) throw new Error(invalid);
      const master = await passwordKey(password, bytes(profile.secret.salt));
      return S.base64(new Uint8Array(await decrypt(master, 'heslo:' + profile.id, profile.secret.cipher)));
    } catch { throw new Error(invalid); }
  }

  async function rows() {
    const record = await S.ledger(catalogKey);
    return record.profiles || [];
  }

  let active;
  function remember(id, raw) {
    if (window.CookDevice) { active = { id, raw }; return; }
    sessionStorage.setItem(activeKey, JSON.stringify({ id, raw }));
  }

  function remembered() {
    if (window.CookDevice) return active;
    try { return JSON.parse(sessionStorage.getItem(activeKey) || 'null'); } catch { return null; }
  }

  function forget() {
    active = null;
    sessionStorage.removeItem(activeKey);
  }

  async function create(rawName, password, repeat) {
    requireCrypto();
    const name = nameOf(rawName);
    checkPassword(password, repeat);
    const id = M.id();
    const raw = S.base64(random(32));
    const profile = { id, name, secret: await wrap(id, password, raw) };
    await S.ledger(catalogKey, state => {
      const profiles = state.profiles ??= [];
      if (profiles.some(item => item.secret && normalize(item.name) === normalize(name))) throw new Error('Profil s tímto jménem už na tomto zařízení existuje. Vyber ho při přihlášení.');
      profile.legacy = !profiles.some(item => item.legacy);
      profiles.push(profile);
    });
    remember(id, raw);
    return { profile, raw };
  }

  async function signIn(profile, password) {
    if (!profile?.secret) throw new Error('Vyber svůj profil znovu.');
    const count = failed.get(profile.id);
    if (count?.tries >= 5 && count.until > Date.now()) throw new Error('Po několika pokusech počkej minutu a zkus heslo znovu.');
    let raw;
    try {
      raw = await unwrap(profile, password);
    } catch (error) {
      failed.set(profile.id, { tries: count?.until > Date.now() ? count.tries + 1 : 1, until: Date.now() + 60000 });
      throw error;
    }
    failed.delete(profile.id);
    remember(profile.id, raw);
    return { profile, raw };
  }

  async function changePassword(profile, oldPassword, next, repeat) {
    checkPassword(next, repeat);
    const raw = await unwrap(profile, oldPassword);
    const secret = await wrap(profile.id, next, raw);
    let account;
    await S.ledger(catalogKey, state => {
      account = state.profiles?.find(item => item.id === profile.id);
      if (!account || account.secret?.cipher.data !== profile.secret.cipher.data) throw new Error('Heslo se mezitím změnilo. Otevři nastavení znovu.');
      account.secret = secret;
    });
    return account;
  }

  async function link(url, name, currentId, accountId) {
    let profile;
    await S.ledger(catalogKey, state => {
      const profiles = state.profiles ??= [];
      const matches = row => row.cloud === url && (row.cloudAccount || 'legacy') === accountId;
      const current = profiles.find(row => row.id === currentId && (!row.cloud || matches(row)));
      profile = current || profiles.find(matches);
      if (!profile) {
        profile = { id: M.id(), name };
        profiles.push(profile);
      }
      profile.cloud = url;
      profile.cloudAccount = accountId;
      profile.cloudName = name;
      if (!profile.secret) profile.name = name;
    });
    return profile;
  }

  async function securedLedger(bookScope, key, update) {
    for (let attempt = 0; attempt < 18; attempt++) {
      const snapshot = await S.ledger(bookScope);
      const aad = 'kucharka:' + bookScope;
      const data = snapshot.box
        ? JSON.parse(decode.decode(await decrypt(key, aad, snapshot.box)))
        : { initialized: false, items: {} };
      if (!update) return data;
      update(data);
      const box = await encrypt(key, aad, text.encode(JSON.stringify(data)));
      let committed = false;
      await S.ledger(bookScope, record => {
        if (record.box?.iv !== snapshot.box?.iv) return;
        record.box = box;
        committed = true;
      });
      if (committed) return data;
    }
    throw new Error('Kuchařka se zároveň upravuje v jiné kartě. Zkus změnu zopakovat.');
  }

  function reader(raw) {
    const key = vault(raw);
    return async (bookScope, update) => securedLedger(bookScope, await key, update);
  }

  window.CookProfiles = { rows, create, signIn, changePassword, link, remember, remembered, forget, scope, reader };
})();
