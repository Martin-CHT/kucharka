(() => {
  'use strict';
  const bridge = window.CookbookAndroid, S = window.CookSync;
  const waiting = new Map();
  let next = 0;
  if (bridge) bridge.onmessage = event => {
    const { id, error, value } = JSON.parse(event.data);
    const call = waiting.get(id);
    if (!call) return;
    clearTimeout(call.timer);
    waiting.delete(id);
    if (error) call.reject(new Error(error));
    else call.resolve(value);
  };

  function send(action, value, name) {
    return new Promise((resolve, reject) => {
      if (!bridge) return reject(new Error('Chybí propojení s Androidem. Aktualizuj Android System WebView.'));
      const id = ++next;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error('Android neodpověděl včas.'));
      }, action === 'export' ? 600000 : 15000);
      waiting.set(id, { resolve, reject, timer });
      bridge.postMessage(JSON.stringify({ id, action, value, name }));
    });
  }

  async function restore() {
    const data = await send('read');
    return data ? JSON.parse(data) : {};
  }

  const persist = data => send('save', JSON.stringify(data));
  const clear = () => send('clear');
  const saveFile = async (blob, name) => send('export', S.base64(new Uint8Array(await blob.arrayBuffer())), name);

  // Concurrent media, settings and sync requests share one refresh. An AUTH
  // response from a previous access token must not revoke a newly renewed one.
  function attach(api, session, isActive) {
    const request = api.request.bind(api);
    let renewing;
    async function refresh() {
      if (!isActive()) throw new Error('Účet se změnil.');
      const result = await request('resume', { device: session.device });
      if (!isActive()) throw new Error('Účet se změnil.');
      if (!result?.token || result.accountId !== api.accountId) throw new S.ApiError('AUTH', 'Účet se změnil.');
      session.token = api.token = result.token;
      session.expires = result.expires;
      await persist({ session });
    }
    const renew = () => renewing ??= refresh().finally(() => { renewing = null; });
    api.request = async (action, data, timeout) => {
      if (!session.device || ['logout', 'forget-device', 'exchange', 'resume'].includes(action)) {
        return request(action, data, timeout);
      }
      if (session.expires <= Date.now() + 30000) await renew();
      const token = api.token;
      try { return await request(action, data, timeout); }
      catch (error) {
        if (error.code !== 'AUTH') throw error;
        if (token === api.token) await renew();
        return request(action, data, timeout);
      }
    };
  }

  window.CookDevice = { send, restore, persist, clear, attach, saveFile };
})();
