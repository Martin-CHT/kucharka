(() => {
  'use strict';
  const M = window.CookModel, S = window.CookSync, V = window.CookViews, E = M.escape;
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const configKey = 'moje-kucharka.config.v1';
  const sessionKey = 'moje-kucharka.session.v1';
  const grantKey = 'moje-kucharka.grant.v1';
  const localScope = 'místní';
  const defaultFilter = () => ({ category: '', tag: '', query: '', mode: 'all', sort: 'recent' });
  const state = {
    endpoint: '', session: null, api: null, store: null, mode: 'library', id: '', editor: null, filter: defaultFilter(),
    dialog: '', media: new Map(), objectUrls: new Set(), mediaQueue: [], activeMedia: 0, progress: null, renderedRecipe: '',
    setup: null, importText: '', busy: false
  };
  const labels = {
    local: 'Místní kuchařka', idle: 'Připojuji', pending: 'Čeká na odeslání', saving: 'Ukládám do Googlu',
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
    const node = $('#dialogStatus');
    if (node) node.textContent = message;
    else if (message) toast(message);
  }

  function fail(error) {
    if (error?.code === 'AUTH' && state.api) {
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
    if (state.dialog === 'sync') openStatus();
  }

  function renderNav(items = recipes(), settings = book()) {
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
    if (focus) main.focus({ preventScroll: true });
  }

  async function useStore(api = null) {
    if (state.store) state.store.close();
    if (state.api && state.api !== api) state.api.closeRelay();
    for (const url of state.objectUrls) URL.revokeObjectURL(url);
    state.media.clear();
    state.objectUrls.clear();
    if (api !== state.api) state.setup = null;
    state.api = api;
    state.mode = 'library';
    state.id = '';
    state.editor = null;
    state.filter = defaultFilter();
    const store = new S.Store(api ? 'google:' + api.url : localScope, api);
    state.store = store;
    store.addEventListener('change', () => { if (state.store === store) onStoreChange(); });
    store.addEventListener('status', () => { if (state.store === store) renderStatus(); });
    await store.init(api ? null : M.demo());
    renderNav();
    renderPage();
    renderStatus();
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
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    state.dialog = '';
  }

  function groqText() {
    return state.setup ? state.setup.groq ? 'Groq připojený · ' + state.setup.model : 'API klíč ještě není nastavený.' : '';
  }

  async function openSettings() {
    const display = state.store?.authExpired ? '' : state.session?.display;
    showDialog('settings', V.settings(book(), { url: state.endpoint, display, groqText: groqText() }));
    if (state.api && display) {
      try {
        const api = state.api;
        const setup = await api.request('settings');
        if (state.api === api) state.setup = setup;
        if (state.dialog === 'settings') $('#groqState').textContent = groqText();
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

  async function applyEndpoint(value) {
    const url = S.endpoint(value);
    if (!url) throw new Error('Zadej adresu nasazeného Google Apps Scriptu končící /exec.');
    if (state.endpoint === url) return url;
    localStorage.setItem(configKey, JSON.stringify({ endpoint: url }));
    state.endpoint = url;
    if (state.session && state.session.url !== url) {
      const previous = state.api;
      sessionStorage.removeItem(sessionKey);
      state.session = null;
      await useStore();
      previous?.request('logout').catch(() => {});
    }
    return url;
  }

  async function testConnection() {
    const input = $('[name="endpoint"]');
    const url = S.endpoint(input?.value || state.endpoint);
    if (!url) throw new Error('Zadej platnou adresu /exec.');
    status('Ověřuji spojení…');
    const api = state.api?.url === url ? state.api : new S.Connection(url);
    try {
      const data = await api.open();
      status('Server odpovídá. Adresa kuchařky v Apps Scriptu je ' + data.site);
    } finally {
      if (api !== state.api) api.closeRelay();
    }
  }

  async function securePage(mode) {
    const input = $('[name="endpoint"]');
    const url = await applyEndpoint(input?.value || state.endpoint);
    status('Ověřuji odkaz před otevřením formuláře…');
    const api = state.api?.url === url ? state.api : new S.Connection(url);
    let info;
    try { info = await api.open(); }
    finally { if (api !== state.api) api.closeRelay(); }
    if (new URL(info.site).origin !== location.origin) throw new Error('V Google Apps Scriptu nastav COOKBOOK_SITE_URL na adresu, na které je otevřená tato kuchařka.');
    const { verifier, challenge } = await S.newChallenge();
    sessionStorage.setItem(grantKey, JSON.stringify({ verifier, url }));
    location.assign(`${url}?view=${mode}&challenge=${challenge}`);
  }

  async function leave() {
    const api = state.api, scope = state.store.scope;
    const pending = state.store.pending;
    sessionStorage.removeItem(sessionKey);
    state.session = null;
    state.setup = null;
    closeDialog();
    await useStore();
    if (api) {
      api.request('logout').catch(() => {}).finally(() => api.closeRelay());
      if (!pending) {
        await S.ledger(scope, data => {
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
          const value = await api.request('media-read', { id }, 90000);
          if (state.api !== api) throw new Error('Připojení se mezitím změnilo.');
          if (!M.mediaKind(value.mime)) throw new Error('Tento typ souboru zde nelze přehrát.');
          const url = URL.createObjectURL(S.blob(value));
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

  async function copyLocal() {
    const source = await S.ledger(localScope);
    const incoming = Object.entries(source.items).filter(([key, item]) => key.startsWith('r:') && item.value && !state.store.get(key));
    if (!incoming.length) { toast('Žádné nové místní recepty k přenosu.'); return; }
    const label = V.recipeCount(incoming.length);
    if (!confirm('Přenést do Googlu ' + label + ' z místní kuchařky, včetně místních ukázek?')) return;
    const local = M.book(source.items.book?.value || {});
    const settings = book();
    const merge = (a, b) => [...a, ...b.filter(item => !a.some(existing => existing.id === item.id))];
    settings.categories = merge(settings.categories, local.categories);
    settings.tags = merge(settings.tags, local.tags);
    await state.store.setMany([['book', settings], ...incoming.map(([key, item]) => [key, item.value])]);
    closeDialog();
    toast('Přenos receptů byl přidán do fronty.');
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
    await edit(recipe => {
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
    if (state.editor === editor) return;
    if (action === 'add-ingredient') all('[data-ingredient-field="name"]').at(-1)?.focus();
    if (action === 'add-phase') all('[data-phase]').at(-1)?.focus();
    if (action === 'add-step') {
      const phase = state.editor.phases.find(phase => phase.id === id);
      $('[data-step-field="' + phase.steps.at(-1).id + '"]')?.focus();
    }
  }

  async function revealCode(file) {
    if (!['Code.gs', 'Kdf.gs', 'Secure.html', 'Relay.html'].includes(file)) return;
    const pre = $('#codePreview');
    const copy = $('#copyCode');
    if (location.protocol === 'file:') {
      status('V místním režimu otevři soubor přes odkaz s jeho názvem nebo přímo ze složky gas.');
      return;
    }
    pre.hidden = false;
    pre.textContent = 'Načítám ' + file + '…';
    copy.hidden = true;
    const response = await fetch('gas/' + file);
    if (!response.ok) throw new Error('Kód je také v rozbalené složce gas.');
    pre.textContent = await response.text();
    copy.hidden = false;
    pre.focus();
  }

  const builderActions = new Set(['link-ingredient', 'add-ingredient', 'remove-ingredient', 'add-phase', 'remove-phase', 'phase-up', 'phase-down', 'add-step', 'step-up', 'step-down', 'remove-step', 'clear-warnings']);
  async function click(event) {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled || !state.store) return;
    const { action, id, key, file } = button.dataset;
    if (builderActions.has(action)) return build(action, id);
    switch (action) {
      case 'home': goLibrary(true); break;
      case 'nav': toggleNav(!$('.shell').classList.contains('nav-open')); break;
      case 'filter-category': case 'filter-tag':
        state.filter.category = action === 'filter-category' ? id : '';
        state.filter.tag = action === 'filter-tag' ? id : '';
        goLibrary(); break;
      case 'open': goRecipe(id); break;
      case 'edit': goRecipe(state.id, true); break;
      case 'view': goRecipe(state.id); break;
      case 'new': await newRecipe(); break;
      case 'settings': await openSettings(); break;
      case 'test-connection': await testConnection(); break;
      case 'login': await securePage('auth'); break;
      case 'groq-settings': await securePage('groq'); break;
      case 'logout': await leave(); break;
      case 'code': await revealCode(file); break;
      case 'copy-code':
        await navigator.clipboard.writeText($('#codePreview').textContent);
        toast('Kód byl zkopírován.'); break;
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
      case 'connection': {
        const previous = state.endpoint;
        await applyEndpoint(fields.get('endpoint'));
        if (previous !== state.endpoint) await openSettings();
        status('Adresa je uložená v tomto prohlížeči. Teď se můžeš přihlásit.');
        break;
      }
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

  async function start() {
    const pref = readStorage(localStorage, configKey);
    state.endpoint = S.endpoint(pref?.endpoint || '');
    const pending = readStorage(sessionStorage, grantKey);
    let session = readStorage(sessionStorage, sessionKey);
    const grant = new URLSearchParams(location.hash.slice(1)).get('auth');
    let loginError;
    if (grant) {
      history.replaceState(null, '', location.pathname + location.search);
      try {
        if (!pending || pending.url !== state.endpoint || !/^[a-f0-9]{64}$/.test(grant)) throw new Error('Přihlášení otevři ze stejné karty kuchařky.');
        const api = new S.Connection(state.endpoint);
        try {
          session = { ...await api.request('exchange', { code: grant, verifier: pending.verifier }), url: state.endpoint };
          sessionStorage.setItem(sessionKey, JSON.stringify(session));
        } finally { api.closeRelay(); }
      } catch (error) { loginError = error; }
      sessionStorage.removeItem(grantKey);
    }
    if (session?.url === state.endpoint && session.expires > Date.now() && session.token) {
      state.session = session;
      const api = new S.Connection(state.endpoint);
      api.token = session.token;
      await useStore(api);
    } else {
      sessionStorage.removeItem(sessionKey);
      await useStore();
    }
    if (grant && !loginError) toast('Přihlášeno do kuchařky.');
    if (loginError) toast(loginError.message);
  }

  document.addEventListener('click', event => click(event).catch(fail));
  document.addEventListener('input', event => input(event).catch(fail));
  document.addEventListener('change', event => change(event).catch(fail));
  document.addEventListener('submit', event => submit(event).catch(fail));
  $('#dialog').addEventListener('close', event => {
    if (event.currentTarget.open) return;
    event.currentTarget.replaceChildren();
    state.dialog = '';
    if (state.mode === 'edit') renderPage();
  });
  start().catch(error => {
    $('#main').innerHTML = '<div class="empty"><h2>Kuchařka se nepodařila otevřít</h2><p>' + E(error.message) + '</p></div>';
  });
})();
