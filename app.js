(() => {
  'use strict';
  const M = window.CookModel, S = window.CookSync, V = window.CookViews, E = M.escape;
  const P = window.CookProfiles, A = window.CookAccess, C = window.CookCredentials;
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const D = window.CookDevice, phone = window.CookPhone;
  const configKey = 'moje-kucharka.config.v1';
  const sessionKey = 'moje-kucharka.session.v1';
  const grantKey = 'moje-kucharka.grant.v1';
  const linkKey = 'moje-kucharka.odkaz.v2';
  const localScope = 'místní';
  const setupKey = 'moje-kucharka.propojeni.v2';
  const defaultFilter = () => ({ category: '', tag: '', query: '', mode: 'all', sort: 'recent' });
  const state = {
    endpoint: '', session: null, api: null, store: null, mode: 'library', id: '', editor: null, filter: defaultFilter(),
    dialog: '', media: new Map(), objectUrls: new Set(), mediaQueue: [], activeMedia: 0, progress: null, renderedRecipe: '',
    setup: null, importText: '', busy: false, profiles: [], profile: null, vault: null,
    entry: 'start', suggested: '', configured: '', legacy: false, entering: false
  };
  const labels = {
    local: 'V tomto zařízení', idle: 'Připojuji', pending: 'Čeká na odeslání', saving: 'Ukládám do Googlu',
    saved: 'Uloženo v Googlu', offline: 'Čeká na spojení', auth: 'Přihlášení vypršelo', conflict: 'Střet změn', 'storage-error': 'Chyba místního uložení'
  };
  const limit = 12 * 1024 * 1024;

  function readStorage(storage, key) {
    try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; }
  }

  function toast(message) {
    const node = $('#toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { node.hidden = true; }, 5400);
  }

  function status(message) {
    const node = $('#dialogStatus') || (!$('#entryStage').hidden && $('#entryStatus'));
    if (node) {
      node.textContent = message;
      if (node.classList.contains('form-message')) node.hidden = !message;
    }
    else if (message) toast(message);
  }

  function fail(error) {
    if (error?.code === 'AUTH' && state.api && state.store) {
      state.store.authExpired = true;
      state.store.setStatus('auth', 'Přihlas se znovu. Rozpracované změny zůstávají v prohlížeči.');
    }
    status(error?.message || 'Operaci se nepodařilo dokončit.');
  }

  function book() {
    return M.book(state.store?.get('book') || {});
  }

  function recipes() {
    return state.store.list('r:').map(value => M.recipe(value)).sort((a, b) => b.updated - a.updated);
  }

  function current() {
    const recipe = state.store.get('r:' + state.id);
    return recipe ? M.recipe(recipe) : null;
  }

  function filtered(recipes, book) {
    const words = M.normalized(state.filter.query).split(/[\s,;]+/).filter(Boolean);
    const selection = recipes.filter(recipe => {
      if (phone && !phone.matches(recipe)) return false;
      if (!M.inCategory(book.categories, recipe.category, state.filter.category) || (state.filter.tag && !recipe.tags.includes(state.filter.tag))) return false;
      const title = M.normalized(M.titleOf(recipe));
      const ingredients = M.normalized(recipe.ingredients.map(item => item.name + ' ' + item.phrase).join('\n'));
      const text = state.filter.mode === 'title' ? title : state.filter.mode === 'ingredients' ? ingredients : title + '\n' + ingredients;
      return words.every(word => text.includes(word));
    });
    if (state.filter.sort === 'title') return selection.sort((a, b) => M.alphabet.compare(M.titleOf(a), M.titleOf(b)));
    if (state.filter.sort === 'time') return selection.sort((a, b) => (M.totalTime(a) ?? Infinity) - (M.totalTime(b) ?? Infinity));
    return selection;
  }

  function renderStatus() {
    const store = state.store;
    const type = store?.status || 'local';
    const node = $('#syncStatus');
    node.className = 'status ' + type;
    node.title = store?.detail || 'Stav ukládání a připojení';
    $('#syncText').textContent = labels[type] || type;
    phone?.status();
    if (state.dialog === 'sync') openStatus();
  }

  function renderNav(items = recipes(), settings = book()) {
    $('#sidebarProfile').textContent = state.profile?.name || 'Ukázka';
    $('#brandName').textContent = settings.title;
    document.title = settings.title;
    $('#navigation').innerHTML = V.navigation(settings, items, state.filter);
  }

  function renderCollection() {
    const node = $('#collection');
    if (!node) return;
    const settings = book();
    const items = recipes();
    node.innerHTML = V.collection(settings, state.filter, items, filtered(items, settings), Boolean(state.api));
    phone?.collection(node);
    hydratePhotos(node);
    if ($('.page-heading h1')) $('.page-heading h1').textContent = settings.title;
  }

  function onStoreChange() {
    renderNav();
    if (state.mode === 'library') renderCollection();
    else if (state.mode === 'detail') {
      const recipe = current();
      if (!recipe || JSON.stringify(recipe) !== state.renderedRecipe) renderPage();
      else refreshCooking();
    }
  }

  function renderPage(focus = false) {
    const main = $('#main');
    const settings = book();
    if (state.mode === 'detail' && !current()) state.mode = 'library';
    if (state.mode === 'library') {
      main.innerHTML = V.library(settings, state.filter, Boolean(state.api));
      renderCollection();
    } else if (state.mode === 'detail') {
      const recipe = current();
      state.progress = M.progress(state.store.get('c:' + recipe.id) || {});
      state.renderedRecipe = JSON.stringify(recipe);
      main.innerHTML = V.details(settings, recipe, state.progress);
      hydratePhotos(main);
    } else if (state.editor) {
      main.innerHTML = V.editor(settings, state.editor);
    }
    phone?.page();
    if (focus) main.focus({ preventScroll: true });
  }

  function stopCredentials() {
    state.credentialController?.abort();
    state.credentialController = null;
  }

  function clearBook() {
    phone?.reset();
    state.store?.close();
    state.api?.closeRelay();
    for (const url of state.objectUrls) URL.revokeObjectURL(url);
    state.media.clear();
    state.objectUrls.clear();
    state.store = null;
    state.api = null;
    state.setup = null;
    state.id = '';
    state.editor = null;
    state.progress = null;
    state.mode = 'library';
    $('#main').replaceChildren();
    $('#navigation').replaceChildren();
  }

  async function useStore(api = null, profile = null, raw = '') {
    stopCredentials();
    clearBook();
    state.api = api;
    state.profile = profile;
    state.vault = raw;
    state.filter = defaultFilter();
    const scope = api ? 'google:' + api.url + (api.accountId === 'legacy' ? '' : ':' + api.accountId) : raw ? P.scope(profile.id) : 'ukazka:v2';
    const StoreType = D && api ? window.CookOffline.OfflineStore : S.Store;
    const store = new StoreType(scope, api, raw ? P.reader(raw) : S.ledger);
    store.addEventListener('media', () => { if (state.store === store) phone?.status(); });
    state.store = store;
    store.addEventListener('change', () => { if (state.store === store) onStoreChange(); });
    store.addEventListener('status', () => { if (state.store === store) renderStatus(); });
    const seed = api ? null : !profile ? M.demo() : profile.legacy && state.legacy ? await S.ledger(localScope) : null;
    await store.init(seed);
    $('#entryStage').hidden = true;
    $('#entryStage').replaceChildren();
    $('.shell').hidden = false;
    $('.skip').href = '#main';
    renderNav();
    renderPage(true);
    renderStatus();
    window.scrollTo(0, 0);
  }

  async function openEntry(mode = 'start', selected = null) {
    stopCredentials();
    closeDialog();
    if (state.store) {
      await state.store.writes;
      clearBook();
      state.profile = null;
      state.vault = null;
    }
    state.profiles = await P.rows();
    state.entry = mode;
    const hint = state.configured || state.suggested || state.endpoint;
    const legacy = state.legacy && !state.profiles.some(profile => profile.legacy);
    $('.shell').hidden = true;
    $('#entryStage').hidden = false;
    $('.skip').href = '#entryTitle';
    $('#entryStage').innerHTML = A.entry(mode, { profiles: state.profiles, selected, online: hint, legacy });
    document.title = 'Moje kuchařka';
    $('#entryTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (mode === 'online' || mode === 'register') {
      const registering = mode === 'register';
      const host = $('#onlineCredentials');
      securePage(registering ? 'register' : 'auth', { url: hint, host }).catch(error => {
        if (error.name === 'AbortError' || !host.isConnected) return;
        host.innerHTML = V.button(registering ? 'entry-register' : 'entry-open-online', 'Načíst formulář znovu', 'secondary large');
        fail(error);
      });
    }
  }

  function goLibrary(reset = false) {
    state.mode = 'library';
    state.id = '';
    state.editor = null;
    if (reset) state.filter = defaultFilter();
    toggleNav(false);
    renderNav();
    renderPage(true);
    window.scrollTo(0, 0);
  }

  function goRecipe(id, editing = false) {
    if (!state.store.get('r:' + id)) return;
    state.mode = editing ? 'edit' : 'detail';
    state.id = id;
    state.editor = editing ? current() : null;
    toggleNav(false);
    renderPage(true);
    window.scrollTo(0, 0);
    if (editing) $('[data-field="title"]')?.focus({ preventScroll: true });
  }

  async function newRecipe() {
    const recipe = M.recipe({ title: '', category: state.filter.category === '_none' ? '' : state.filter.category });
    await state.store.set('r:' + recipe.id, recipe);
    goRecipe(recipe.id, true);
  }

  async function edit(mutate, repaint = false) {
    if (!state.editor) return;
    const before = state.editor;
    const after = M.clone(before);
    if (mutate(after) === false) return;
    after.updated = Date.now();
    state.editor = after;
    if (repaint) renderPage();
    await state.store.set('r:' + after.id, after, JSON.stringify(before));
  }

  async function changeRecipe(mutate) {
    if (state.mode === 'edit' && state.editor) return edit(mutate, true);
    const recipe = current();
    if (!recipe) return;
    const before = JSON.stringify(recipe);
    if (mutate(recipe) === false) return;
    recipe.updated = Date.now();
    await state.store.set('r:' + recipe.id, recipe, before);
  }

  function refreshCooking(useLocal = false) {
    const recipe = current();
    if (!recipe) return;
    if (!useLocal) state.progress = M.progress(state.store.get('c:' + recipe.id) || {});
    const progress = state.progress;
    const factor = recipe.servings ? (progress.servings || recipe.servings) / recipe.servings : 1;
    const number = $('#servingNumber'), slider = $('#servingSlider');
    if (number && slider) {
      const n = progress.servings || recipe.servings;
      if (number !== document.activeElement || number.validity.valid) number.value = String(n);
      slider.max = String(Math.max(24, Math.min(999, recipe.servings * 2), n));
      slider.value = String(n);
    }
    const items = new Map(recipe.ingredients.map(item => [item.id, item]));
    const steps = new Map(recipe.phases.flatMap(phase => phase.steps).map(item => [item.id, item]));
    for (const node of all('[data-ingredient]')) {
      const item = items.get(node.dataset.ingredient);
      if (item) node.innerHTML = V.quantity(item, factor);
    }
    for (const node of all('[data-step]')) {
      const step = steps.get(node.dataset.step);
      if (step) node.textContent = M.stepText(step.text, recipe.ingredients, factor);
    }
    for (const node of all('[data-progress]')) node.checked = progress[node.dataset.progress].includes(node.dataset.id);
    if ($('#ingredientCount')) $('#ingredientCount').textContent = progress.checkedIngredients.filter(id => items.has(id)).length + ' / ' + items.size;
    if ($('#stepCount')) $('#stepCount').textContent = progress.checkedSteps.filter(id => steps.has(id)).length + ' / ' + steps.size;
  }

  async function cookProgress(name, value) {
    if (!state.progress) return;
    state.progress = { ...state.progress, [name]: value };
    refreshCooking(true);
    await state.store.set('c:' + state.id, state.progress);
  }

  function toggleNav(open) {
    const shell = $('.shell');
    shell.classList.toggle('nav-open', open);
    $('[data-action="nav"]').setAttribute('aria-expanded', String(open));
  }

  function showDialog(name, markup) {
    const dialog = $('#dialog');
    const open = dialog.open;
    state.dialog = name;
    dialog.innerHTML = markup;
    if (!open) dialog.showModal();
  }

  function closeDialog() {
    const dialog = $('#dialog');
    if (state.dialog === 'credentials') stopCredentials();
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    state.dialog = '';
  }

  function groqText() {
    return state.setup ? state.setup.groq ? 'Groq připojený · ' + state.setup.model : 'API klíč ještě není nastavený.' : '';
  }

  async function openSettings() {
    const api = state.api;
    const expired = Boolean(state.store?.authExpired);
    const latest = api && !expired ? api.info : null;
    showDialog('settings', A.settings(book(), {
      name: state.session?.display || state.profile?.name, cloud: Boolean(api), expired,
      canChange: api ? Boolean(latest?.passwordChange && !expired) : Boolean(state.vault),
      groqText: groqText()
    }));
    phone?.settings();
    if (api && !expired) {
      try {
        const setup = await api.request('settings');
        if (state.api === api) state.setup = setup;
        if (state.dialog === 'settings' && state.api === api) {
          $('#groqState').textContent = groqText();
          const button = $('#cloudPassword');
          if (button) button.hidden = !api.info?.passwordChange;
        }
      } catch (error) {
        if (state.dialog === 'settings') fail(error);
      }
    }
  }

  function openStatus() {
    const store = state.store;
    if (!store) return;
    const total = store.pending;
    const conflict = store.conflicts;
    const details = conflict.map(([key, item]) => {
      const name = key === 'book' ? 'Složky, štítky nebo název kuchařky' : key.startsWith('c:') ? 'Postup vaření' : M.titleOf(item.draft?.value || item.value || { title: '' });
      return `<article class="panel"><h3>${E(name)}</h3><div class="actions">
      ${V.button('conflict-local', 'Použít moji verzi', 'secondary compact', `data-key="${E(key)}"`)}
      ${V.button('conflict-server', 'Použít verzi z Googlu', 'secondary compact', `data-key="${E(key)}"`)}</div></article>`;
    }).join('');
    showDialog('sync', V.dialog('Ukládání', `<p><strong>${E(labels[store.status] || store.status)}</strong></p>
      ${store.detail ? `<p>${E(store.detail)}</p>` : ''}
      ${state.api ? `<p class="hint">Záznamy ve frontě: ${total}. Odesílají se v dávkách po krátké pauze v psaní.</p>` : '<p class="hint">Recepty se ukládají do tohoto prohlížeče. Připojení ke Google tabulkám nastavíš v Nastavení.</p>'}
      ${details}<div class="actions">${state.api && !store.authExpired ? V.button('sync-now', 'Synchronizovat', 'secondary') : ''}${V.button('settings', 'Nastavení', 'plain')}</div>`));
  }

  function linkEndpoint(value) {
    const direct = S.endpoint(value);
    if (direct) return direct;
    try {
      return S.endpoint(new URLSearchParams(new URL(value.trim()).hash.slice(1)).get('kucharka') || '');
    } catch { return ''; }
  }

  function siteAddress() {
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') {
      throw new Error('Pro připojení Google Disku otevři kuchařku na její webové adrese. Kuchařku v tomto zařízení můžeš používat hned.');
    }
    return location.origin + location.pathname;
  }

  function addressKey(value) {
    const parsed = new URL(value);
    return parsed.origin + parsed.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  }

  async function securePage(mode, options = {}) {
    const site = siteAddress();
    const url = S.endpoint(options.url || state.api?.url || state.configured || state.suggested || state.endpoint);
    if (!url) throw new Error('Vlastník kuchařky nejprve propojí přihlášení s Google tabulkou.');
    if (state.entering || state.credentialController) return;
    const controller = new AbortController();
    state.credentialController = controller;
    const api = state.api?.url === url ? state.api : new S.Connection(url);
    if (!options.host) status('Otevírám přihlášení…');
    try {
      // Na výchozí adrese otevři formulář rovnou. Přenášení dat začne až po ověření účtu.
      const inline = Boolean(options.host && state.configured === url);
      const info = inline ? { authFrame: true, site } : await api.open();
      controller.signal.throwIfAborted();
      if (addressKey(site) !== addressKey(info.site)) throw new Error('Google Apps Script je nastavený pro jinou adresu webu.');
      const { verifier, challenge } = await S.newChallenge();
      const profile = options.profile || state.profile;
      const params = new URLSearchParams({ view: mode, challenge });
      let display = profile?.cloudName || profile?.name || '';
      let setupCode = '';
      if (info.needsSetup) {
        const setup = readStorage(localStorage, setupKey);
        if (!setup || addressKey(setup.site) !== addressKey(site) || setup.expires < Date.now()) {
          throw new Error('První účet nastav z nabídky Kuchařka ve své Google tabulce.');
        }
        params.set('view', 'activate');
        display = profile?.name || '';
        setupCode = setup.verifier;
      }
      const pending = { verifier, url, profile: profile?.id || '', transfer: Boolean(options.transfer), activated: Boolean(info.needsSetup) };
      if (info.authFrame) {
        let host = options.host;
        if (!host) {
          const title = { auth: 'Přihlášení do kuchařky', password: 'Změnit heslo', groq: 'Nastavit Groq', activate: 'Připojit kuchařku' }[params.get('view')];
          showDialog('credentials', V.dialog(title, '<div class="credentials-host" id="dialogCredentials"><p class="hint" role="status">Načítám formulář…</p></div><p id="dialogStatus" class="form-message" role="alert" hidden></p>'));
          host = $('#dialogCredentials');
        }
        const code = await C.open(url, params, host, { signal: controller.signal, display, setupCode });
        controller.signal.throwIfAborted();
        const result = await api.request('exchange', { code, verifier, ...(D ? { rememberDevice: true } : {}) });
        controller.signal.throwIfAborted();
        if (pending.activated) localStorage.removeItem(setupKey);
        state.credentialController = null;
        await installSession({ ...result, url, profile: pending.profile }, pending, P.remembered());
      } else if (options.host) {
        options.host.innerHTML = V.button('entry-online-login', 'Otevřít přihlášení', 'primary large');
      } else {
        if (display) params.set('name', display);
        sessionStorage.setItem(grantKey, JSON.stringify(pending));
        location.assign(url + '?' + params + (setupCode ? '#kod=' + setupCode : ''));
      }
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (api !== state.api) api.closeRelay();
      if (state.credentialController === controller) state.credentialController = null;
    }
  }

  async function prepareCode() {
    const site = siteAddress();
    const statusBox = $('#codeFallback');
    if (!statusBox) return;
    const response = await fetch('gas/Kucharka.gs');
    if (!response.ok) throw new Error('Kód se nepodařilo načíst. Otevři zveřejněnou kuchařku a zkus to znovu.');
    const template = await response.text();
    let setup = readStorage(localStorage, setupKey);
    if (!setup || setup.site !== site || setup.expires < Date.now()) {
      setup = { ...await S.newChallenge(), site, expires: Date.now() + 7 * 86400000 };
      localStorage.setItem(setupKey, JSON.stringify(setup));
    }
    const source = template.replace('/* VYPLNÍ KUCHAŘKA */ null', JSON.stringify({ site, digest: setup.challenge }));
    if (source === template) throw new Error('Balíček obsahuje jinou verzi instalačního kódu. Nahraj soubory ze stejného ZIPu.');
    const box = $('#installerText');
    const feedback = $('#installerStatus');
    box.value = source;
    try {
      await navigator.clipboard.writeText(source);
      feedback.textContent = 'Kód je zkopírovaný. Vlož ho do nového projektu Apps Script.';
    } catch {
      statusBox.hidden = false;
      box.focus();
      box.select();
      feedback.textContent = 'Kód je označený. Zkopíruj ho a vlož do nového projektu Apps Script.';
    }
    feedback.hidden = false;
  }

  async function leave() {
    const api = state.api, store = state.store;
    await store.writes;
    const pending = store.pending;
    const device = state.session?.device;
    if (D) {
      store.close();
      state.session = null;
      await D.clear();
    }
    sessionStorage.removeItem(sessionKey);
    P.forget();
    state.session = null;
    state.endpoint = api?.url || state.endpoint;
    await openEntry(state.configured || state.endpoint ? 'online' : 'start');
    if (api) {
      api.request(device ? 'forget-device' : 'logout', device ? { device } : {}).catch(() => {}).finally(() => api.closeRelay());
      if (D) await store.purgeMedia().catch(() => {});
      if (!pending) {
        await S.ledger(store.scope, data => {
          for (const [key, item] of Object.entries(data.items)) if (!item.draft && !item.flight) delete data.items[key];
        });
      }
    }
    toast(pending ? 'Odhlášeno. Neodeslané změny zůstaly v tomto prohlížeči.' : 'Odhlášeno.');
  }

  function openImport() {
    showDialog('import', V.dialog('Import receptu přes Groq', `
      <p class="hint">Vlož recept nebo načti textový soubor. Groq jej přepíše do surovin, fází a kroků a vloží upravitelný recept do kuchařky.</p>
      ${!state.api || state.store.authExpired ? `<div class="warning">Import vyžaduje připojený účet a klíč Groq. ${V.button('settings','Otevřít nastavení','plain compact')}</div>` : ''}
      <form class="edit-section" data-form="import"><label class="field">Text receptu<textarea class="import-text" id="importText" maxlength="40000" required placeholder="Například 2 vejce, 300 g hladké mouky…">${E(state.importText)}</textarea></label>
        <label class="field">Načíst textový soubor<input id="importFile" type="file" accept=".txt,.md,.csv,.json,.rtf,.html,.xml,text/*"></label>
        <label class="field">Složka<select name="category">${V.option('', 'Bez složky', state.filter.category)}${book().categories.map(item => V.option(item.id, M.categoryPath(book().categories, item.id), state.filter.category)).join('')}</select></label>
        <div class="actions">${V.button('', 'Převést a přidat recept', 'primary', state.api && !state.store.authExpired ? '' : 'disabled', 'submit')}</div></form>
      <p id="dialogStatus" class="dialog-status" role="status"></p>`));
  }

  async function importRecipe(form) {
    if (!state.api || state.busy) return;
    const text = $('#importText', form).value;
    if (!text.trim()) throw new Error('Vlož text receptu.');
    state.importText = text;
    state.busy = true;
    const submit = $('button[type="submit"]', form);
    submit.disabled = true;
    const store = state.store;
    status('Groq čte podklad a skládá recept…');
    try {
      const input = await state.api.request('import', { text }, 125000);
      const value = M.fromImport(input, new FormData(form).get('category') || '');
      await store.set('r:' + value.id, value);
      if (state.importText === text) state.importText = '';
      if (state.store === store) {
        if (state.dialog === 'import') closeDialog();
        goRecipe(value.id, true);
        toast('Recept byl přidán do kuchařky.');
      }
    } finally {
      state.busy = false;
      submit.disabled = false;
    }
  }

  function openNotes(noteId) {
    const value = current();
    if (!value) return;
    const note = value.notes.find(item => item.id === noteId);
    state.noteId = note?.id || M.id();
    showDialog('note', V.dialog(note ? 'Upravit poznámku' : 'Nová poznámka', `<label class="field">Poznámka<textarea id="noteText" maxlength="4000" placeholder="Co příště udělat jinak?">${E(note?.text || '')}</textarea></label>
      <p class="hint">Text se ukládá při psaní.</p><div class="actions">${V.button('close-dialog','Hotovo','primary')}
      ${note ? V.button('delete-note','Smazat poznámku','danger') : ''}</div>`));
    $('#noteText').focus();
  }

  function openTags() {
    const recipe = current();
    if (!recipe) return;
    showDialog('recipe-tags', V.dialog('Štítky receptu', `<div class="tag-picker">${V.tagPicker(book(), recipe)}</div>
      <div class="actions">${V.button('close-dialog','Hotovo','primary')}${V.button('organize','Spravovat štítky','secondary')}</div>`));
  }

  const mediaObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      mediaObserver.unobserve(entry.target);
      showPhoto(entry.target);
    }
  }, { rootMargin: '250px' }) : null;

  function hydratePhotos(root) {
    if (!state.api) return;
    for (const node of all('[data-photo]', root)) {
      if (state.media.has(node.dataset.photo) || !mediaObserver) showPhoto(node);
      else mediaObserver.observe(node);
    }
  }

  function asset(id) {
    if (state.media.has(id)) return state.media.get(id);
    const api = state.api;
    if (!api) return Promise.reject(new Error('Přihlas se pro načtení přílohy.'));
    const promise = new Promise((resolve, reject) => {
      state.mediaQueue.push(async () => {
        try {
          if (state.api !== api) throw new Error('Účet se změnil.');
          const value = D ? await state.store.media(id) : await api.request('media-read', { id }, 90000);
          if (state.api !== api) throw new Error('Připojení se mezitím změnilo.');
          if (!M.mediaKind(D ? value.type : value.mime)) throw new Error('Tento typ souboru zde nelze přehrát.');
          const url = URL.createObjectURL(D ? value : S.blob(value));
          state.objectUrls.add(url);
          resolve(url);
        } catch (error) {
          if (state.media.get(id) === promise) state.media.delete(id);
          reject(error);
        }
      });
      runMediaQueue();
    });
    state.media.set(id, promise);
    return promise;
  }

  function runMediaQueue() {
    while (state.activeMedia < 3 && state.mediaQueue.length) {
      const run = state.mediaQueue.shift();
      state.activeMedia++;
      run().finally(() => { state.activeMedia--; runMediaQueue(); });
    }
  }

  async function showPhoto(node) {
    try {
      const url = await asset(node.dataset.photo);
      if (!node.isConnected) return;
      const img = document.createElement('img');
      img.alt = node.dataset.alt || '';
      img.src = url;
      img.className = node.className.replace('photo-placeholder', 'photo');
      node.replaceWith(img);
    } catch { /* The recipe remains usable, with the Drive link in its attachments. */ }
  }

  async function playMedia(id, button) {
    button.disabled = true;
    button.textContent = 'Načítám video…';
    try {
      const url = await asset(id);
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.src = url;
      button.replaceWith(video);
      video.play().catch(() => {});
    } catch (error) {
      button.disabled = false;
      button.textContent = '▶ Přehrát';
      throw error;
    }
  }

  async function mediaDialog() {
    if (!state.api || state.store.authExpired) {
      showDialog('media', V.dialog('Přílohy z Disku Google', `<p>Připoj vlastní Google Apps Script a přihlas se. Pak můžeš nahrávat soubory a vybírat ze složky na Disku.</p>${V.button('settings','Otevřít nastavení','primary')}`));
      return;
    }
    showDialog('media', V.dialog('Přidat fotku nebo video', `<form class="edit-section" data-form="media-upload">
      <label class="field">Nahrát do složky na Disku Google<input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm,video/ogg,video/quicktime,video/x-m4v,video/mpeg" required></label>
      <p class="hint">Limit nahrání z kuchařky je 12 MiB. Větší soubor nahraj na Disk a připoj ho odkazem.</p>
      <div>${V.button('', 'Nahrát a připojit', 'secondary', '', 'submit')}</div></form>
      <form class="edit-section" data-form="media-link"><label class="field">Odkaz nebo ID existujícího souboru na Disku<input name="link" required placeholder="https://drive.google.com/file/d/…/view"></label>
      <div>${V.button('', 'Připojit soubor', 'secondary', '', 'submit')}</div></form>
      <h3>Soubory z nastavené složky</h3><div id="mediaList" class="attach-list"><p class="hint">Načítám složku…</p></div><p id="dialogStatus" class="dialog-status" role="status"></p>`));
    const items = await state.api.request('media-list');
    const list = $('#mediaList');
    if (!list) return;
    list.innerHTML = items.map(raw => {
      const item = M.media(raw);
      return `<div class="attach-row"><span>${E(item.name)}</span>${V.button('media-select','Připojit','plain compact',`data-id="${item.id}"`)}</div>`;
    }).join('') || '<p class="hint">Ve složce zatím nejsou žádné podporované soubory.</p>';
  }

  function driveId(value) {
    const text = value.trim();
    if (/^[A-Za-z0-9_-]{10,150}$/.test(text)) return text;
    try {
      const url = new URL(text);
      if (url.origin !== 'https://drive.google.com') return '';
      return url.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] || url.searchParams.get('id') || '';
    } catch { return ''; }
  }

  async function attach(raw, recipeId) {
    const file = M.media(raw);
    if (!file.id || !file.kind) throw new Error('Tento druh souboru kuchařka nepodporuje.');
    const store = state.store;
    const add = recipe => {
      if (recipe.media.some(item => item.id === file.id)) return false;
      if (recipe.media.length >= 30) throw new Error('Recept může mít nejvýše 30 příloh.');
      recipe.media.push(file);
    };
    if (state.id === recipeId) await changeRecipe(add);
    else {
      const previous = store.get('r:' + recipeId);
      if (!previous) return;
      const recipe = M.recipe(previous);
      if (add(recipe) === false) return;
      await store.set('r:' + recipeId, recipe, JSON.stringify(previous));
    }
    if (state.dialog === 'media') closeDialog();
    toast('Soubor je připojený k receptu.');
  }

  async function chooseMedia(id) {
    if (!id) throw new Error('Vlož odkaz nebo ID souboru ze složky na Disku Google.');
    const recipeId = state.id, api = state.api;
    status('Ověřuji soubor na Disku…');
    const file = await api.request('media-info', { id });
    if (state.api === api) await attach(file, recipeId);
  }

  async function uploadMedia(form) {
    const file = form.elements.file.files[0];
    if (!file || !M.mediaKind(file.type) || !file.size || file.size > limit) throw new Error('Vyber běžný obrázek nebo video mezi 1 bajtem a 12 MiB.');
    const submit = $('button[type="submit"]', form), api = state.api, recipeId = state.id;
    submit.disabled = true;
    status('Nahrávám na Disk Google…');
    try {
      const value = await api.request('media-upload', { name: file.name, mime: file.type, uploadId: M.id(), base64: S.base64(new Uint8Array(await file.arrayBuffer())) }, 120000);
      if (state.api === api) await attach(value, recipeId);
    } finally { submit.disabled = false; }
  }

  function fileScript(path) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = path;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Nepodařilo se načíst součást exportu PDF.'));
      document.head.append(script);
    });
  }

  function openExport() {
    showDialog('export', V.dialog('Stáhnout kuchařku v PDF', `<form class="edit-section" data-form="export">
      <label class="field">Rozsah<select name="scope">
        ${state.mode !== 'library' && current() ? '<option value="recipe">Otevřený recept</option>' : ''}
        <option value="all">Celá kuchařka</option><option value="filtered">Právě vyfiltrované recepty</option></select></label>
      <label><input type="checkbox" name="notes" checked> Zahrnout poznámky</label>
      <label><input type="checkbox" name="photos" checked> Zahrnout hlavní fotografii</label>
      ${state.mode !== 'library' ? '<label><input type="checkbox" name="scaled"> Použít zvolený počet porcí otevřeného receptu</label>' : ''}
      <div class="actions">${V.button('', 'Stáhnout PDF', 'primary', '', 'submit')}</div>
      <p id="dialogStatus" class="dialog-status" role="status"></p></form>`));
  }

  async function exportBook(form) {
    const fields = new FormData(form);
    const allRecipes = recipes(), settings = book();
    const selection = fields.get('scope') === 'recipe' ? [current()].filter(Boolean) : fields.get('scope') === 'filtered' ? filtered(allRecipes, settings) : allRecipes;
    phone?.requireLocal(selection);
    if (!selection.length) throw new Error('Vybraný rozsah neobsahuje žádné recepty.');
    const submit = $('button[type="submit"]', form);
    submit.disabled = true;
    status('Sestavuji knihu…');
    try {
      if (!window.CookPdf) {
        state.pdf ??= Promise.all([fileScript('assets/jspdf.umd.min.js'), fileScript('assets/pdf-fonts.js')]).then(() => fileScript('pdf.js')).catch(error => { state.pdf = null; throw error; });
        await state.pdf;
      }
      const result = await window.CookPdf.download(settings, selection, {
        notes: fields.has('notes'), photos: fields.has('photos'),
        serves: recipe => fields.has('scaled') && recipe.id === state.id ? M.progress(state.store.get('c:' + recipe.id) || {}).servings || recipe.servings : recipe.servings,
        photo: recipe => {
          const attachment = recipe.media.find(item => item.kind === 'image' && item.size <= limit);
          if (attachment && state.api) return asset(attachment.id);
          return recipe.sample ? 'assets/' + recipe.sample + '.webp' : '';
        },
        onProgress: (done, total) => status(`Sestavuji knihu · ${done} / ${total}`)
      });
      closeDialog();
      toast(result.missing ? `PDF je připravené. ${result.missing} fotografií nebylo dostupných.` : 'PDF je připravené ke stažení.');
    } finally { submit.disabled = false; }
  }

  function organize(repaint = true, completedForm = '') {
    const drafts = new Map();
    if (state.dialog === 'organize') {
      for (const form of all('#dialog form[data-form]')) {
        if (form.dataset.form !== completedForm) drafts.set(form.dataset.form, [...new FormData(form)]);
      }
    }
    showDialog('organize', V.organize(book()));
    for (const [type, fields] of drafts) {
      const form = $('#dialog [data-form="' + type + '"]');
      for (const [name, value] of fields) if (form.elements[name]) form.elements[name].value = value;
    }
    if (repaint && state.mode === 'edit') renderPage();
  }

  async function saveBook(mutate) {
    const before = book(), next = M.clone(before);
    if (mutate(next) === false) return;
    const actual = state.store.get('book');
    await state.store.set('book', next, JSON.stringify(actual));
  }

  async function removeCategory(id) {
    const settings = book();
    const removed = settings.categories.find(item => item.id === id);
    if (!removed) return;
    if (!confirm('Odebrat složku „' + removed.name + '“? Recepty a podsložky se přesunou o úroveň výš.')) return;
    settings.categories = settings.categories.filter(item => item.id !== id).map(item => item.parent === id ? { ...item, parent: removed.parent } : item);
    const updates = [['book', settings, JSON.stringify(state.store.get('book'))]];
    for (const recipe of recipes()) {
      if (recipe.category === id) updates.push(['r:' + recipe.id, { ...recipe, category: removed.parent }, JSON.stringify(recipe)]);
    }
    await state.store.setMany(updates);
    if (state.filter.category === id) state.filter.category = removed.parent;
    if (state.editor?.category === id) state.editor.category = removed.parent;
    organize();
  }

  async function removeTag(id) {
    const settings = book();
    const removed = settings.tags.find(item => item.id === id);
    if (!removed || !confirm('Odebrat štítek „' + removed.name + '“ z kuchařky a ze všech receptů?')) return;
    settings.tags = settings.tags.filter(item => item.id !== id);
    const updates = [['book', settings, JSON.stringify(state.store.get('book'))]];
    for (const recipe of recipes()) {
      if (recipe.tags.includes(id)) updates.push(['r:' + recipe.id, { ...recipe, tags: recipe.tags.filter(tag => tag !== id) }, JSON.stringify(recipe)]);
    }
    await state.store.setMany(updates);
    if (state.filter.tag === id) state.filter.tag = '';
    if (state.editor) state.editor.tags = state.editor.tags.filter(tag => tag !== id);
    organize();
  }

  async function mergeIntoBook(items) {
    const store = state.store;
    const incoming = [];
    const recipeIds = new Set();
    for (const [key, record] of Object.entries(items)) {
      if (!/^r:[a-zA-Z0-9_-]{1,100}$/.test(key) || store.get(key) || !record?.value || key !== 'r:' + record.value.id) continue;
      const recipe = M.recipe(record.value);
      incoming.push([key, recipe]);
      recipeIds.add(recipe.id);
    }
    const sourceBook = items.book?.value;
    if (sourceBook && (incoming.length || !store.get('book'))) {
      const current = store.get('book');
      const target = M.book(current || sourceBook);
      const source = M.book(sourceBook);
      const keep = (existing, added) => [...existing, ...added.filter(item => !existing.some(other => other.id === item.id))].slice(0, 100);
      target.categories = keep(target.categories, source.categories);
      target.tags = keep(target.tags, source.tags);
      incoming.unshift(['book', target]);
    }
    for (const id of recipeIds) {
      const progress = items['c:' + id]?.value;
      if (progress && !store.get('c:' + id)) incoming.push(['c:' + id, M.progress(progress)]);
    }
    if (incoming.length) await store.setMany(incoming);
    return recipeIds.size;
  }

  async function copyLocal() {
    await state.store.pull();
    const remembered = P.remembered();
    const source = remembered?.id === state.profile?.id
      ? await P.reader(remembered.raw)(P.scope(remembered.id))
      : await S.ledger(localScope);
    const count = await mergeIntoBook(source.items);
    closeDialog();
    toast(count ? 'Recepty byly přidány do fronty pro Google Disk.' : 'V tomto zařízení už nejsou další recepty k přenosu.');
  }

  async function backupBook() {
    phone?.requireLocal(recipes());
    const source = state.store.data.items;
    const records = {};
    for (const key of Object.keys(source)) {
      const value = state.store.get(key);
      if (value) records[key] = { value };
    }
    const blob = new Blob([JSON.stringify({ format: 'moje-kucharka-zaloha-v1', records }, null, 2)], { type: 'application/json' });
    if (D) {
      await D.saveFile(blob, 'Zaloha_kucharky_' + new Date().toISOString().slice(0, 10) + '.json');
      status('Záloha je uložená.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Zaloha_kucharky_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast('Záloha kuchařky je připravená ke stažení.');
  }

  function openRestore() {
    showDialog('restore', V.dialog('Přidat recepty ze zálohy', `
      <p>Vyber soubor zálohy. Přidají se recepty, které v otevřené kuchařce ještě nemáš.</p>
      <form class="access-form" data-form="restore">
        <label class="field access-field">Soubor zálohy<input name="file" type="file" accept=".json,application/json" required></label>
        ${V.button('', 'Přidat recepty', 'primary large', '', 'submit')}
      </form><p id="dialogStatus" class="form-message" role="alert" hidden></p>`));
  }

  async function restoreBook(file) {
    if (!file || file.size > 20000000) throw new Error('Vyber zálohu kuchařky do 20 MB.');
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('Soubor se nepodařilo otevřít jako zálohu kuchařky.'); }
    if (data?.format !== 'moje-kucharka-zaloha-v1' || !data.records || typeof data.records !== 'object') throw new Error('Vyber soubor vytvořený tlačítkem Stáhnout zálohu receptů.');
    const total = await mergeIntoBook(data.records);
    closeDialog();
    toast(total ? 'Přidáno do kuchařky · ' + V.recipeCount(total) : 'Všechny recepty ze souboru už v kuchařce máš.');
  }

  function move(array, index, offset) {
    if (index < 0 || !array[index + offset]) return;
    [array[index], array[index + offset]] = [array[index + offset], array[index]];
  }

  async function build(action, id) {
    if (action === 'link-ingredient') {
      const box = $('[data-step-field="' + id + '"]');
      const select = $('[data-ingredient-select="' + id + '"]');
      if (!box || !select?.value) return;
      box.setRangeText('[[' + select.value + ']]', box.selectionStart, box.selectionEnd, 'end');
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.focus();
      return;
    }
    const editor = state.editor;
    const save = edit(recipe => {
      switch (action) {
        case 'add-ingredient':
          if (recipe.ingredients.length >= 160) throw new Error('Recept může mít nejvýše 160 surovin.');
          recipe.ingredients.push(M.ingredient()); break;
        case 'remove-ingredient': {
          const item = recipe.ingredients.find(value => value.id === id);
          if (!item) return false;
          for (const phase of recipe.phases) for (const step of phase.steps) {
            step.text = step.text.replace(new RegExp('\\[\\[' + id + '(?::[^\\]]+)?\\]\\]', 'g'), () => item.name || 'surovina');
          }
          recipe.ingredients = recipe.ingredients.filter(item => item.id !== id);
          break;
        }
        case 'add-phase':
          if (recipe.phases.length >= 30) throw new Error('Recept může mít nejvýše 30 fází.');
          recipe.phases.push({ id: M.id(), title: '', steps: [{ id: M.id(), text: '' }] }); break;
        case 'remove-phase': recipe.phases = recipe.phases.filter(phase => phase.id !== id); break;
        case 'phase-up': case 'phase-down':
          move(recipe.phases, recipe.phases.findIndex(phase => phase.id === id), action === 'phase-up' ? -1 : 1); break;
        case 'add-step': {
          const phase = recipe.phases.find(phase => phase.id === id);
          if (phase.steps.length >= 120) throw new Error('Fáze může mít nejvýše 120 kroků.');
          phase.steps.push({ id: M.id(), text: '' });
          break;
        }
        case 'step-up': case 'step-down': case 'remove-step': {
          const phase = recipe.phases.find(phase => phase.steps.some(step => step.id === id));
          if (!phase) return false;
          if (action === 'remove-step') phase.steps = phase.steps.filter(step => step.id !== id);
          else move(phase.steps, phase.steps.findIndex(step => step.id === id), action === 'step-up' ? -1 : 1);
          break;
        }
        case 'clear-warnings': recipe.warnings = []; break;
        default: return false;
      }
    }, true);
    if (state.editor !== editor && action === 'add-ingredient') all('[data-ingredient-field="name"]').at(-1)?.focus();
    if (state.editor !== editor && action === 'add-phase') all('[data-phase]').at(-1)?.focus();
    if (state.editor !== editor && action === 'add-step') {
      const phase = state.editor.phases.find(phase => phase.id === id);
      $('[data-step-field="' + phase.steps.at(-1).id + '"]')?.focus();
    }
    await save;
  }

  async function entryAction(action, id) {
    if (state.entering) return;
    if (action === 'entry-select' || action === 'entry-local-copy') {
      const profile = state.profiles.find(item => item.id === id);
      if (!profile) return;
      if (profile.cloud && action !== 'entry-local-copy') return securePage('auth', { url: profile.cloud, profile });
      return openEntry('unlock', profile);
    }
    if (action === 'entry-online-login') return securePage('auth');
    if (action === 'entry-open-online') return openEntry('online');
    if (action === 'entry-register') return openEntry('register');
    if (action === 'entry-local-menu') return openEntry();
    if (action === 'entry-demo') {
      closeDialog();
      return useStore();
    }
    if (action === 'entry-login' && state.profiles.length === 1 && !(state.profiles[0].cloud && state.profiles[0].secret)) return entryAction('entry-select', state.profiles[0].id);
    return openEntry(action.slice(6));
  }

  function togglePassword(button) {
    const field = document.getElementById(button.getAttribute('aria-controls'));
    if (!field) return;
    const display = field.type === 'password';
    field.type = display ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(display));
    button.textContent = display ? 'Skrýt' : 'Ukázat';
  }

  function openShare() {
    const link = new URL(siteAddress());
    if (state.api.url !== state.configured) link.hash = new URLSearchParams({ kucharka: state.api.url }).toString();
    showDialog('share', A.share(link.href));
  }

  async function copyLink() {
    const field = $('#shareUrl');
    try {
      await navigator.clipboard.writeText(field.value);
      status('Odkaz je zkopírovaný.');
    } catch {
      field.focus();
      field.select();
      status('Odkaz je označený. Zkopíruj ho a otevři na druhém zařízení.');
    }
  }

  const builderActions = new Set(['link-ingredient', 'add-ingredient', 'remove-ingredient', 'add-phase', 'remove-phase', 'phase-up', 'phase-down', 'add-step', 'step-up', 'step-down', 'remove-step', 'clear-warnings']);
  async function click(event) {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const { action, id, key } = button.dataset;
    if (action.startsWith('entry-')) return entryAction(action, id);
    if (action === 'password-toggle') return togglePassword(button);
    if (!state.store) return;
    if (phone && action.startsWith('phone-')) return phone.action(action.slice(6), id, button);
    if (builderActions.has(action)) return build(action, id);
    switch (action) {
      case 'home': goLibrary(true); break;
      case 'nav': toggleNav(!$('.shell').classList.contains('nav-open')); break;
      case 'filter-category': case 'filter-tag':
        state.filter.category = action === 'filter-category' ? id : '';
        state.filter.tag = action === 'filter-tag' ? id : '';
        goLibrary(); break;
      case 'open': {
        const store = state.store;
        if (store.download && !store.isLocal(id)) {
          button.disabled = true;
          toast('Stahuji recept…');
          try { await store.download(id); }
          finally { button.disabled = false; $('#toast').hidden = true; }
        }
        if (state.store === store) goRecipe(id);
        break;
      }
      case 'edit': goRecipe(state.id, true); break;
      case 'view': goRecipe(state.id); break;
      case 'new': await newRecipe(); break;
      case 'settings': await openSettings(); break;
      case 'connect': showDialog('connect', A.connect(state.profile?.cloud || state.configured)); break;
      case 'prepare-code': await prepareCode(); break;
      case 'share-link': openShare(); break;
      case 'copy-link': await copyLink(); break;
      case 'cloud-relogin': await securePage('auth'); break;
      case 'cloud-password': await securePage('password'); break;
      case 'local-password': showDialog('local-password', A.changePassword()); break;
      case 'backup': await backupBook(); break;
      case 'restore': openRestore(); break;
      case 'groq-settings': await securePage('groq'); break;
      case 'logout': await leave(); break;
      case 'organize': organize(false); break;
      case 'remove-category': await removeCategory(id); break;
      case 'remove-tag': await removeTag(id); break;
      case 'import': openImport(); break;
      case 'export': openExport(); break;
      case 'note': openNotes(id); break;
      case 'delete-note':
        if (confirm('Smazat tuto poznámku?')) {
          await changeRecipe(recipe => { recipe.notes = recipe.notes.filter(note => note.id !== state.noteId); });
          closeDialog();
        }
        break;
      case 'recipe-tags': openTags(); break;
      case 'media': await mediaDialog(); break;
      case 'media-select': await chooseMedia(id); break;
      case 'play-media': await playMedia(id, button); break;
      case 'detach-media': await changeRecipe(recipe => { recipe.media = recipe.media.filter(item => item.id !== id); }); break;
      case 'reset-progress':
        state.progress = M.progress({ servings: state.progress?.servings });
        refreshCooking(true);
        await state.store.set('c:' + state.id, state.progress); break;
      case 'delete-recipe':
        if (confirm('Smazat tento recept včetně jeho poznámek?')) {
          const value = current();
          await state.store.setMany([['r:' + state.id, null, JSON.stringify(value)], ['c:' + state.id, null]]);
          goLibrary();
        }
        break;
      case 'status': openStatus(); break;
      case 'sync-now': state.store.schedule(0, true); break;
      case 'conflict-local': case 'conflict-server': await state.store.resolve(key, action === 'conflict-local'); break;
      case 'close-dialog': closeDialog(); break;
      case 'copy-local': await copyLocal(); break;
    }
  }

  async function input(event) {
    const node = event.target;
    if (!state.store || !(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement)) return;
    if (node.id === 'query') {
      state.filter.query = node.value;
      renderCollection();
    } else if (node.id === 'bookTitle') {
      await saveBook(book => { book.title = node.value.trim() || 'Moje kuchařka'; });
    } else if (node.id === 'importText') {
      state.importText = node.value;
    } else if (node.id === 'noteText') {
      const value = node.value;
      await changeRecipe(recipe => {
        const note = recipe.notes.find(item => item.id === state.noteId);
        if (note) note.text = value;
        else if (value.trim()) recipe.notes.push({ id: state.noteId, text: value, date: Date.now() });
        else return false;
      });
    } else if (node.id === 'servingSlider' || node.id === 'servingNumber') {
      if (node.value && node.validity.valid && Number.isInteger(Number(node.value))) await cookProgress('servings', Number(node.value));
    } else if (state.editor) {
      if (node.dataset.field && node.tagName !== 'SELECT') {
        const field = node.dataset.field;
        if (node.type === 'number' && node.value && !node.validity.valid) return;
        await edit(recipe => { recipe[field] = node.type === 'number' ? (node.value ? Number(node.value) : null) : node.value; });
      } else if (node.dataset.ingredientField) {
        const field = node.dataset.ingredientField;
        const amount = field === 'amount' ? M.parseAmount(node.value) : null;
        node.setAttribute('aria-invalid', String(field === 'amount' && !amount));
        if (field === 'amount' && !amount) return;
        await edit(recipe => {
          const item = recipe.ingredients.find(item => item.id === node.dataset.id);
          if (field === 'amount') Object.assign(item, amount);
          else item[field] = node.value;
        });
        if (state.editor) {
          for (const step of state.editor.phases.flatMap(phase => phase.steps)) {
            const preview = $('[data-step-preview="' + step.id + '"]');
            if (preview) preview.textContent = M.stepText(step.text, state.editor.ingredients);
          }
        }
      } else if (node.dataset.phase) {
        await edit(recipe => { recipe.phases.find(phase => phase.id === node.dataset.phase).title = node.value; });
      } else if (node.dataset.stepField) {
        const id = node.dataset.stepField;
        const value = M.savedText(node.value, state.editor.ingredients);
        $('[data-step-preview="' + id + '"]').textContent = M.stepText(value, state.editor.ingredients);
        await edit(recipe => { recipe.phases.flatMap(phase => phase.steps).find(step => step.id === id).text = value; });
      }
    }
  }

  async function change(event) {
    const node = event.target;
    if (!state.store) return;
    if (node.id === 'searchMode' || node.id === 'sort') {
      state.filter[node.id === 'sort' ? 'sort' : 'mode'] = node.value;
      renderCollection();
    } else if (node.dataset.progress) {
      const key = node.dataset.progress, id = node.dataset.id;
      const previous = state.progress[key];
      const next = node.checked ? [...new Set([...previous, id])] : previous.filter(value => value !== id);
      await cookProgress(key, next);
    } else if (node.dataset.field === 'category' && state.editor) {
      await edit(recipe => { recipe.category = node.value; });
    } else if (node.hasAttribute('data-recipe-tag')) {
      await changeRecipe(recipe => { recipe.tags = node.checked ? [...new Set([...recipe.tags, node.value])] : recipe.tags.filter(id => id !== node.value); });
    } else if (node.id === 'importFile') {
      const file = node.files[0];
      if (!file) return;
      if (file.size > 160000 || !/\.(txt|md|csv|json|rtf|html?|xml|text)$/i.test(file.name) && !file.type.startsWith('text/')) throw new Error('Vyber textový soubor. Z dokumentu nebo PDF zkopíruj text do pole.');
      let text = await file.text();
      if (/\x00/.test(text)) throw new Error('Soubor se nepodařilo přečíst jako text.');
      if (text.length > 40000) throw new Error('Soubor přesahuje 40 000 znaků.');
      if (/\.html?$/i.test(file.name)) {
        const parsed = new DOMParser().parseFromString(text, 'text/html');
        for (const element of all('script,style', parsed)) element.remove();
        text = parsed.body.innerText || parsed.body.textContent;
      }
      state.importText = text;
      if ($('#importText')) $('#importText').value = text;
    } else if (node.dataset.categoryName) {
      const name = node.value.trim();
      if (!name) { node.value = book().categories.find(item => item.id === node.dataset.categoryName).name; return; }
      await saveBook(book => { book.categories.find(item => item.id === node.dataset.categoryName).name = name; });
      organize();
    } else if (node.dataset.categoryParent) {
      await saveBook(book => {
        const entry = book.categories.find(item => item.id === node.dataset.categoryParent);
        if (!entry || M.inCategory(book.categories, node.value, entry.id)) return false;
        entry.parent = node.value;
      });
      organize();
    } else if (node.dataset.tagField) {
      const field = node.dataset.tagField;
      await saveBook(book => {
        const item = book.tags.find(item => item.id === node.dataset.id);
        if (!item) return false;
        if (field === 'name' && !node.value.trim()) { node.value = item.name; return false; }
        item[field] = node.value.trim();
      });
      if (state.mode === 'edit') renderPage();
    }
  }

  async function submit(event) {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const fields = new FormData(form);
    const name = fields.get('name')?.trim?.() || '';
    switch (form.dataset.form) {
      case 'local-create': case 'local-unlock':
        await submitLocal(form, fields, name);
        break;
      case 'cloud-link': {
        const url = linkEndpoint(fields.get('endpoint'));
        if (!url) throw new Error('Vlož odkaz, který sis zkopíroval z nastavení své kuchařky nebo od Googlu.');
        await securePage('auth', { url, transfer: fields.has('transfer') });
        break;
      }
      case 'local-password': {
        state.profile = await P.changePassword(state.profile, fields.get('old'), fields.get('password'), fields.get('repeat'));
        closeDialog();
        toast('Nové heslo bylo uložené.');
        break;
      }
      case 'restore': await restoreBook(form.elements.file.files[0]); break;
      case 'import': await importRecipe(form); break;
      case 'export': await exportBook(form); break;
      case 'media-upload': await uploadMedia(form); break;
      case 'media-link': await chooseMedia(driveId(fields.get('link'))); break;
      case 'category':
        if (!name) return;
        await saveBook(book => {
          if (book.categories.length >= 100) throw new Error('Kuchařka může mít nejvýše 100 složek.');
          book.categories.push({ id: M.id(), name, parent: fields.get('parent') || '' });
        });
        organize(true, 'category');
        break;
      case 'tag':
        if (!name) return;
        await saveBook(book => {
          if (book.tags.length >= 100) throw new Error('Kuchařka může mít nejvýše 100 štítků.');
          book.tags.push({ id: M.id(), name, icon: (fields.get('icon') || '').trim(), color: fields.get('color') });
        });
        organize(true, 'tag');
        break;
    }
  }

  async function submitLocal(form, fields, name) {
    if (state.entering) return;
    const submit = $('button[type="submit"]', form);
    submit.disabled = true;
    state.entering = true;
    status('');
    try {
      const access = form.dataset.form === 'local-create'
        ? await P.create(name, fields.get('password'), fields.get('repeat'))
        : await P.signIn(state.profiles.find(item => item.id === form.dataset.id), fields.get('password'));
      sessionStorage.removeItem(sessionKey);
      sessionStorage.removeItem(linkKey);
      state.suggested = '';
      state.session = null;
      if (D) await D.persist({ local: { id: access.profile.id, raw: access.raw } });
      await useStore(null, access.profile, access.raw);
      toast('Kuchařka je otevřená.');
    } finally {
      state.entering = false;
      submit.disabled = false;
    }
  }

  async function installSession(session, connected, remembered) {
    state.endpoint = session.url;
    state.session = session;
    const api = new S.Connection(session.url);
    api.token = session.token;
    api.accountId = /^(legacy|[a-f0-9]{32})$/.test(session.accountId || '') ? session.accountId : 'legacy';
    const profile = await P.link(session.url, session.display, session.profile, api.accountId);
    session.profile = profile.id;
    sessionStorage.removeItem(linkKey);
    state.suggested = '';
    if (D) {
      D.attach(api, session, () => state.session === session);
      await D.persist({ session });
    } else sessionStorage.setItem(sessionKey, JSON.stringify(session));
    localStorage.setItem(configKey, JSON.stringify({ endpoint: session.url }));
    closeDialog();
    await useStore(api, profile);
    if (connected?.transfer && remembered?.id === connected.profile) {
      try {
        await state.store.pull();
        const source = await P.reader(remembered.raw)(P.scope(remembered.id));
        const count = await mergeIntoBook(source.items);
        toast(count ? 'Místní recepty byly přidány do fronty pro Google Disk.' : 'Kuchařka je propojená s Google Diskem.');
      } catch {
        toast('Google Disk je připojený. Místní recepty můžeš přenést přes Další nastavení.');
      }
    } else if (connected) toast('Přihlášeno do kuchařky.');
  }

  async function start() {
    let device = {}, vaultProblem = '';
    if (D) {
      phone.init({ state, book, recipes, current, showDialog, closeDialog, toast, fail, goLibrary, goRecipe,
        renderCollection, toggleNav, openSettings, openEntry, openStatus });
      try {
        device = await D.restore();
        if (device.local) P.remember(device.local.id, device.local.raw);
      } catch {
        vaultProblem = 'Android nemohl obnovit uložené přihlášení. Přihlas se znovu.';
      }
    }
    const pref = readStorage(localStorage, configKey);
    state.configured = location.protocol === 'file:' ? '' : S.endpoint(window.COOKBOOK_CONFIG?.endpoint || '');
    state.endpoint = state.configured || S.endpoint(pref?.endpoint || '');
    const pending = readStorage(sessionStorage, grantKey);
    const remembered = P.remembered();
    state.legacy = (await S.ledger(localScope)).initialized;
    state.profiles = await P.rows();
    let session = D ? device.session : readStorage(sessionStorage, sessionKey);
    const hash = new URLSearchParams(location.hash.slice(1));
    const grant = hash.get('auth');
    const incomingLink = S.endpoint(hash.get('kucharka') || '');
    if (incomingLink) sessionStorage.setItem(linkKey, incomingLink);
    state.suggested = state.configured || incomingLink || S.endpoint(sessionStorage.getItem(linkKey) || '');
    if (grant || incomingLink) history.replaceState(null, '', location.pathname + location.search);
    let problem = vaultProblem, connected;
    if (grant) {
      try {
        if (!S.endpoint(pending?.url || '') || !/^[a-f0-9]{64}$/.test(grant)) throw new Error('Přihlášení otevři ze stejné karty kuchařky.');
        const api = new S.Connection(pending.url);
        try {
          const result = await api.request('exchange', { code: grant, verifier: pending.verifier });
          session = { ...result, url: api.url, profile: pending.profile };
          connected = pending;
          if (pending.activated) localStorage.removeItem(setupKey);
        } finally { api.closeRelay(); }
      } catch (error) { problem = error.message; }
      sessionStorage.removeItem(grantKey);
    }
    if (S.endpoint(session?.url || '') && (D || session.expires > Date.now()) && session.token && (connected || D || !state.suggested || session.url === state.suggested)) {
      await installSession(session, connected, remembered);
    } else {
      sessionStorage.removeItem(sessionKey);
      const profile = state.profiles.find(item => item.id === remembered?.id);
      if (profile?.secret && remembered?.raw && !incomingLink) await useStore(null, profile, remembered.raw);
      else {
        if (!state.endpoint && session?.url) state.endpoint = S.endpoint(session.url);
        await openEntry(state.configured || state.suggested || state.endpoint ? 'online' : 'start');
      }
    }
    if (problem) status(problem);
  }

  document.addEventListener('click', event => click(event).catch(fail));
  document.addEventListener('input', event => input(event).catch(fail));
  document.addEventListener('change', event => change(event).catch(fail));
  document.addEventListener('submit', event => submit(event).catch(fail));
  $('#dialog').addEventListener('close', event => {
    if (event.currentTarget.open) return;
    if (state.dialog === 'credentials') stopCredentials();
    event.currentTarget.replaceChildren();
    state.dialog = '';
    if (state.mode === 'edit') renderPage();
  });
  start().catch(error => {
    $('#entryStage').innerHTML = '<div class="empty"><h2>Kuchařka se nepodařila otevřít</h2><p>' + E(error.message) + '</p></div>';
  });
})();
