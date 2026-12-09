(() => {
  'use strict';
  const M = window.CookModel;

  function open(url, params, host, { signal, display = '', setupCode = '' }) {
    if (signal.aborted) return Promise.reject(signal.reason);
    if (window.top !== window) return Promise.reject(new Error('Přihlášení otevři přímo na webu kuchařky.'));
    const app = 'moje-kucharka-auth-v1';
    const nonce = M.id() + M.id();
    const frame = document.createElement('iframe');
    const page = new URL(url);
    page.search = new URLSearchParams({ ...Object.fromEntries(params), frame: nonce });
    frame.title = 'Přihlašovací formulář Google Apps Scriptu';
    frame.className = 'credentials-frame';
    frame.referrerPolicy = 'no-referrer';
    frame.src = page.href;

    return new Promise((resolve, reject) => {
      let remote, origin;
      const timer = setTimeout(() => finish(null, new Error('Google formulář se nepodařilo načíst. Pokud problém trvá, vlastník kuchařky musí ověřit autorizaci a nasazení Apps Scriptu.')), 17000);

      function finish(code, error) {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        signal.removeEventListener('abort', cancel);
        if (error) {
          frame.remove();
          reject(error);
        } else {
          resolve(code);
        }
      }

      function cancel() {
        finish(null, signal.reason);
      }

      function receive(event) {
        const message = event.data;
        if (message?.app !== app || message.nonce !== nonce) return;
        if (!/^https:\/\/(?:script\.google\.com|(?:[a-z0-9-]+\.)+googleusercontent\.com)$/.test(event.origin)) return;
        if (message.type === 'ready' && !remote && event.source?.top === window) {
          remote = event.source;
          origin = event.origin;
          remote.postMessage({ app, nonce, type: 'init', display, setupCode }, origin);
          return;
        }
        if (event.source !== remote || event.origin !== origin) return;
        if (message.type === 'size' && Number.isFinite(message.height)) {
          clearTimeout(timer);
          frame.style.height = Math.min(1250, Math.max(220, Math.ceil(message.height))) + 'px';
        }
        if (message.type === 'done' && /^[a-f0-9]{64}$/.test(message.code || '')) finish(message.code);
      }

      window.addEventListener('message', receive);
      signal.addEventListener('abort', cancel, { once: true });
      host.replaceChildren(frame);
    });
  }

  window.CookCredentials = { open };
})();
