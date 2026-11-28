/* api.js - the one way pages talk to the server (task 4.2, design 6.1).
 *
 * Plain script, no modules. Load it LAST of the three shared scripts (ui.js, auth.js, api.js).
 * Globals added to `window`: api(path, options) and ApiError.
 *
 *   const data = await api('/products?limit=12');                          // GET, parsed JSON
 *   await api('/products', { method: 'POST', body: formData });            // FormData is sent as it is
 *   await api('/auth/login', { method: 'POST', body: { email, password } }); // plain objects become JSON
 *
 * `path` is a path on this site, with or without the "/api" prefix ("/products" and "/api/products" are the
 * same). Full URLs ("https://...", "//host/...") are refused, so the token can never be sent elsewhere.
 *
 * Any non-2xx answer throws an ApiError { message, status, data }, where `data` is the COMPLETE parsed
 * response body ({ message, errors } for validation, { created, results } for checkout, ...). A network
 * failure gives status 0 and data null. A reply that is not JSON gives data null.
 *
 * Session handling (design 6.1):
 *   - /api/auth/login and /api/auth/signup are exempt: their 401 / 403 are just thrown (no redirect).
 *   - 401 elsewhere: remove the token and user (never the cart) and go to login.html?next=<this page>
 *     (no redirect when already on login.html).
 *   - 403 elsewhere: ONE direct fetch of GET /api/auth/me with the same token (not through api()).
 *       403 -> the account was blocked: clear the session, go to login.html?blocked=1
 *       200 -> an ordinary permission error: keep the session, throw the original 403
 *       401 -> handled like an ordinary 401
 *       anything else, or the check cannot be made -> keep the session, throw the original 403
 *   - 400, 404, 409, 429 and the rest are thrown with no redirect.
 */
(function () {
  'use strict';

  var TOKEN_KEY = 'campuskart_token';
  var USER_KEY = 'campuskart_user';
  var API_PREFIX = '/api';
  var EXEMPT_PATHS = ['/api/auth/login', '/api/auth/signup'];
  var ME_PATH = '/api/auth/me';
  var NETWORK_MESSAGE = 'Could not reach the server. Please check your connection and try again.';
  var UNEXPECTED_MESSAGE = 'The server sent an unexpected response.';

  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.data = data === undefined ? null : data;
    }
  }

  function readToken() {
    try {
      var token = window.localStorage.getItem(TOKEN_KEY);
      return typeof token === 'string' && token !== '' ? token : null;
    } catch (err) {
      return null;
    }
  }

  // Removes ONLY the token and the user. The cart key (campuskart_cart_<userId>) is never touched.
  function clearSession() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch (err) {
      /* nothing more to do */
    }
  }

  function onLoginPage() {
    return /(^|\/)login\.html$/.test(window.location.pathname);
  }

  function redirectToLogin() {
    if (onLoginPage()) return;
    var page = window.location.pathname + window.location.search;
    window.location.replace('/login.html?next=' + encodeURIComponent(page));
  }

  // Builds the request URL. Only a path on this site is accepted.
  function buildUrl(path) {
    if (typeof path !== 'string' || path.charAt(0) !== '/' || path.charAt(1) === '/' || path.indexOf('\\') !== -1) {
      throw new TypeError('api(): the path must start with a single "/"');
    }
    var full = path === API_PREFIX || path.indexOf(API_PREFIX + '/') === 0 || path.indexOf(API_PREFIX + '?') === 0 ? path : API_PREFIX + path;
    var url = new URL(full, window.location.origin);
    if (url.origin !== window.location.origin) throw new TypeError('api(): the path must stay on this site');
    return url;
  }

  function hasHeader(headers, name) {
    var lower = name.toLowerCase();
    return Object.keys(headers).some(function (key) {
      return key.toLowerCase() === lower;
    });
  }

  function isPlainObjectOrArray(value) {
    if (Array.isArray(value)) return true;
    // Plain objects only: FormData, Blob, URLSearchParams and the like report a different tag.
    return Object.prototype.toString.call(value) === '[object Object]';
  }

  // Reads the body once. Returns { text, data, isJson }.
  async function readBody(response) {
    var text = '';
    try {
      text = await response.text();
    } catch (err) {
      throw new ApiError(NETWORK_MESSAGE, 0, null);
    }
    if (text.trim() === '') return { text: text, data: null, isJson: false };
    try {
      return { text: text, data: JSON.parse(text), isJson: true };
    } catch (err) {
      return { text: text, data: null, isJson: false };
    }
  }

  function errorFrom(status, body) {
    var message;
    if (body.isJson && body.data && typeof body.data === 'object' && typeof body.data.message === 'string' && body.data.message !== '') {
      message = body.data.message;
    } else if (body.isJson) {
      message = 'Request failed (' + status + ').';
    } else {
      message = UNEXPECTED_MESSAGE;
    }
    return new ApiError(message, status, body.isJson ? body.data : null);
  }

  // The 403 rule: ask GET /auth/me directly (never through api(), so it cannot loop).
  // Resolves to 'blocked', 'ok', 'unauthorized' or 'unknown'.
  async function checkAccount(token) {
    try {
      var response = await fetch(ME_PATH, { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token } });
      if (response.status === 403) return 'blocked';
      if (response.status === 200) return 'ok';
      if (response.status === 401) return 'unauthorized';
      return 'unknown';
    } catch (err) {
      return 'unknown';
    }
  }

  async function api(path, options) {
    var opts = options || {};
    var url = buildUrl(path);
    var exempt = EXEMPT_PATHS.indexOf(url.pathname) !== -1;
    var token = exempt ? null : readToken();

    var headers = { Accept: 'application/json' };
    if (opts.headers && typeof opts.headers === 'object') {
      Object.keys(opts.headers).forEach(function (key) {
        headers[key] = opts.headers[key];
      });
    }
    if (token && !hasHeader(headers, 'Authorization')) headers.Authorization = 'Bearer ' + token;

    var body = opts.body;
    if (isPlainObjectOrArray(body)) {
      if (!hasHeader(headers, 'Content-Type')) headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    // FormData (and any other body type) is passed on untouched, so the browser sets its own Content-Type.

    var init = { method: opts.method || 'GET', headers: headers };
    if (body !== undefined && body !== null) init.body = body;
    if (opts.signal) init.signal = opts.signal;

    var response;
    try {
      response = await fetch(url.pathname + url.search, init);
    } catch (err) {
      throw new ApiError(NETWORK_MESSAGE, 0, null);
    }

    var parsed = await readBody(response);
    if (response.ok) {
      if (parsed.isJson) return parsed.data;
      if (parsed.text.trim() === '') return null; // for example 204 No Content
      throw new ApiError(UNEXPECTED_MESSAGE, response.status, null);
    }

    var error = errorFrom(response.status, parsed);
    if (exempt) throw error;

    if (response.status === 401) {
      clearSession();
      redirectToLogin();
      throw error;
    }
    if (response.status === 403 && token) {
      var account = await checkAccount(token);
      if (account === 'blocked') {
        clearSession();
        window.location.replace('/login.html?blocked=1');
      } else if (account === 'unauthorized') {
        clearSession();
        redirectToLogin();
      }
      // 'ok' or 'unknown': an ordinary permission error; the session stays.
    }
    throw error;
  }

  window.ApiError = ApiError;
  window.api = api;
})();
