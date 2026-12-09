(() => {
  'use strict';
  const E = window.CookModel.escape, V = window.CookViews;
  const B = V.button;
  const reply = id => `<p class="form-message" id="${id}" role="alert" hidden></p>`;
  const action = (name, title, style = 'primary') => B(name, title, 'large ' + style);
  const submit = title => B('', title, 'primary large', '', 'submit');

  function password(label, name, complete, min = 1) {
    return `<label class="field access-field" for="pass-${name}">${label}</label>
      <div class="password-row"><input id="pass-${name}" name="${name}" type="password" maxlength="256" minlength="${min}" autocomplete="${complete}" required>
      ${B('password-toggle','Ukázat', 'secondary', `aria-controls="pass-${name}" aria-label="Ukázat heslo. ${label}" aria-pressed="false"`)}</div>`;
  }

  function accountList(profiles) {
    return profiles.map(profile => `<div class="account-option"><button class="account-choice" type="button" data-action="entry-select" data-id="${profile.id}">
      <span class="account-initial" aria-hidden="true">${E([...profile.name][0].toLocaleUpperCase('cs-CZ'))}</span>
      <span><strong>${E(profile.name)}</strong><small>${profile.cloud ? 'Kuchařka na Google Disku' : 'Kuchařka v tomto zařízení'}</small></span><span class="account-next" aria-hidden="true">›</span>
      </button>${profile.cloud && profile.secret ? B('entry-local-copy','Otevřít místní kopii','plain compact',`data-id="${profile.id}"`) : ''}</div>`).join('');
  }

  function linkForm({ dialog = false, hint = '' } = {}) {
    return `<form class="access-form" data-form="cloud-link">
      <label class="field access-field">Odkaz ke kuchařce<input name="endpoint" type="text" inputmode="url" autocomplete="off" spellcheck="false" value="${E(hint)}" placeholder="Sem vlož odkaz" required></label>
      ${dialog ? '<label class="large-check"><input name="transfer" type="checkbox" checked> Přidat k ní moje recepty z tohoto zařízení</label>' : ''}
      ${submit(dialog ? 'Připojit kuchařku' : 'Pokračovat k přihlášení')}
    </form>`;
  }

  function entry(mode, data) {
    const { profiles, selected, online, legacy } = data;
    let title, body;
    if (mode === 'create') {
      title = 'Vytvoř si kuchařku';
      body = `<p>Vyber si jméno a heslo. Hned potom můžeš přidávat vlastní recepty.</p>
        ${legacy ? '<p class="entry-note">Převezmeme recepty z předchozí verze v tomto prohlížeči.</p>' : ''}
        <form class="access-form" data-form="local-create">
          <label class="field access-field">Tvé jméno<input name="name" autocomplete="username" maxlength="64" required placeholder="Například Jana Nováková"></label>
          ${password('Vymysli si heslo', 'password', 'new-password', 12)}
          <small class="hint">Alespoň 12 znaků. Můžeš použít i krátkou větu.</small>
          ${password('Napiš heslo ještě jednou', 'repeat', 'new-password', 12)}
          ${submit('Vytvořit moji kuchařku')}</form>`;
    } else if (mode === 'unlock' && selected) {
      title = 'Přihlásit se';
      body = `<p class="account-salute">${E(selected.name)}</p><form class="access-form" data-form="local-unlock" data-id="${selected.id}">
        <input name="username" autocomplete="username" value="${E(selected.name)}" hidden>
        ${password('Tvé heslo', 'password', 'current-password')}${submit('Přihlásit se')}</form>
        <details class="entry-help"><summary>Zapomněl jsem heslo</summary><p>Pokud máš staženou zálohu, založ nový profil a v nastavení přidej recepty ze zálohy. Kuchařku na Disku můžeš otevřít přes její připojovací odkaz.</p></details>`;
    } else if (mode === 'link') {
      title = 'Otevřít kuchařku z odkazu';
      body = `<p>Vlož odkaz, který sis zkopíroval z nastavení své kuchařky.</p>${linkForm({ hint: online })}`;
    } else if (mode === 'online' || mode === 'register') {
      const registering = mode === 'register';
      title = registering ? 'Vytvoř si účet' : 'Přihlášení do kuchařky';
      body = `<div class="actions online-actions" role="group" aria-label="Přístup do kuchařky">
        ${B('entry-open-online','Přihlásit se',registering ? 'secondary' : 'primary','aria-pressed="' + !registering + '"')}
        ${B('entry-register','Vytvořit účet',registering ? 'primary' : 'secondary','aria-pressed="' + registering + '"')}
        </div>
        <p>${registering ? 'Zvol si jméno a heslo pro vlastní kuchařku.' : 'Zadej jméno a heslo svého účtu.'}</p>
        <div class="credentials-host" id="onlineCredentials"><p class="hint" role="status">Otevírám ${registering ? 'registraci' : 'přihlášení'} z Google Apps Scriptu…</p></div>
        ${action('entry-local-menu','Místní profily a ukázka','plain')}`;
    } else if (mode === 'login') {
      title = profiles.length ? 'Vyber svoji kuchařku' : 'Přihlášení';
      body = profiles.length ? `<div class="account-list">${accountList(profiles)}</div>`
        : '<p>Online přihlášení zpřístupní vlastník po propojení kuchařky s Google tabulkou.</p>' + action('entry-create', 'Vytvořit vlastní kuchařku');
      if (online) body += action('entry-open-online','Přihlásit se do online kuchařky','secondary');
    } else {
      title = 'Moje kuchařka';
      body = `<p>Ulož si oblíbené recepty, přepočítej suroviny a vař krok po kroku.</p>
        <div class="entry-actions">
        ${profiles.length ? action('entry-login','Přihlásit se') + action('entry-create','Vytvořit další kuchařku','secondary')
          : action('entry-create','Vytvořit vlastní kuchařku') + action(online ? 'entry-open-online' : 'entry-login', 'Přihlásit se','secondary')}
        ${action('entry-demo','Prohlédnout ukázku','plain')}</div>`;
    }
    const back = ['start','online','register'].includes(mode) ? '' : `<div class="entry-back">${B(mode === 'unlock' ? 'entry-login' : 'entry-start','‹ Zpět','plain')}</div>`;
    return `<article class="entry-card">
      <div class="entry-content">${back}
        <h1 id="entryTitle" tabindex="-1">${title}</h1>
        ${body}
        ${reply('entryStatus')}
      </div>
      <div class="entry-picture" aria-hidden="true"><img src="assets/penne.webp" alt=""></div>
    </article>`;
  }

  function settings(book, config) {
    const { name, cloud, expired, canChange, groqText } = config;
    return V.dialog('Nastavení', `<section class="settings-section">
      <h3>Moje kuchařka</h3>
      <label class="field access-field">Název kuchařky<input id="bookTitle" maxlength="100" value="${E(book.title)}"></label>
      <p class="hint">Název se uloží při psaní.</p>
      </section>
      <section class="settings-section">
        <h3>Přihlášení</h3>
        <p>${name ? `Přihlášený profil <strong>${E(name)}</strong>` : 'Prohlížíš si ukázkovou kuchařku.'}</p>
        <div class="actions">
          ${name ? `${expired ? action('cloud-relogin','Přihlásit se znovu') : ''}
          ${cloud && !expired ? B('cloud-password','Změnit heslo','secondary',`id="cloudPassword" ${canChange ? '' : 'hidden'}`) : canChange ? B('local-password','Změnit heslo','secondary') : ''}
          ${B('logout','Odhlásit se','plain')}` : action('entry-create','Vytvořit vlastní kuchařku')}
        </div>
      </section>
      <section class="settings-section">
        <h3>Kde jsou recepty uložené</h3>
        <p>${cloud ? 'V tvé soukromé Google tabulce. Změny se ukládají automaticky.' : 'V tomto prohlížeči. Můžeš přidávat recepty a upravovat kuchařku hned.'}</p>
        <div class="actions">${cloud ? action('share-link','Otevřít na dalším zařízení','secondary') : name ? action('connect','Připojit Google Disk','secondary') : ''}</div>
      </section>
      <details class="settings-more"><summary>Další nastavení</summary>
        <div class="settings-extra">
        ${B('organize','Složky a štítky','secondary')}
        ${name ? B('backup','Stáhnout zálohu receptů','secondary') : ''}
        ${name && !cloud ? B('restore','Přidat recepty ze zálohy','secondary') : ''}
        ${cloud ? B('copy-local','Přenést místní recepty','secondary') : ''}
        <h3>Import receptů přes Groq</h3><p class="hint" id="groqState">${E(groqText || (cloud ? 'Po připojení klíče Groq lze převádět recepty z volného textu.' : 'Groq nastavíš po připojení Google Disku.'))}</p>
        ${cloud && !expired ? B('groq-settings','Nastavit Groq','secondary') : ''}
        </div>
      </details>${reply('dialogStatus')}`);
  }

  function connect(hint = '') {
    return V.dialog('Připojit Google Disk', `
      <p>Po připojení otevřeš svoje recepty i na dalším zařízení. Pokud už máš odkaz, vlož ho sem.</p>
      ${linkForm({ dialog: true, hint })}${reply('dialogStatus')}
      <details class="settings-more installer-guide"><summary>Odkaz ještě nemám</summary>
        <p>Tento postup děláš jednou. Google potom založí složku pro fotky a videa a dvě soukromé tabulky.</p>
        <ol class="guide">
          <li>Stiskni <strong>Zkopírovat můj kód</strong>. Potom otevři Apps Script, založ <strong>Nový projekt</strong> a nahraď ukázkový kód tím z kuchařky.
            <div class="actions">${B('prepare-code','Zkopírovat můj kód','secondary')}<a class="button secondary" href="https://script.google.com/home" target="_blank" rel="noopener noreferrer">Otevřít Apps Script ↗</a></div>
            ${reply('installerStatus')}
            <label id="codeFallback" class="field access-field" hidden>Kód ke zkopírování<textarea id="installerText" rows="5" readonly></textarea></label>
          </li>
          <li>Klikni na <strong>Nasadit → Nové nasazení → Webová aplikace</strong>. Zvol <strong>Spouštět jako Já</strong> a přístup <strong>Kdokoli</strong>. Potvrď oprávnění k vlastnímu Disku a tabulkám.</li>
          <li>Zkopíruj adresu webové aplikace, vlož ji nahoře a klikni na <strong>Připojit kuchařku</strong>. Dokončíš to výběrem jména a hesla.</li>
        </ol>
        <p class="hint">Podrobný postup je také v souboru README.md. Zdrojový kód bez nastavení je součástí balíčku.</p>
      </details>`);
  }

  function changePassword() {
    return V.dialog('Změnit heslo', `<form class="access-form" data-form="local-password">
      ${password('Současné heslo','old','current-password')}
      ${password('Nové heslo','password','new-password',12)}
      ${password('Nové heslo ještě jednou','repeat','new-password',12)}
      ${submit('Uložit nové heslo')}
      </form>${reply('dialogStatus')}`);
  }

  function share(link) {
    return V.dialog('Otevřít kuchařku na dalším zařízení', `<p>Otevři kuchařku na druhém zařízení a použij stejné jméno a heslo.</p>
      <label class="field access-field">Adresa kuchařky<input id="shareUrl" value="${E(link)}" readonly></label>
      <div class="actions">${action('copy-link','Zkopírovat odkaz')}</div>${reply('dialogStatus')}`);
  }

  window.CookAccess = { entry, settings, connect, changePassword, share };
})();
