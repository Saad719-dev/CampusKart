/* auth.js - the logged-in user in the browser (task 4.2, design 5.2 and 6.1).
 *
 * Plain script, no modules. Load it AFTER ui.js and BEFORE api.js.
 * Globals added to `window`:
 *   getUser()                    -> { id, name, role } or null (nobody logged in)
 *   setSession(token, user)      stores the JWT and { id, name, role } after login or signup
 *   requireLogin()               any logged-in user, otherwise go to login (keeping the page as ?next=)
 *   requireUser()                logged in and NOT an admin; an admin is sent to the home page
 *   requireAdmin()               an admin; a normal user goes home, a visitor goes to login
 *   logout()                     removes the token and user, goes to the home page
 *   getSafeNext(value)           a "next" value that is safe to navigate to ("/" when it is not)
 *
 * The require* functions return the user when the page may continue, or null after they have started a
 * redirect (the page script should then stop).
 *
 * The cart (campuskart_cart_<userId>) is never touched here: logout and expired sessions keep it (design 5.2).
 */
(function () {
  'use strict';

  var TOKEN_KEY = 'campuskart_token';
  var USER_KEY = 'campuskart_user';

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null; // storage blocked: behave as logged out
    }
  }

  // The user stored by setSession, checked every time it is read (the stored text can be edited by hand).
  // Returns { id, name, role }, or null when nobody is logged in or the stored data is not valid.
  function getUser() {
    var token = readStorage(TOKEN_KEY);
    var raw = readStorage(USER_KEY);
    if (typeof token !== 'string' || token === '' || typeof raw !== 'string') return null;
    var user;
    try {
      user = JSON.parse(raw);
    } catch (err) {
      return null;
    }
    if (!user || typeof user !== 'object') return null;
    if (typeof user.id !== 'string' || !/^[a-f0-9]{24}$/i.test(user.id)) return null;
    if (typeof user.name !== 'string') return null;
    if (user.role !== 'user' && user.role !== 'admin') return null;
    return { id: user.id, name: user.name, role: user.role };
  }

  // Saves the session. `user` is the object the API returns ({ _id, name, role, ... }); only id, name and
  // role are kept. Returns true when saved, false when the token or user is not usable.
  function setSession(token, user) {
    if (typeof token !== 'string' || token === '' || !user || typeof user !== 'object') return false;
    var id = typeof user._id === 'string' ? user._id : user.id;
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) return false;
    if (typeof user.name !== 'string') return false;
    if (user.role !== 'user' && user.role !== 'admin') return false;
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
      window.localStorage.setItem(USER_KEY, JSON.stringify({ id: id, name: user.name, role: user.role }));
    } catch (err) {
      return false;
    }
    return true;
  }

  // A "next" value (where to go after login) is only used when it is a path on THIS site.
  // Anything else (another site, "//host", "\\host", "javascript:", control characters) gives "/".
  function getSafeNext(value) {
    if (typeof value !== 'string' || value === '' || value.length > 2000) return '/';
    if (value.charAt(0) !== '/' || value.charAt(1) === '/' || value.charAt(1) === '\\') return '/';
    if (/[\\\u0000-\u001f\u007f]/.test(value)) return '/';
    try {
      var url = new URL(value, window.location.origin);
      if (url.origin !== window.location.origin) return '/';
      var safe = url.pathname + url.search + url.hash;
      // A path such as "/..//evil.com" is normalised to "//evil.com", which a browser treats as another site.
      if (safe.charAt(0) !== '/' || safe.charAt(1) === '/' || safe.charAt(1) === '\\') return '/';
      return safe;
    } catch (err) {
      return '/';
    }
  }

  function currentPage() {
    return window.location.pathname + window.location.search;
  }

  function goToLogin() {
    window.location.replace('/login.html?next=' + encodeURIComponent(currentPage()));
  }

  function goHome() {
    window.location.replace('/');
  }

  function requireLogin() {
    var user = getUser();
    if (user) return user;
    goToLogin();
    return null;
  }

  function requireUser() {
    var user = getUser();
    if (!user) {
      goToLogin();
      return null;
    }
    if (user.role === 'admin') {
      goHome();
      return null;
    }
    return user;
  }

  function requireAdmin() {
    var user = getUser();
    if (!user) {
      goToLogin();
      return null;
    }
    if (user.role !== 'admin') {
      goHome();
      return null;
    }
    return user;
  }

  // Removes only the token and the user, then opens the home page. The cart stays.
  function logout() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch (err) {
      /* nothing more to do */
    }
    window.location.assign('/');
  }

  window.getUser = getUser;
  window.setSession = setSession;
  window.getSafeNext = getSafeNext;
  window.requireLogin = requireLogin;
  window.requireUser = requireUser;
  window.requireAdmin = requireAdmin;
  window.logout = logout;
})();
