(() => {
  'use strict';

  const alphabet = new Intl.Collator('cs', { sensitivity: 'base' });
  const decimal = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 4 });
  const fractions = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
  const names = {
    'lžíce': ['lžíce', 'lžíce', 'lžic'], 'lžička': ['lžička', 'lžičky', 'lžiček'],
    'hrnek': ['hrnek', 'hrnky', 'hrnků'], 'stroužek': ['stroužek', 'stroužky', 'stroužků'],
    'špetka': ['špetka', 'špetky', 'špetek'], 'kapka': ['kapka', 'kapky', 'kapek'],
    'plátek': ['plátek', 'plátky', 'plátků'], 'balení': ['balení', 'balení', 'balení'],
    'svazek': ['svazek', 'svazky', 'svazků'], 'kus': ['kus', 'kusy', 'kusů'],
    'hrst': ['hrst', 'hrsti', 'hrstí'], 'snítka': ['snítka', 'snítky', 'snítek'],
    'kostka': ['kostka', 'kostky', 'kostek'], 'sklenice': ['sklenice', 'sklenice', 'sklenic'],
    'naběračka': ['naběračka', 'naběračky', 'naběraček']
  };
  const aliases = { pl: 'lžíce', čl: 'lžička', člž: 'lžička', polévková: 'lžíce', 'polévková lžíce': 'lžíce', 'čajová lžička': 'lžička', 'kávová lžička': 'lžička', 'kávová': 'lžička' };
  for (const [unit, forms] of Object.entries(names)) {
    for (const form of forms) aliases[form] = unit;
  }
  const units = ['g', 'kg', 'mg', 'dkg', 'dag', 'ml', 'cl', 'dl', 'l', 'ks', ...Object.keys(names), 'cup', 'tbsp', 'tsp', 'oz', 'lb'];
  const colors = ['sage', 'brick', 'gold', 'plum', 'blue'];
  const id = () => [...crypto.getRandomValues(new Uint8Array(10))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const key = value => String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  const str = (value, limit = 1000) => typeof value === 'string' ? value.slice(0, limit) : '';
  const array = (value, limit) => Array.isArray(value) ? value.slice(0, limit) : [];
  const number = (value, max = 1000000) => {
    if (value == null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= max ? parsed : null;
  };
  const positiveInteger = (value, max) => {
    const n = number(value, max);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const normalized = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const clone = value => JSON.parse(JSON.stringify(value));
  const mediaKind = mime => /^image\/(jpeg|png|gif|webp|avif|bmp)$/.test(mime) ? 'image' : /^video\/(mp4|webm|ogg|quicktime|x-m4v|mpeg)$/.test(mime) ? 'video' : '';
  const driveLink = id => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
  const timeLabel = minutes => minutes == null ? 'Čas neuveden' : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  const dateLabel = value => value ? new Date(value).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const portionLabel = servings => servings === 1 ? '1 porce' : `${servings} porc${servings >= 2 && servings <= 4 ? 'e' : 'í'}`;

  function parseNumber(value) {
    const text = String(value).replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, char => ` ${fractions[char]}`).replace(/\u2044/g, '/').trim().replace(',', '.');
    const parts = text.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
    if (parts) return Number(parts[3]) > 0 ? number(Number(parts[1] || 0) + Number(parts[2]) / Number(parts[3])) : null;
    return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? number(text) : null;
  }

  function parseAmount(value) {
    const text = String(value).trim();
    if (!text) return { qty: null, maxQty: null };
    const limits = text.split(/\s*[-–—]\s*/);
    const qty = parseNumber(limits[0]);
    const maxQty = limits.length === 2 ? parseNumber(limits[1]) : null;
    if (qty == null || limits.length > 2 || (limits.length === 2 && (maxQty == null || maxQty < qty))) return null;
    return { qty, maxQty };
  }

  function formatAmount(qty, maxQty, factor = 1) {
    if (qty == null) return '';
    const display = value => value > 0 && value < 0.00005 ? '< 0,0001' : decimal.format(value);
    return display(qty * factor) + (maxQty == null ? '' : `–${display(maxQty * factor)}`);
  }

  function unitForm(unit, qty) {
    const form = unit.trim().toLowerCase().replace(/\.$/, '');
    if (!Object.hasOwn(aliases, form)) return unit;
    const canonical = aliases[form];
    return names[canonical][qty === 1 ? 0 : Number.isInteger(qty) ? (qty >= 2 && qty <= 4 ? 1 : 2) : 1];
  }

  function ingredientWords(ingredient, factor = 1, use = '') {
    let count = ingredient.qty;
    let end = ingredient.maxQty;
    if (use.startsWith('=')) {
      count = parseNumber(use.slice(1));
      end = null;
    } else if (use) {
      const share = parseNumber(use);
      if (share != null && share > 0 && share <= 1) {
        factor *= share;
      }
    }
    const scaled = (end ?? count) * factor;
    const measure = formatAmount(count, end, factor);
    const unit = ingredient.unit && measure ? unitForm(ingredient.unit, scaled) : '';
    let name = ingredient.name;
    if (measure && ingredient.phrase) name = ingredient.phrase;
    if (measure && (!ingredient.unit || ingredient.unit === 'ks') && normalized(ingredient.name) === 'vejce') {
      name = Number.isInteger(scaled) && scaled >= 5 ? 'vajec' : 'vejce';
    }
    return { measure, unit, name };
  }

  const token = /\[\[([A-Za-z0-9_-]+)(?::(=?(?:\d+(?:[.,]\d+)?|\d+\/\d+)))?\]\]/g;

  function stepText(step, ingredients, factor = 1) {
    return String(step).replace(token, (source, id, use) => {
      const ingredient = ingredients.find(item => item.id === id);
      if (!ingredient) return source;
      const { measure, unit, name } = ingredientWords(ingredient, factor, use);
      return [measure, unit === 'ks' ? '' : unit, name].filter(Boolean).join(' ');
    });
  }

  function editorText(text, ingredients) {
    return text.replace(token, (source, value, use) => {
      const index = ingredients.findIndex(item => item.id === value);
      return index < 0 ? source : `[[${index + 1}${use ? `:${use}` : ''}]]`;
    });
  }

  function savedText(text, ingredients) {
    return text.replace(token, (source, value, use) => {
      const item = /^\d{1,3}$/.test(value) && ingredients[Number(value) - 1];
      return item ? `[[${item.id}${use ? `:${use}` : ''}]]` : source;
    });
  }

  function media(item) {
    const mime = str(item?.mime, 80);
    return { id: key(item?.id), name: str(item?.name, 250), mime, size: number(item?.size, 10 ** 13) || 0, kind: mediaKind(mime) };
  }

  function ingredient(item = {}) {
    const qty = number(item.qty);
    const max = number(item.maxQty);
    return {
      id: key(item.id) || id(),
      name: str(item.name, 240),
      qty,
      maxQty: qty != null && max != null && max >= qty ? max : null,
      unit: str(item.unit, 60),
      group: str(item.group, 100),
      phrase: str(item.phrase, 240),
      note: str(item.note, 500)
    };
  }

  function recipe(input = {}) {
    return {
      id: key(input.id) || id(),
      title: str(input.title, 160),
      description: str(input.description, 2500),
      servings: positiveInteger(input.servings, 999),
      prep: number(input.prep, 100000),
      cook: number(input.cook, 100000),
      total: number(input.total, 100000),
      category: key(input.category),
      tags: array(input.tags, 40).map(key).filter(Boolean),
      ingredients: array(input.ingredients, 160).map(item => ingredient(item || {})),
      phases: array(input.phases, 30).map(phase => ({
        id: key(phase?.id) || id(), title: str(phase?.title, 140),
        steps: array(phase?.steps, 120).map(step => ({ id: key(step?.id) || id(), text: str(step?.text, 4500) }))
      })),
      notes: array(input.notes, 100).map(note => ({ id: key(note?.id) || id(), text: str(note?.text, 4000), date: number(note?.date, 10 ** 14) || 0 })),
      media: array(input.media, 30).map(media).filter(item => item.id && item.kind),
      sample: ['penne', 'livance', 'salat'].includes(input.sample) ? input.sample : '',
      warnings: array(input.warnings, 20).map(value => str(value, 500)).filter(Boolean),
      created: number(input.created, 10 ** 14) || Date.now(),
      updated: number(input.updated, 10 ** 14) || Date.now()
    };
  }

  function fromImport(input, category) {
    if (!input || typeof input.title !== 'string' || !input.title.trim() || !Array.isArray(input.ingredients) || !Array.isArray(input.phases)) {
      throw new Error('Z Groq nepřišel úplný recept. Vložený text zůstává připravený k dalšímu pokusu.');
    }
    const value = recipe({ ...input, category, id: id(), tags: [], media: [], notes: [], sample: '' });
    value.warnings = [...new Set(value.warnings)];
    if (!value.servings) value.warnings.push('Ve zdrojovém textu chybí počet porcí.');
    if (value.total == null && (value.prep == null || value.cook == null)) value.warnings.push('Ve zdrojovém textu chybí celkový čas.');
    if (value.ingredients.some(item => item.qty == null && !item.note)) value.warnings.push('U některých surovin chybí množství.');
    if (!value.ingredients.length || !value.phases.some(phase => phase.steps.length)) value.warnings.push('V podkladu chybí část se surovinami nebo postupem.');
    const used = new Map();
    for (const phase of value.phases) {
      for (const step of phase.steps) {
        step.text = savedText(step.text, value.ingredients);
        for (const [, ref, use] of step.text.matchAll(token)) {
          const item = value.ingredients.find(item => item.id === ref);
          if (!item) {
            value.warnings.push('V postupu zkontroluj odkaz na surovinu v hranatých závorkách.');
          } else if (item.qty != null) {
            const full = item.maxQty ?? item.qty;
            const ratio = use && !use.startsWith('=') ? parseNumber(use) : 1;
            const portion = use?.startsWith('=') ? parseNumber(use.slice(1)) : full * (ratio ?? 0);
            const cumulative = (used.get(item.id) || 0) + (portion ?? 0);
            used.set(item.id, cumulative);
            if (portion == null || !ratio || ratio > 1 || cumulative > full + 1e-8) {
              value.warnings.push('Zkontroluj rozdělení suroviny „' + item.name + '“ mezi jednotlivé kroky.');
            }
          }
        }
      }
    }
    value.warnings = [...new Set(value.warnings)];
    return value;
  }

  function book(value = {}) {
    return {
      title: str(value.title, 100).trim() || 'Moje kuchařka',
      categories: array(value.categories, 100).map(item => ({ id: key(item?.id), name: str(item?.name, 100), parent: key(item?.parent) })).filter(item => item.id && item.name),
      tags: array(value.tags, 100).map(item => ({ id: key(item?.id), name: str(item?.name, 48), icon: str(item?.icon, 16), color: colors.includes(item?.color) ? item.color : 'sage' })).filter(item => item.id && item.name)
    };
  }

  function progress(value = {}) {
    return {
      servings: positiveInteger(value.servings, 999),
      checkedIngredients: array(value.checkedIngredients, 160).map(key),
      checkedSteps: array(value.checkedSteps, 1000).map(key)
    };
  }

  function categoryPath(categories, category) {
    const parts = [];
    let next = category;
    while (next && parts.length < categories.length) {
      const item = categories.find(entry => entry.id === next);
      if (!item) break;
      parts.unshift(item.name);
      next = item.parent;
    }
    return parts.join(' / ');
  }

  function inCategory(categories, id, target) {
    if (!target) return true;
    if (target === '_none') return !id;
    let current = id;
    for (let depth = 0; current && depth <= categories.length; depth++) {
      if (current === target) return true;
      current = categories.find(item => item.id === current)?.parent;
    }
    return false;
  }

  function groups(ingredients) {
    const result = new Map();
    for (const item of ingredients) {
      const group = item.group.trim();
      if (!result.has(group)) result.set(group, []);
      result.get(group).push(item);
    }
    return [...result.entries()];
  }

  const totalTime = value => value.total ?? (value.prep != null && value.cook != null ? value.prep + value.cook : null);
  const titleOf = value => value.title.trim() || 'Recept bez názvu';

  function demo() {
    const now = Date.now();
    const make = ({ ingredients, phases, ...details }) => {
      const value = recipe({
        ...details,
        ingredients: ingredients.map(([id, name, qty, unit, group, phrase, note]) => ({ id, name, qty, unit, group, phrase, note })),
        phases: phases.map(([title, ...steps]) => ({ title, steps: steps.map(text => ({ text })) }))
      });
      return value;
    };
    return {
      book: book({
        categories: [{ id: 'hlavni', name: 'Hlavní jídla' }, { id: 'snidane', name: 'Snídaně' }, { id: 'salaty', name: 'Saláty' }],
        tags: [{ id: 'rychle', name: 'Do 30 minut', icon: '◷', color: 'brick' }, { id: 'bezmasa', name: 'Bez masa', icon: '✿', color: 'sage' }]
      }),
      recipes: [
        make({
          id: 'penne', title: 'Penne s pečenými rajčaty', description: 'Pečená rajčata s česnekem, olivovým olejem a čerstvou bazalkou. Jednoduchá omáčka, kterou zvládneš během vaření těstovin.',
          sample: 'penne', category: 'hlavni', tags: ['rychle', 'bezmasa'], servings: 2, prep: 10, cook: 20, total: 30, updated: now,
          ingredients: [['i1', 'penne', 200, 'g', 'Těstoviny'], ['i2', 'cherry rajčata', 300, 'g', 'Omáčka', 'cherry rajčat'], ['i3', 'česnek', 2, 'stroužek', 'Omáčka', 'česneku'], ['i4', 'olivový olej', 2, 'lžíce', 'Omáčka', 'olivového oleje'], ['i5', 'bazalka', 1, 'hrst', 'K podávání', 'bazalky'], ['i6', 'sůl a čerstvě mletý pepř', null, '', 'Omáčka', '', 'podle chuti']],
          phases: [['Pečení rajčat', 'Rozpal troubu na 220 °C. Na plechu promíchej [[i2]], [[i3]] a [[i4]]. Osol, opepři a peč asi 20 minut.'], ['Těstoviny', 'Zatím uvař [[i1]] podle návodu na obalu. Před slitím si ponech trochu vody z vaření.'], ['Dokončení', 'Upečená rajčata rozmáčkni vidličkou. Vmíchej těstoviny, podle potřeby přilij trochu vody z vaření a přidej [[i5]].']],
          notes: [{ id: 'tip', text: 'Při větší dávce rozděl rajčata na dva plechy, aby měla kolem sebe dost místa.', date: now }]
        }),
        make({
          id: 'livance', title: 'Jogurtové lívance s borůvkami', description: 'Nadýchané lívance s bílým jogurtem. Navrch patří borůvky a lžíce jogurtu.',
          sample: 'livance', category: 'snidane', tags: ['rychle', 'bezmasa'], servings: 2, prep: 10, cook: 15, total: 25, updated: now - 1,
          ingredients: [['i1', 'vejce', 2, '', 'Těsto'], ['i2', 'hladká mouka', 150, 'g', 'Těsto', 'hladké mouky'], ['i3', 'bílý jogurt', 180, 'g', 'Těsto', 'bílého jogurtu'], ['i4', 'kypřicí prášek', 1, 'lžička', 'Těsto', 'kypřicího prášku'], ['i5', 'borůvky', 100, 'g', 'K podávání', 'borůvek']],
          phases: [['Těsto', 'V míse prošlehej [[i1]] a [[i3]]. Přidej [[i2]] a [[i4]] a krátce promíchej.'], ['Opékání', 'Po malých dávkách opékej na mírně vymazané pánvi z obou stran dozlatova. Podávej s borůvkami ([[i5]]).']]
        }),
        make({
          id: 'salat', title: 'Salát s rajčaty a mozzarellou', description: 'Zralá rajčata, mozzarella, bazalka a olivový olej.',
          sample: 'salat', category: 'salaty', tags: ['rychle', 'bezmasa'], servings: 2, prep: 12, cook: 0, total: 12, updated: now - 2,
          ingredients: [['i1', 'rajčata', 350, 'g', '', 'rajčat'], ['i2', 'mozzarella', 125, 'g', '', 'mozzarelly'], ['i3', 'bazalka', 1, 'hrst', '', 'bazalky'], ['i4', 'olivový olej', 2, 'lžíce', '', 'olivového oleje']],
          phases: [['Příprava', 'Nakrájej [[i1]] i [[i2]] a rozlož na talíř. Přidej [[i3]] a zakápni olejem ([[i4]]).']]
        })
      ]
    };
  }

  window.CookModel = { alphabet, units, colors, id, key, str, escape, normalized, clone, media, mediaKind, driveLink, timeLabel, dateLabel, portionLabel, parseAmount, formatAmount, ingredientWords, ingredient, stepText, editorText, savedText, recipe, fromImport, book, progress, categoryPath, inCategory, groups, totalTime, titleOf, demo };
})();
