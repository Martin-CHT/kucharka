(() => {
  'use strict';
  const M = window.CookModel;
  const COLORS = {
    ink: [31, 49, 39], fern: [64, 96, 76], muted: [83, 96, 85],
    cream: [248, 246, 235], pale: [234, 239, 225], line: [218, 223, 208],
    terracotta: [151, 66, 46]
  };
  const pageWidth = 210, pageHeight = 297, left = 18, right = 18;
  const width = pageWidth - left - right, bottom = pageHeight - 21;

  function setFont(doc, family, size, color) {
    doc.setFont(family, 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...COLORS[color]);
  }

  function jpeg(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const timer = setTimeout(() => reject(new Error('Fotografie není dostupná včas.')), 8000);
      image.onload = () => {
        clearTimeout(timer);
        try {
          const scale = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve({ data: canvas.toDataURL('image/jpeg', 0.81), w: canvas.width, h: canvas.height });
        } catch (error) { reject(error); }
      };
      image.onerror = () => { clearTimeout(timer); reject(new Error('Fotografie není dostupná.')); };
      image.src = url;
    });
  }

  async function picture(value) {
    let timer;
    try {
      const url = await Promise.race([Promise.resolve(value), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Čekání na fotografii vypršelo.')), 8000); })]);
      return url ? await jpeg(url) : null;
    } finally { clearTimeout(timer); }
  }

  async function download(book, recipes, options) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', putOnlyUsedFonts: true, compress: true });
    doc.setProperties({ title: book.title, creator: 'Moje kuchařka' });
    for (const [family, content] of Object.entries(window.CookPdfFonts)) {
      doc.addFileToVFS(family + '.ttf', content);
      doc.addFont(family + '.ttf', family, 'normal');
    }

    const category = recipe => M.categoryPath(book.categories, recipe.category) || 'Bez složky';
    const sorted = [...recipes].sort((a, b) => M.alphabet.compare(category(a), category(b)) || M.alphabet.compare(M.titleOf(a), M.titleOf(b)));
    let y = 22;
    let misses = 0;

    function newPage() {
      doc.addPage();
      y = 22;
    }

    function room(height) {
      if (y + height > bottom) newPage();
    }

    function text(message, style = {}) {
      const { face = 'Body', size = 10.6, color = 'ink', line = 5.2, gap = 2, indent = 0, href } = style;
      setFont(doc, face, size, color);
      const lines = doc.splitTextToSize(String(message), width - indent);
      for (const chunk of lines) {
        room(line);
        doc.text(chunk, left + indent, y);
        if (href && chunk) doc.link(left + indent, y - line + 1, Math.min(doc.getTextWidth(chunk), width - indent), line + 1, { url: href });
        y += line;
      }
      y += gap;
    }

    function heading(value, size = 16) {
      room(15);
      text(value, { face: 'Title', size, color: 'fern', line: 7, gap: 1.5 });
    }

    doc.setFillColor(...COLORS.cream);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setDrawColor(...COLORS.fern);
    doc.setLineWidth(0.35);
    doc.roundedRect(12, 12, 186, 273, 4, 4, 'S');
    doc.setFillColor(...COLORS.fern);
    doc.roundedRect(18, 19, 20, 3, 1, 1, 'F');
    y = 77;
    text(book.title, { face: 'Title', size: 37, color: 'ink', line: 16, gap: 8 });
    text(M.dateLabel(Date.now()), { size: 11, color: 'muted', line: 6, gap: 2 });
    text(window.CookViews.recipeCount(sorted.length), { size: 13, color: 'fern', line: 6 });

    const toc = [];
    newPage();
    heading('Obsah', 24);
    y += 7;
    let last = '';
    for (const recipe of sorted) {
      const section = category(recipe);
      if (section !== last) {
        y += 3;
        heading(section, 13);
        last = section;
      }
      setFont(doc, 'Body', 10, 'ink');
      const lines = doc.splitTextToSize(M.titleOf(recipe), width - 18);
      const needed = lines.length * 5 + 2;
      room(needed);
      const row = { recipe, page: doc.getNumberOfPages(), y, height: needed, destination: 0 };
      for (const line of lines) {
        doc.text(line, left + 2, y);
        y += 5;
      }
      y += 2;
      toc.push(row);
    }

    for (let index = 0; index < toc.length; index++) {
      const row = toc[index];
      const recipe = row.recipe;
      const serve = options.serves(recipe);
      const factor = recipe.servings ? (serve || recipe.servings) / recipe.servings : 1;
      newPage();
      row.destination = doc.getNumberOfPages();
      options.onProgress(index + 1, toc.length);
      text(category(recipe), { color: 'fern', size: 10, gap: 3 });
      text(M.titleOf(recipe), { face: 'Title', size: 25, line: 10, gap: 4 });
      const metadata = [serve ? M.portionLabel(serve) : 'Počet porcí neuveden', M.timeLabel(M.totalTime(recipe))];
      if (recipe.prep != null) metadata.push('Příprava ' + M.timeLabel(recipe.prep));
      if (recipe.cook != null && recipe.cook !== 0) metadata.push('Vaření ' + M.timeLabel(recipe.cook));
      text(metadata.join('  ·  '), { color: 'muted', size: 10 });
      const tags = book.tags.filter(label => recipe.tags.includes(label.id));
      if (tags.length) text(tags.map(item => item.name).join('  ·  '), { color: 'terracotta', size: 10 });
      if (recipe.description) text(recipe.description, { gap: 4 });
      if (options.photos) {
        try {
          const source = options.photo(recipe);
          const hero = source ? await picture(source) : null;
          if (hero) {
            const scale = Math.min(width / hero.w, 51 / hero.h);
            const w = hero.w * scale, h = hero.h * scale;
            room(h + 8);
            doc.addImage(hero.data, 'JPEG', left, y - 3, w, h, undefined, 'FAST');
            y += h + 4;
          }
        } catch { misses++; }
      }
      if (recipe.ingredients.length) {
        heading('Suroviny');
        for (const [group, items] of M.groups(recipe.ingredients)) {
          if (group) {
            room(13);
            text(group, { face: 'Title', size: 11, color: 'fern' });
          }
          for (const item of items) {
            const words = M.ingredientWords(item, factor);
            const label = [words.measure, words.unit, words.name].filter(Boolean).join(' ');
            text('• ' + label + (item.note ? ' (' + item.note + ')' : ''), { indent: 2, gap: 0.4 });
          }
          y += 2;
        }
      }
      if (recipe.phases.length) {
        heading('Postup');
        for (const phase of recipe.phases) {
          if (phase.title) {
            room(13);
            text(phase.title, { face: 'Title', size: 11, color: 'fern' });
          }
          phase.steps.forEach((step, index) => {
            text((index + 1) + '. ' + M.stepText(step.text, recipe.ingredients, factor), { indent: 2, gap: 1.4 });
          });
        }
      }
      if (options.notes && recipe.notes.length) {
        heading('Poznámky');
        for (const note of recipe.notes) text(note.text, { color: 'muted' });
      }
      if (recipe.media.length) {
        heading('Přílohy na Disku Google');
        for (const item of recipe.media) text(item.name, { color: 'fern', href: M.driveLink(item.id) });
      }
      if (recipe.warnings.length) {
        heading('Ke kontrole');
        for (const warning of recipe.warnings) text('• ' + warning, { color: 'terracotta' });
      }
    }

    for (const row of toc) {
      doc.setPage(row.page);
      setFont(doc, 'Body', 10, 'muted');
      doc.text(String(row.destination), pageWidth - right, row.y, { align: 'right' });
      doc.link(left, row.y - 4, width, row.height, { pageNumber: row.destination });
    }
    const total = doc.getNumberOfPages();
    for (let page = 2; page <= total; page++) {
      doc.setPage(page);
      doc.setDrawColor(...COLORS.line);
      doc.setLineWidth(0.25);
      doc.line(left, 281, pageWidth - right, 281);
      setFont(doc, 'Body', 8, 'muted');
      doc.text(String(page), pageWidth - right, 286, { align: 'right' });
    }
    const file = (M.normalized(book.title).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'kucharka') + '.pdf';
    if (window.CookDevice) await window.CookDevice.saveFile(doc.output('blob'), file);
    else doc.save(file);
    return { missing: misses };
  }

  window.CookPdf = { download };
})();
