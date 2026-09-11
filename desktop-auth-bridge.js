(() => {
  'use strict';

  const native = window.bithashDesktop;
  if (!native || !native.isNativeDesktop) return;

  const TOKEN_KEY = 'jwtToken';
  let syncing = false;

  const syncTokenToNative = token => {
    if (syncing) return;
    const value = typeof token === 'string' ? token.trim() : '';
    syncing = true;
    Promise.resolve(native.saveAuthSession(value))
      .catch(() => {})
      .finally(() => { syncing = false; });
  };

  const restoreToken = async () => {
    try {
      const session = await native.getAuthSession();
      const token = typeof session?.token === 'string' ? session.token.trim() : '';
      if (!token) return;
      const current = localStorage.getItem(TOKEN_KEY);
      if (!current) localStorage.setItem(TOKEN_KEY, token);
    } catch (_) {}
  };

  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  const originalClear = Storage.prototype.clear;

  Storage.prototype.setItem = function(key, value) {
    const result = originalSetItem.call(this, key, value);
    if (this === localStorage && key === TOKEN_KEY) syncTokenToNative(value);
    return result;
  };

  Storage.prototype.removeItem = function(key) {
    const result = originalRemoveItem.call(this, key);
    if (this === localStorage && key === TOKEN_KEY) syncTokenToNative('');
    return result;
  };

  Storage.prototype.clear = function() {
    const result = originalClear.call(this);
    if (this === localStorage) syncTokenToNative('');
    return result;
  };

  window.addEventListener('DOMContentLoaded', restoreToken, { once: true });
  restoreToken();
})();
