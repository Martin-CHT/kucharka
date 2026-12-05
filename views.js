(() => {
  'use strict';
  const M = window.CookModel, E = M.escape;
  const button = (action, label, style = 'secondary', data = '', type = 'button') =>
    `<button class="button ${style}" type="${type}"${action ? ` data-action="${action}"` : ''} ${data}>${label}</button>`;
  const option = (value, label, selected = '') => `<option value="${E(value)}"${value === selected ? ' selected' : ''}>${E(label)}</option>`;
  const checked = value => value ? ' checked' : '';
  const count = (n, labels) => `${n} ${labels[n === 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2]}`;
  const recipeCount = n => count(n, ['recept', 'recepty', 'receptů']);
  const tag = item => `<span class="tag ${item.color}">${item.icon ? `<span aria-hidden="true">${E(item.icon)}</span>` : ''}${E(item.name)}</span>`;
  const categoryOptions = (book, selected, omit = '') => option('', 'Bez složky', selected) + book.categories
    .filter(item => item.id !== omit && (!omit || !M.inCategory(book.categories, item.parent, omit)))
    .map(item => ({ ...item, path: M.categoryPath(book.categories, item.id) }))
    .sort((a, b) => M.alphabet.compare(a.path, b.path))
    .map(item => option(item.id, item.path, selected)).join('');
  const category = (book, value) => M.categoryPath(book.categories, value.category) || 'Bez složky';
  const recipeTags = (book, value, limit = 40) => book.tags.filter(item => value.tags.includes(item.id)).slice(0, limit).map(tag).join('');
  const photoID = recipe => recipe.media.find(item => item.kind === 'image' && item.size <= 12 * 1024 * 1024)?.id || '';
  const photo = (recipe, className = '', lazy = true, alt = '') => {
    const remote = photoID(recipe);
    if (remote) {
      return `<span class="photo-placeholder ${className}" data-photo="${E(remote)}" data-alt="${E(alt)}" aria-hidden="true">✳</span>`;
    }
    if (recipe.sample) {
      return `<img class="photo photo-${recipe.sample} ${className}" alt="${E(alt)}" ${lazy ? 'loading="lazy"' : ''} src="assets/${recipe.sample}.webp">`;
    }
    return `<span class="photo-placeholder ${className}" aria-hidden="true">✳</span>`;
  };
  const time = value => M.timeLabel(M.totalTime(value));
  const servings = value => value.servings ? M.portionLabel(value.servings) : 'Porce neuvedeny';

  function navigation(book, recipes, filter) {
    const entry = (label, glyph, action, id, n, active, nested = false) => `<button type="button" class="nav-button${active ? ' active' : ''}${nested ? ' nested' : ''}" data-action="${action}" data-id="${E(id)}" ${active ? 'aria-current="true"' : ''}><span class="nav-icon" aria-hidden="true">${glyph}</span><span class="nav-name">${E(label)}</span><span class="nav-count">${n}</span></button>`;
    const visited = new Set();
    function branch(parent, depth) {
      return book.categories.filter(item => item.parent === parent && !visited.has(item.id)).sort((a, b) => M.alphabet.compare(a.name, b.name)).map(item => {
        visited.add(item.id);
        const n = recipes.filter(value => M.inCategory(book.categories, value.category, item.id)).length;
        return entry(item.name, '▱', 'filter-category', item.id, n, filter.category === item.id && !filter.tag, depth > 0) + branch(item.id, depth + 1);
      }).join('');
    }
    return `<div class="nav-heading"><strong>Složky</strong><button class="text-button" type="button" data-action="organize" aria-label="Spravovat složky a štítky" title="Spravovat složky a štítky">＋</button></div>
      <div class="nav-tree">${entry('Všechny recepty', '▤', 'filter-category', '', recipes.length, !filter.category && !filter.tag)}
      ${branch('', 0)}
      ${recipes.some(recipe => !recipe.category) ? entry('Bez složky', '▱', 'filter-category', '_none', recipes.filter(recipe => !recipe.category).length, filter.category === '_none') : ''}</div>
      <div class="nav-heading"><strong>Štítky</strong><button class="text-button" type="button" data-action="organize" aria-label="Spravovat štítky" title="Spravovat štítky">＋</button></div>
      <div class="nav-tree">${book.tags.map(item => entry(item.name, E(item.icon || '·'), 'filter-tag', item.id, recipes.filter(value => value.tags.includes(item.id)).length, filter.tag === item.id)).join('') || '<p class="hint">Zatím žádné štítky.</p>'}</div>`;
  }

  function library(book, filter, remote) {
    return `<div class="page-heading"><div><h1>${E(book.title)}</h1><p>${remote ? 'Tvoje recepty a poznámky' : 'Recepty v tomto prohlížeči'}</p></div>${button('new', '＋ Recept', 'primary mobile-new')}</div>
      <div class="searchbar">
        <label class="search-field"><span class="magnifier" aria-hidden="true"></span><input id="query" type="search" value="${E(filter.query)}" placeholder="Hledej třeba rajčata, česnek…" aria-label="Hledat recepty"></label>
        <select id="searchMode" aria-label="Oblast hledání">${option('all', 'Názvy a suroviny', filter.mode)}${option('title', 'Jen názvy', filter.mode)}${option('ingredients', 'Jen suroviny', filter.mode)}</select>
      </div><div id="collection"></div>`;
  }

  function collection(book, filter, recipes, filtered, remote) {
    const target = filter.category ? filter.category === '_none' ? 'Bez složky' : M.categoryPath(book.categories, filter.category) : 'Všechny recepty';
    const chosenTag = book.tags.find(item => item.id === filter.tag);
    const featured = !filter.category && !filter.tag && !filter.query.trim() && recipes[0];
    const grid = filtered.map(value => `<article class="recipe-card"><button class="recipe-link" type="button" data-action="open" data-id="${value.id}">
      <span class="card-picture">${photo(value)}</span><span class="card-text"><span class="card-category">${E(category(book, value))}</span>
      <h3>${E(M.titleOf(value))}</h3><span class="card-meta"><span>${time(value)}</span><span>${servings(value)}</span></span></span></button>
      ${value.tags.length ? `<div class="tags">${recipeTags(book, value, 2)}</div>` : ''}</article>`).join('');
    return `${featured ? `<article class="hero">
      <div class="hero-text"><span class="hero-category">${E(category(book, featured))}</span><h2>${E(M.titleOf(featured))}</h2>
      ${featured.description ? `<p>${E(featured.description.slice(0, 205))}${featured.description.length > 205 ? '…' : ''}</p>` : ''}
      <div class="meta"><span>${time(featured)}</span><span>${servings(featured)}</span></div>
      ${button('open', 'Otevřít recept', 'secondary', `data-id="${featured.id}"`)}</div>
      <div class="hero-picture">${photo(featured, '', false, M.titleOf(featured))}</div></article>` : ''}
      <div class="collection-heading"><div><h2>${E(target)}</h2><p aria-live="polite">${recipeCount(filtered.length)}${chosenTag ? ` · ${E(chosenTag.name)}` : ''}</p></div>
        <select class="sort" id="sort" aria-label="Řazení receptů">${option('recent', 'Nejnovější', filter.sort)}${option('title', 'Podle názvu', filter.sort)}${option('time', 'Nejkratší čas', filter.sort)}</select></div>
      ${filtered.length ? `<div class="recipe-grid">${grid}</div>` : `<div class="empty"><h2>${recipes.length ? 'Žádný odpovídající recept' : 'Tady bude tvoje kuchařka'}</h2>
      <p>${recipes.length ? 'Uprav hledání nebo zobraz všechny recepty.' : remote ? 'Přidej první recept nebo vlož vlastní text přes Groq.' : 'Přidej recept. Připojení ke Google tabulkám najdeš v Nastavení.'}</p>
      ${recipes.length ? button('home', 'Zobrazit všechny') : button('new', '＋ Nový recept', 'primary')}</div>`}`;
  }

  function details(book, recipe, progress) {
    const value = progress.servings || recipe.servings;
    const factor = recipe.servings ? value / recipe.servings : 1;
    const withPhoto = Boolean(recipe.sample || photoID(recipe));
    const stepsCount = recipe.phases.reduce((total, phase) => total + phase.steps.length, 0);
    const warnings = recipe.warnings.length ? `<div class="warning"><strong>Údaje ke kontrole po importu</strong><ul>${recipe.warnings.map(value => `<li>${E(value)}</li>`).join('')}</ul></div>` : '';
    const ingredients = M.groups(recipe.ingredients).map(([group, items]) => `${group ? `<h3 class="group-heading">${E(group)}</h3>` : ''}
      <ul class="checklist">${items.map(item => `<li><label class="check-row"><input type="checkbox" data-progress="checkedIngredients" data-id="${item.id}"${checked(progress.checkedIngredients.includes(item.id))}>
      <span class="check-content"><span data-ingredient="${item.id}">${quantity(item, factor)}</span>${item.note ? `<small>${E(item.note)}</small>` : ''}</span></label></li>`).join('')}</ul>`).join('');
    const phases = recipe.phases.map((phase, index) => `<section class="phase"><h3><span class="phase-number" aria-hidden="true">${index + 1}</span>${E(phase.title || 'Postup')}</h3>
      <ol class="step-list">${phase.steps.map(step => `<li><label class="check-row"><input type="checkbox" data-progress="checkedSteps" data-id="${step.id}"${checked(progress.checkedSteps.includes(step.id))}>
      <span class="check-content" data-step="${step.id}">${E(M.stepText(step.text, recipe.ingredients, factor))}</span></label></li>`).join('')}</ol></section>`).join('');
    return `<div class="breadcrumb">${button('home', '‹ Recepty', 'plain')}<div class="actions">${button('reset-progress', 'Nové vaření', 'plain compact')}${button('edit', 'Upravit recept', 'primary')}</div></div>
      <article class="detail-hero${withPhoto ? '' : ' no-photo'}"><div class="detail-intro"><span class="card-category">${E(category(book, recipe))}</span><h1>${E(M.titleOf(recipe))}</h1>
      ${recipe.description ? `<p>${E(recipe.description)}</p>` : ''}
      <div class="meta"><span>Celkem <strong>${time(recipe).toLowerCase()}</strong></span>${recipe.prep != null ? `<span>Příprava <strong>${M.timeLabel(recipe.prep)}</strong></span>` : ''}
      ${recipe.cook != null && recipe.cook !== 0 ? `<span>Vaření <strong>${M.timeLabel(recipe.cook)}</strong></span>` : ''}</div>
      <div class="tags">${recipeTags(book, recipe)}${button('recipe-tags', '＋ Štítek', 'plain compact')}</div></div>
      ${withPhoto ? photo(recipe, 'detail-photo', false, M.titleOf(recipe)) : ''}</article>
      ${warnings}<div class="cook-layout">
      <section class="panel"><div class="panel-heading"><h2>Suroviny</h2><small id="ingredientCount">${progress.checkedIngredients.filter(id => recipe.ingredients.some(item => item.id === id)).length} / ${recipe.ingredients.length}</small></div>
      ${recipe.servings ? `<div class="portion"><div class="row"><label for="servingNumber"><strong>Počet porcí</strong></label><input id="servingNumber" type="number" min="1" max="999" value="${value}" inputmode="numeric"></div>
        <input id="servingSlider" type="range" min="1" max="${Math.max(24, Math.min(999, recipe.servings * 2), value)}" value="${value}" aria-label="Počet porcí">
        <small>Původní recept pro ${M.portionLabel(recipe.servings)}.</small></div>` : '<p class="hint">Doplň původní počet porcí v editoru a zpřístupní se přepočet.</p>'}
      ${ingredients || '<p class="muted">Suroviny zatím chybí.</p>'}</section>
      <section class="panel"><div class="panel-heading"><h2>Postup</h2><small id="stepCount">${progress.checkedSteps.filter(id => recipe.phases.some(phase => phase.steps.some(item => item.id === id))).length} / ${stepsCount}</small></div>
      ${phases || '<p class="muted">Postup zatím chybí.</p>'}</section></div>
      <div class="details-row detail-extra">
      <section class="panel"><div class="panel-heading"><h2>Poznámky</h2>${button('note', '＋ Poznámka', 'secondary compact')}</div>
      <div class="note-list">${recipe.notes.map(note => `<article class="note"><p>${E(note.text)}</p><div class="meta"><small>${M.dateLabel(note.date)}</small>${button('note', 'Upravit', 'plain compact', `data-id="${note.id}"`)}</div></article>`).join('') || '<p class="muted">Bez poznámek.</p>'}</div></section>
      <section class="panel"><div class="panel-heading"><h2>Fotky a videa</h2>${button('media', '＋ Příloha', 'secondary compact')}</div>
      ${mediaDeck(recipe)}</section></div>`;
  }

  function quantity(item, factor) {
    const words = M.ingredientWords(item, factor);
    return `${words.measure ? `<span class="amount">${E([words.measure, words.unit].filter(Boolean).join(' '))}</span> ` : ''}${E(words.name || 'Surovina bez názvu')}`;
  }

  function mediaDeck(recipe) {
    return recipe.media.length ? `<div class="media-deck">${recipe.media.map(item => {
      const inline = item.size <= 12 * 1024 * 1024;
      return `<div class="media-tile">${item.kind === 'image' && inline ? `<div data-photo="${item.id}" data-alt="${E(item.name)}" class="photo-placeholder">✳</div>` : ''}
        ${item.kind === 'video' && inline ? `<div data-player="${item.id}">${button('play-media', '▶ Přehrát', 'secondary compact', `data-id="${item.id}"`)}</div>` : ''}
        <p>${E(item.name)}<br><a href="${M.driveLink(item.id)}" target="_blank" rel="noopener noreferrer">${inline ? 'Otevřít na Disku' : 'Přehrát nebo zobrazit na Disku'}</a></p></div>`;
    }).join('')}</div>` : '<p class="muted">Bez příloh z Disku Google.</p>';
  }

  function editor(book, recipe) {
    const field = (label, name, value, extra = '') => `<label class="field">${label}<input data-field="${name}" value="${E(value ?? '')}" ${extra}></label>`;
    const ingredientFields = recipe.ingredients.map((item, index) => {
      const cell = (label, name, value, extra) => `<label class="field">${label}<input data-ingredient-field="${name}" data-id="${item.id}" value="${E(value)}" ${extra || ''}></label>`;
      const amount = item.qty == null ? '' : String(item.qty).replace('.', ',') + (item.maxQty == null ? '' : '–' + String(item.maxQty).replace('.', ','));
      return `<div class="ingredient-edit"><div class="ingredient-fields">
      ${cell(`${index + 1}. Surovina`, 'name', item.name, 'maxlength="240" placeholder="Název"')}
      ${cell('Množství', 'amount', amount, 'maxlength="35" placeholder="½ nebo 2–3"')}
      ${cell('Jednotka', 'unit', item.unit, 'list="units" maxlength="60" placeholder="g, lžíce…"')}
      ${cell('Skupina', 'group', item.group, 'maxlength="100" placeholder="Např. Těsto"')}
      ${button('remove-ingredient', '×', 'danger compact', `data-id="${item.id}" aria-label="Odstranit surovinu ${index + 1}"`)}</div>
      <details class="ingredient-more"><summary>Upřesnění</summary><div class="form-grid">
      ${cell('Tvar po množství', 'phrase', item.phrase, 'maxlength="240" placeholder="hladké mouky"')}
      ${cell('Poznámka k surovině', 'note', item.note, 'maxlength="500" placeholder="podle chuti"')}</div></details></div>`;
    }).join('');
    const phaseFields = recipe.phases.map((phase, index) => `<section class="phase-edit">
      <div class="phase-head"><label class="field">Název fáze ${index + 1}<input maxlength="140" data-phase="${phase.id}" value="${E(phase.title)}" placeholder="Např. Příprava těsta"></label>
      <div class="actions">${button('phase-up', '↑', 'secondary compact', `data-id="${phase.id}" aria-label="Posunout fázi nahoru" ${index === 0 ? 'disabled' : ''}`)}
      ${button('phase-down', '↓', 'secondary compact', `data-id="${phase.id}" aria-label="Posunout fázi dolů" ${index === recipe.phases.length - 1 ? 'disabled' : ''}`)}
      ${button('remove-phase', 'Odebrat fázi', 'danger compact', `data-id="${phase.id}"`)}</div></div>
      ${phase.steps.map((step, stepIndex) => `<div class="step-edit"><label class="field">Krok ${stepIndex + 1}<textarea maxlength="4500" data-step-field="${step.id}">${E(M.editorText(step.text, recipe.ingredients))}</textarea></label>
      <div class="step-tools"><select data-ingredient-select="${step.id}" aria-label="Surovina do kroku ${stepIndex + 1}">
      ${recipe.ingredients.map((item, i) => option(String(i + 1), item.name || `Surovina ${i + 1}`)).join('')}</select>
      ${button('link-ingredient', 'Vložit množství', 'secondary compact', `data-id="${step.id}" ${recipe.ingredients.length ? '' : 'disabled'}`)}
      ${button('step-up', '↑', 'secondary compact', `data-id="${step.id}" aria-label="Posunout krok nahoru" ${stepIndex === 0 ? 'disabled' : ''}`)}
      ${button('step-down', '↓', 'secondary compact', `data-id="${step.id}" aria-label="Posunout krok dolů" ${stepIndex === phase.steps.length - 1 ? 'disabled' : ''}`)}
      ${button('remove-step', 'Odebrat krok', 'plain compact', `data-id="${step.id}"`)}</div>
      <div class="preview" data-step-preview="${step.id}">${E(M.stepText(step.text, recipe.ingredients))}</div></div>`).join('')}
      <div>${button('add-step', '＋ Krok', 'secondary compact', `data-id="${phase.id}"`)}</div></section>`).join('');
    return `<div class="breadcrumb">${button('view', '‹ Zpět na recept', 'plain')}${button('view', 'Hotovo', 'primary')}</div>
      <div class="edit-heading"><div><h1 class="edit-title">Upravit recept</h1><p class="muted">Změny se ukládají průběžně.</p></div></div>
      <div class="editor">
        ${recipe.warnings.length ? `<div class="warning"><strong>Ke kontrole po importu</strong><ul>${recipe.warnings.map(text => `<li>${E(text)}</li>`).join('')}</ul>${button('clear-warnings', 'Označit jako zkontrolované', 'plain compact')}</div>` : ''}
        <section class="panel edit-section"><h2>Základní údaje</h2>${field('Název', 'title', recipe.title, 'maxlength="160" placeholder="Název receptu"')}
        <label class="field">Krátký popis<textarea maxlength="2500" data-field="description" rows="2">${E(recipe.description)}</textarea></label>
        <div class="inline-fields">${field('Původní porce', 'servings', recipe.servings, 'type="number" min="1" max="999"')}
        ${field('Příprava (min)', 'prep', recipe.prep, 'type="number" min="0" max="100000"')}
        ${field('Vaření (min)', 'cook', recipe.cook, 'type="number" min="0" max="100000"')}
        ${field('Celkem (min)', 'total', recipe.total, 'type="number" min="0" max="100000" placeholder="Příprava + vaření"')}</div>
        <label class="field">Složka<select data-field="category" aria-label="Složka">${categoryOptions(book, recipe.category)}</select></label>
        <div class="tag-picker">${tagPicker(book, recipe)} ${button('organize','Spravovat složky a štítky','plain compact')}</div></section>
        <section class="panel edit-section"><div class="panel-heading"><h2>Suroviny</h2>${button('add-ingredient','＋ Surovina','secondary compact')}</div>
        <datalist id="units">${M.units.map(unit => `<option value="${E(unit)}"></option>`).join('')}</datalist>
        ${ingredientFields || '<p class="muted">Přidej suroviny v pořadí použití.</p>'}</section>
        <section class="panel edit-section"><div class="panel-heading"><h2>Fáze a kroky</h2>${button('add-phase','＋ Fáze','secondary compact')}</div>
        <p class="hint">Tlačítko Vložit množství přidá odkaz na vybranou surovinu. Zápis <code>[[1:1/2]]</code> používá polovinu první suroviny.</p>
        ${phaseFields || '<p class="muted">Přidej první fázi postupu.</p>'}</section>
        <section class="panel edit-section"><div class="panel-heading"><h2>Přílohy z Disku</h2>${button('media','＋ Příloha','secondary compact')}</div>
        ${recipe.media.map(item => `<div class="attach-row"><span>${E(item.name)}</span>${button('detach-media','Odebrat','plain compact',`data-id="${item.id}"`)}</div>`).join('') || '<p class="muted">Bez příloh.</p>'}</section>
        <div class="actions">${button('delete-recipe', 'Smazat recept', 'danger')}</div>
      </div>`;
  }

  function tagPicker(book, recipe) {
    return book.tags.map(item => `<label class="tag ${item.color}"><input type="checkbox" data-recipe-tag value="${item.id}"${checked(recipe.tags.includes(item.id))}><span>${E([item.icon, item.name].filter(Boolean).join(' '))}</span></label>`).join('') || '<p class="hint">Nejprve vytvoř vlastní štítek.</p>';
  }

  function dialog(title, body) {
    return `<div class="dialog-head"><h2 id="dialogTitle">${E(title)}</h2>${button('close-dialog','×','plain', 'aria-label="Zavřít"')}</div><div class="dialog-body">${body}</div>`;
  }

  function settings(book, config) {
    const site = location.protocol === 'https:' || location.hostname === 'localhost' ? location.origin + location.pathname : 'https://TVUJ-UCET.github.io/kucharka/';
    const fileButtons = [['Code.gs', 'Hlavní serverový kód'], ['Kdf.gs', 'Knihovna pro ověření hesla'], ['Secure.html', 'Přihlášení a nastavení Groq'], ['Relay.html', 'Spojení s kuchařkou']].map(([file, label]) => `<div class="code-row"><a href="gas/${file}" download>${file}</a><span class="hint">${label}</span>${button('code','Zobrazit kód','plain compact',`data-file="${file}"`)}</div>`).join('');
    return dialog('Nastavení', `
      <label class="field">Název kuchařky<input id="bookTitle" maxlength="100" value="${E(book.title)}"></label>
      <section><h3>Úložiště Google</h3><form data-form="connection" class="edit-section">
      <label class="field">Adresa nasazeného Google Apps Scriptu<input name="endpoint" type="url" required autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="${E(config.url)}"></label>
      <div class="actions">${button('','Použít adresu','secondary','', 'submit')}${button('test-connection','Ověřit spojení','plain')}</div></form></section>
      <section><h3>Profil</h3><p class="hint">${config.display ? `Přihlášený uživatel <strong>${E(config.display)}</strong>` : 'Jméno a heslo zadáš ve formuláři svého Google Apps Scriptu.'}</p>
      <div class="actions">${button(config.display ? 'logout' : 'login', config.display ? 'Odhlásit se' : 'Přihlásit se', 'primary')}</div></section>
      <section><h3>Groq</h3><p class="hint" id="groqState">${config.groqText ? E(config.groqText) : 'Po přihlášení lze přidat API klíč a vybrat model.'}</p>
      <div class="actions">${button('groq-settings','Nastavit Groq','secondary', config.display ? '' : 'disabled')}</div></section>
      <p class="dialog-status" id="dialogStatus" role="status"></p>
      <details id="setupGuide" ${config.url ? '' : 'open'}><summary>Návod k propojení s Google a zdrojový kód</summary>
      <ol class="guide">
      <li><strong>Připrav dvě prázdné Google tabulky.</strong> Jednu pro recepty a nastavení, druhou pro účet. Z adresy každé tabulky zkopíruj část mezi <code>/d/</code> a <code>/edit</code>.</li>
      <li><strong>Založ složku pro obrázky a videa.</strong> Z adresy Disku zkopíruj ID za <code>/folders/</code>. Nahraj soubory přímo do složky. Přístup k tabulkám a složce nech omezený.</li>
      <li><strong>Vytvoř samostatný projekt Apps Script.</strong> Otevři <a href="https://script.google.com/" target="_blank" rel="noopener noreferrer">Google Apps Script</a> a zvol Nový projekt. Do výchozího souboru vlož <code>Code.gs</code>. Přidej druhý soubor typu Skript s názvem <code>Kdf</code> a HTML soubory s názvy <code>Secure</code> a <code>Relay</code>. Vlož jejich obsah a projekt ulož.
      ${fileButtons}<pre id="codePreview" tabindex="0" hidden></pre><div id="copyCode" hidden>${button('copy-code','Zkopírovat zobrazený kód','secondary compact')}</div></li>
      <li><strong>Vyplň vlastnosti skriptu.</strong> V levém menu otevři Nastavení projektu a najdi Vlastnosti skriptu.
      <table class="props"><thead><tr><th>Vlastnost</th><th>Hodnota</th></tr></thead><tbody>
      <tr><td><code>COOKBOOK_DATA_SHEET_ID</code></td><td>ID tabulky s recepty</td></tr>
      <tr><td><code>COOKBOOK_AUTH_SHEET_ID</code></td><td>ID samostatné tabulky pro účet</td></tr>
      <tr><td><code>COOKBOOK_MEDIA_FOLDER_ID</code></td><td>ID složky fotek a videí</td></tr>
      <tr><td><code>COOKBOOK_SITE_URL</code></td><td>Úplná adresa této kuchařky, například <code>${E(site)}</code></td></tr>
      <tr><td><code>COOKBOOK_SETUP_USERNAME</code></td><td>Tvé přihlašovací jméno</td></tr>
      <tr><td><code>COOKBOOK_SETUP_PASSWORD</code></td><td>Nové jedinečné heslo o 14 až 256 znacích</td></tr>
      </tbody></table></li>
      <li><strong>Připrav účet.</strong> V editoru vyber funkci <code>setupCookbook_</code>, klikni na Spustit a potvrď oprávnění ke svým tabulkám a Disku. Skript vytvoří potřebné listy, uloží Argon2id hash se solí a smaže dočasné heslo z vlastností. Pokud krok selže, oprav nastavení a funkci spusť znovu.</li>
      <li><strong>Nasaď webovou aplikaci.</strong> Vpravo nahoře vyber Nasadit → Nové nasazení → Webová aplikace. Nastav Spouštět jako Já a Kdo má přístup na Kdokoli, včetně návštěvníků bez účtu Google. Zkopíruj adresu končící <code>/exec</code>. U pracovního nebo školního účtu může toto nastavení omezit správce.</li>
      <li><strong>Připoj kuchařku.</strong> Nahraj web na GitHub Pages a otevři jej na adrese z <code>COOKBOOK_SITE_URL</code>. Vlož adresu <code>/exec</code> výše, použij ji a přihlas se. Po ověření klikni na Otevřít kuchařku. Změny skriptu publikuj přes Spravovat nasazení a novou verzi.</li>
      <li><strong>Připoj Groq.</strong> Vytvoř klíč v <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">Groq Console</a>. V Nastavení otevři Nastavit Groq, ověř se, vlož klíč a vyber model. Klíč zůstane ve vlastnostech skriptu. Při importu se Groq předá vložený text receptu.</li>
      </ol>
      <p class="hint">Pro změnu hesla znovu nastav dočasné jméno a heslo a spusť <code>setupCookbook_</code>. Původní přihlášení tím vyprší. Fotky a videa do 12 MiB lze otevřít přímo v kuchařce. Větší soubory otevře Disk Google s oprávněním k danému souboru.</p></details>
      <div class="row">${button('organize','Složky a štítky','secondary')}${config.display ? button('copy-local','Přenést místní recepty','plain') : ''}</div>`);
  }

  const colorNames = { sage: 'Šalvějová', brick: 'Cihlová', gold: 'Zlatá', plum: 'Švestková', blue: 'Modrá' };

  function organize(book) {
    return dialog('Složky a štítky', `<section><h3>Složky</h3>
      <div>${book.categories.map(item => `<div class="manage-row"><label class="field">Název<input value="${E(item.name)}" maxlength="100" data-category-name="${item.id}"></label>
      <label class="field">Nadřazená<select data-category-parent="${item.id}">${categoryOptions(book, item.parent, item.id)}</select></label>${button('remove-category','Odebrat','plain compact',`data-id="${item.id}"`)}</div>`).join('')}</div>
      <form class="manage-row" data-form="category"><label class="field">Nová složka<input name="name" maxlength="100" required placeholder="Např. Pečení"></label>
      <label class="field">Nadřazená<select name="parent">${categoryOptions(book, '')}</select></label>${button('','Přidat','primary compact','', 'submit')}</form></section>
      <section><h3>Štítky</h3>
      ${book.tags.map(item => `<div class="manage-row tag-row"><label class="field">Název<input data-tag-field="name" data-id="${item.id}" value="${E(item.name)}" maxlength="48"></label>
      <label class="field">Znak<input data-tag-field="icon" data-id="${item.id}" value="${E(item.icon)}" maxlength="16"></label>
      <label class="field">Barva<select data-tag-field="color" data-id="${item.id}">${M.colors.map(value => option(value, colorNames[value], item.color)).join('')}</select></label>
      ${button('remove-tag','Odebrat','plain compact',`data-id="${item.id}"`)}</div>`).join('')}
      <form class="manage-row tag-row" data-form="tag"><label class="field">Nový štítek<input name="name" required maxlength="48" placeholder="Např. Oblíbené"></label>
      <label class="field">Znak<input name="icon" maxlength="16" placeholder="★"></label>
      <label class="field">Barva<select name="color">${M.colors.map(value => option(value, colorNames[value])).join('')}</select></label>
      ${button('','Přidat','primary compact','', 'submit')}</form></section>`);
  }

  window.CookViews = { button, option, dialog, tagPicker, recipeCount, navigation, library, collection, details, editor, quantity, settings, organize };
})();
