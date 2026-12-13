(() => {
  'use strict';
  const M = window.CookModel, D = window.CookDevice, V = window.CookViews, E = M.escape;
  const $ = selector => document.querySelector(selector);
  const icons = {
    library: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
    favorites: 'M12 21 3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z',
    downloads: 'M12 3V15M7 10L12 15L17 10M4 16V20H20V16',
    shopping: 'M3 5H5L7 16H19L21 8H6M9 20H9.2M17 20H17.2M12 3V7M10 5H14',
    check: 'M5 12 10 17 20 7',
    timer: 'M12 5A8 8 0 1 0 12.01 5M10 2H14M12 9V13L15 15M18 7L20 5',
    share: 'M4 12L19 4 14 20 10 14 4 12ZM10 14L19 4',
    screen: 'M12 7A5 5 0 1 0 12.01 7M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6 6M18 18L19 19M5 19L6 18M18 6L19 5'
  };
  const icon = key => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
    stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  const button = (action, label, style = 'secondary', data = '') => V.button('phone-' + action, label, style, data);
  let app, state, awake = false;
  const tab = () => state.filter.tab || 'library';
  const prefs = () => state.store.data.phone || {};
  const favorites = () => prefs().favorites || [];
  const shopping = () => prefs().shopping || [];
  const change = fn => state.store.update(data => fn(data.phone ??= {}));
  const local = id => !state.api || state.store.isLocal(id);
  const isFavorite = id => favorites().includes(id);

  function init(context) {
    app = context;
    state = app.state;
    const tabs = [['library', 'Recepty'], ['favorites', 'Oblíbené'], ['downloads', 'Stažené'], ['shopping', 'Nákup']];
    $('.shell').insertAdjacentHTML('beforeend', `<nav id="phoneTabs" aria-label="Kuchařka">
      ${tabs.map(([id, name]) => button(id, icon(id) + '<span>' + name + '</span>', 'plain', `data-tab="${id}"`)).join('')}</nav>`);
    $('.toolbar [data-action="import"]').textContent = 'Import';
    document.addEventListener('change', event => {
      const field = event.target;
      if (field.id === 'allRecipes') {
        for (const box of document.querySelectorAll('[data-pin]')) {
          box.disabled = field.checked || state.store.locked(box.value);
          box.checked = field.checked || state.store.locked(box.value) || box.dataset.chosen === 'yes';
        }
      }
      if (field.hasAttribute('data-pin')) field.dataset.chosen = field.checked ? 'yes' : 'no';
      if (field.dataset.purchase) {
        const id = field.dataset.purchase, checked = field.checked;
        change(data => {
          const item = data.shopping?.find(row => row.id === id);
          if (item) item.checked = checked;
        }).catch(app.fail);
      }
    });
    document.addEventListener('input', event => {
      if (event.target.id !== 'findRecipe') return;
      const query = M.normalized(event.target.value.trim());
      for (const label of document.querySelectorAll('.pin-list label')) {
        label.hidden = !M.normalized(label.textContent).includes(query);
      }
    });
    document.addEventListener('keydown', event => {
      if (event.target.id === 'purchaseText' && event.key === 'Enter') {
        event.preventDefault();
        action('add').catch(app.fail);
      }
    });
  }

  function matches(recipe) {
    return tab() === 'favorites' ? isFavorite(recipe.id) : tab() !== 'downloads' || local(recipe.id);
  }

  function status() {
    if (!state?.store) return;
    const store = state.store;
    const date = store.data.lastPull;
    const stamp = date ? new Date(date).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' }) : '';
    const count = app.recipes().filter(row => local(row.id)).length;
    const text = state.api ? `V telefonu ${count} z ${app.recipes().length}` : state.profile ? 'Uloženo v telefonu' : 'Ukázkové recepty';
    for (const node of document.querySelectorAll('.phone-count')) node.textContent = text;
    if ($('#lastPull')) $('#lastPull').textContent = [
      stamp ? 'Poslední synchronizace ' + stamp : 'Čekám na první synchronizaci.',
      store.pending ? 'Čeká na odeslání · ' + store.pending : '', store.mediaStatus || ''
    ].filter(Boolean).join('\n');
    if (store.authExpired && state.session?.device && !store.forgetting) {
      store.forgetting = true;
      D.clear().catch(app.fail);
    }
    if ($('#phoneTabs')) for (const node of document.querySelectorAll('[data-tab]')) {
      node.setAttribute('aria-pressed', String(node.dataset.tab === tab()));
    }
  }

  function settings() {
    const section = $('#dialog .settings-section:nth-of-type(3)');
    if (!section) return;
    const saved = state.session?.device;
    const text = state.store.authExpired ? 'Pro obnovení synchronizace se přihlas znovu.' : state.api ? (saved ? 'Přihlášení na tomto telefonu se obnovuje automaticky.' :
      'Starší Google Apps Script vydává přístup na 12 hodin. Po aktualizaci skriptu se přihlas znovu.') :
      'Recepty jsou uložené v tomto telefonu.';
    section.querySelector('p').textContent = text;
    section.insertAdjacentHTML('beforeend', `<p class="phone-count"></p>` +
      (state.api ? button('manage', 'Spravovat stahování') + '<p id="lastPull" class="hint"></p>' : ''));
    status();
  }

  function collection(node) {
    node.querySelector('.hero')?.remove();
    $('#query').placeholder = 'Hledat recept nebo surovinu';
    const options = $('#searchMode').options;
    ['Vše', 'Názvy', 'Suroviny'].forEach((label, index) => { options[index].textContent = label; });
    const subtitle = $('.page-heading p');
    subtitle.className = 'phone-count';
    if (tab() === 'favorites' || tab() === 'downloads') {
      node.querySelector('.collection-heading h2').textContent = tab() === 'favorites' ? 'Oblíbené' : 'Stažené';
    }
    if (state.api && (tab() === 'downloads' || (tab() === 'library' && !state.filter.query))) {
      const caption = state.store.selection.all ? 'Spravovat stažené recepty' : 'Stáhnout vybrané nebo vše';
      node.insertAdjacentHTML('afterbegin', button('manage', icon('downloads') +
        `<span>${caption}</span><b aria-hidden="true">›</b>`, 'phone-banner'));
    }
    for (const link of node.querySelectorAll('.recipe-link')) {
      const id = link.dataset.id;
      const ok = local(id);
      if (!ok) {
        link.querySelector('.card-picture').innerHTML = icon('downloads');
        link.classList.add('cloud-card');
      }
      link.querySelector('.card-text').insertAdjacentHTML('beforeend',
        `<span class="phone-label">${icon(ok ? 'check' : 'downloads')}${ok ? 'V telefonu' : 'Stáhnout a otevřít'}</span>`);
      link.parentElement.insertAdjacentHTML('beforeend', star(id, true));
    }
    if (node.querySelector('.empty') && !state.filter.query && tab() !== 'library') {
      node.querySelector('.empty').innerHTML = tab() === 'favorites'
        ? '<h2>Zatím bez oblíbených</h2><p>Klepni na srdíčko u receptu.</p>'
        : '<h2>Žádné stažené recepty</h2><p>Vyber si, co si chceš uložit do telefonu.</p>';
    }
    status();
  }

  function star(id, small = false) {
    const on = isFavorite(id);
    return button('star', icon('favorites') + (small ? '' : (on ? 'Oblíbený' : 'Oblíbit')),
      small ? 'heart' : 'secondary favorite', `data-id="${E(id)}" aria-pressed="${on}" aria-label="${on ? 'Odebrat z oblíbených' : 'Přidat k oblíbeným'}"`);
  }

  function page() {
    if (state.mode !== 'detail') {
      if (awake) keepAwake(false).catch(app.fail);
    } else {
      const recipe = app.current();
      $('.detail-hero').insertAdjacentHTML('afterend', `<section class="phone-tools" aria-label="Vaření">
        ${star(recipe.id)}
        ${button('share', icon('share') + 'Sdílet')}
        ${button('timer', icon('timer') + 'Minutka')}
        ${button('screen', icon('screen') + (awake ? 'Svítí' : 'Displej'), 'secondary', `aria-pressed="${awake}" aria-label="Nechat rozsvícený displej"`)}
      </section>`);
      $('.cook-layout .panel').insertAdjacentHTML('beforeend', button('ingredients', icon('shopping') + 'Přidat na nákupní seznam', 'secondary buy'));
    }
    status();
  }

  async function keepAwake(value) {
    awake = value;
    const control = $('[data-action="phone-screen"]');
    if (control) {
      control.setAttribute('aria-pressed', String(value));
      control.innerHTML = icon('screen') + (value ? 'Svítí' : 'Displej');
    }
    await D.send('screen', value);
  }

  function manage() {
    const store = state.store;
    if (!store.selection) return;
    const { all, ids, videos } = store.selection;
    const rows = app.recipes().sort((a, b) => M.alphabet.compare(M.titleOf(a), M.titleOf(b)));
    const chosen = new Set(ids);
    app.showDialog('manage', V.dialog('Stažené recepty', `
      <div><p class="phone-count"></p><p id="lastPull" class="hint"></p></div>
      <label class="large-check"><input type="checkbox" id="allRecipes" ${all ? 'checked' : ''}>
        <strong>Stahovat vše včetně nových receptů</strong></label>
      <label class="field">Výběr receptů<input type="search" placeholder="Hledat recept…" id="findRecipe"></label>
      <div class="pin-list">${rows.map(row => {
        const hold = store.locked(row.id);
        const pin = chosen.has(row.id);
        return `<label class="large-check"><input type="checkbox" data-pin data-chosen="${pin ? 'yes' : 'no'}" value="${E(row.id)}"
          ${all || pin || hold ? 'checked' : ''} ${all || hold ? 'disabled' : ''}><span>${E(M.titleOf(row))}
          <small>${hold ? 'Čeká na odeslání' : local(row.id) ? 'V telefonu' : pin ? 'Čeká na stažení' : 'V cloudu'}</small></span></label>`;
      }).join('') || '<p class="hint">Zatím tu nejsou žádné recepty.</p>'}</div>
      <label class="large-check"><input type="checkbox" id="videos" ${videos ? 'checked' : ''}> Stáhnout i videa</label>
      <p class="hint">Fotky se stahují automaticky. Limit je 12 MiB na přílohu. Zrušením výběru odebereš jen kopii v telefonu. V cloudu recept zůstane.</p>
      ${button('apply', 'Uložit výběr a synchronizovat', 'primary large')}
      <p id="dialogStatus" role="status"></p>`));
    status();
  }

  const words = (ingredient, factor) => {
    const { measure, unit, name } = M.ingredientWords(ingredient, factor);
    return [measure, unit, name].filter(Boolean).join(' ');
  };

  function portions(recipe) {
    return recipe.servings ? (state.progress?.servings || recipe.servings) / recipe.servings : 1;
  }

  function share() {
    const recipe = app.current(), factor = portions(recipe);
    const lines = [M.titleOf(recipe), recipe.description, recipe.servings ? M.portionLabel(recipe.servings * factor) : '',
      ...recipe.ingredients.map(item => '• ' + words(item, factor) + (item.note ? ' (' + item.note + ')' : ''))];
    for (const phase of recipe.phases) {
      lines.push('\n' + (phase.title || 'Postup'));
      phase.steps.forEach((step, index) => lines.push((index + 1) + '. ' + M.stepText(step.text, recipe.ingredients, factor)));
    }
    return D.send('share', lines.filter(Boolean).join('\n'));
  }

  function basket() {
    const list = shopping();
    app.showDialog('basket', V.dialog('Nákupní seznam', `
      <div class="phone-add"><label class="field">Přidat položku<input id="purchaseText" maxlength="160" placeholder="Např. 1 l mléka"></label>
        ${button('add', 'Přidat', 'primary')}</div>
      <div class="basket-list">${list.map(item => `<label class="check-row"><input type="checkbox" data-purchase="${E(item.id)}" ${item.checked ? 'checked' : ''}>
        <span class="check-content">${E(item.text)}<small>${E(item.source)}</small></span></label>`).join('') ||
          '<p class="hint">V receptu přidej suroviny pod jejich seznamem. Množství se přepočte podle porcí.</p>'}</div>
      ${list.length ? `<div class="actions">${button('share-list', 'Sdílet seznam')}${button('clean', 'Odebrat koupené', 'plain')}</div>` : ''}
      <p class="hint">Nákupní seznam a oblíbené recepty jsou uložené pro tento profil v telefonu.</p><p id="dialogStatus" role="status"></p>`));
  }

  async function addIngredients() {
    const recipe = app.current(), factor = portions(recipe);
    const items = recipe.ingredients.filter(item => !state.progress.checkedIngredients.includes(item.id));
    if (!items.length) return app.toast('Nezbývají žádné nezaškrtnuté suroviny.');
    const source = M.titleOf(recipe);
    await change(data => {
      data.shopping ??= [];
      for (const ingredient of items) {
        const ref = recipe.id + ':' + ingredient.id;
        const text = words(ingredient, factor);
        const row = data.shopping.find(entry => entry.ref === ref);
        if (row) Object.assign(row, { checked: false, text, source });
        else data.shopping.push({ id: M.id(), ref, checked: false, text, source });
      }
    });
    basket();
  }

  async function action(name, id, control) {
    if (['library', 'favorites', 'downloads'].includes(name)) {
      app.goLibrary(true);
      state.filter.tab = name;
      app.renderCollection();
      return;
    }
    switch (name) {
      case 'manage': return manage();
      case 'apply': {
        const ids = [...document.querySelectorAll('[data-pin]:checked')].map(box => box.value);
        const all = $('#allRecipes').checked, videos = $('#videos').checked;
        if (state.mode !== 'library') app.goLibrary(true);
        await state.store.select(all, ids, videos);
        app.closeDialog();
        app.toast(navigator.onLine ? 'Výběr uložen.' : 'Výběr uložen. Stahování začne po připojení.');
        return;
      }
      case 'star':
        await change(data => {
          const list = new Set(data.favorites || []);
          if (!list.delete(id)) list.add(id);
          data.favorites = [...list];
        });
        if (control.isConnected) control.outerHTML = star(id);
        return;
      case 'screen':
        await keepAwake(!awake);
        app.toast(awake ? 'Displej zůstane při vaření rozsvícený.' : 'Displej se bude vypínat jako obvykle.');
        return;
      case 'share': return share();
      case 'timer':
        return app.showDialog('timer', V.dialog('Minutka', `<label class="field">Počet minut<input type="number" id="minutes" min="1" max="1440"
          inputmode="numeric" value="${Math.min(1440, app.current().cook || 10)}"></label>${button('start', 'Otevřít v Hodinách', 'primary')}<p id="dialogStatus"></p>`));
      case 'start': {
        const minutes = Number($('#minutes').value);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('Zadej 1 až 1 440 minut.');
        await D.send('timer', minutes * 60, M.titleOf(app.current()));
        return app.closeDialog();
      }
      case 'shopping': return basket();
      case 'ingredients': return addIngredients();
      case 'clean':
        await change(data => { data.shopping = data.shopping.filter(item => !item.checked); });
        return basket();
      case 'share-list':
        return D.send('share', ['Nákupní seznam', ...shopping().filter(item => !item.checked).map(item => '• ' + item.text)].join('\n'));
      case 'add': {
        const text = $('#purchaseText').value.trim();
        if (!text) return;
        await change(data => { (data.shopping ??= []).push({ id: M.id(), text, source: '', checked: false }); });
        basket();
        $('#purchaseText').focus();
        return;
      }
    }
  }

  function back() {
    if (state?.dialog) app.closeDialog();
    else if ($('.shell.nav-open')) app.toggleNav(false);
    else if (state?.mode === 'edit') app.goRecipe(state.id);
    else if (state?.mode === 'detail') app.goLibrary();
    else if (state?.store && (tab() !== 'library' || state.filter.query || state.filter.category || state.filter.tag)) app.goLibrary(true);
    else if (state && !state.store && state.entry !== 'online') app.openEntry('online').catch(app.fail);
    else return false;
    return true;
  }

  function requireLocal(rows) {
    if (rows.some(recipe => !local(recipe.id))) throw new Error('Výběr obsahuje recepty dostupné jen online. Nejdřív je stáhni v části Stažené.');
  }

  function reset() { if (awake) keepAwake(false).catch(() => {}); }
  function resume() { state?.store?.schedule(0, true); }
  window.CookPhone = { init, collection, matches, page, action, settings, status, requireLocal, back, reset, resume };
})();
