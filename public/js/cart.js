/* cart.js - the shopping cart, one per account (task 4.3, design 5.2 and 6.1).
 *
 * Plain script, no modules. Load it AFTER ui.js and auth.js (it uses getUser()).
 * Globals added to `window`:
 *   getCart()              -> array of product ids (at most 20) of the logged-in user, [] for a visitor
 *   addToCart(productId)   -> { ok: true } or { ok: false, reason }
 *                             reason: 'anonymous' | 'admin' | 'invalid' | 'duplicate' | 'full' | 'storage'
 *   removeFromCart(id)     -> true when the id was in the cart and was removed, otherwise false
 *   removeMany(ids)        -> how many of the given ids were removed (all other ids stay)
 *   cartCount()            -> number of items in the logged-in user's cart
 *
 * Storage: localStorage key "campuskart_cart_<userId>", value = a JSON array of 24-character hex id strings
 * (lower case) and nothing else. No prices are stored and the server is never called, so editing the stored
 * value cannot change what an order costs (the server reads everything from the database).
 *
 * Every read is checked: broken JSON, a value that is not an array, entries that are not valid ids, duplicates
 * and anything beyond 20 ids are dropped instead of causing an error. A read never writes anything back.
 *
 * The cart is not removed by logout or an expired session (auth.js, api.js); it is only ever changed here.
 * This file shows no messages and listens for no events: pages and layout.js (task 4.4) do that.
 */
(function () {
  'use strict';

  var KEY_PREFIX = 'campuskart_cart_';
  var MAX_ITEMS = 20;
  var ID_PATTERN = /^[a-f0-9]{24}$/i;

  // A valid product id as lower-case text, or null.
  function normalizeId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value) ? value.toLowerCase() : null;
  }

  function currentUser() {
    return typeof window.getUser === 'function' ? window.getUser() : null;
  }

  function keyFor(user) {
    return KEY_PREFIX + user.id;
  }

  // The valid, unique ids found in a stored text (first 20 only). Never throws.
  function parseStored(text) {
    if (typeof text !== 'string') return [];
    var data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return [];
    }
    if (!Array.isArray(data)) return [];
    var ids = [];
    for (var i = 0; i < data.length && ids.length < MAX_ITEMS; i++) {
      var id = normalizeId(data[i]);
      if (id && ids.indexOf(id) === -1) ids.push(id);
    }
    return ids;
  }

  function readIds(key) {
    try {
      return parseStored(window.localStorage.getItem(key));
    } catch (err) {
      return []; // storage not available: behave as an empty cart
    }
  }

  // true when the cart was saved.
  function writeIds(key, ids) {
    try {
      window.localStorage.setItem(key, JSON.stringify(ids));
      return true;
    } catch (err) {
      return false;
    }
  }

  function getCart() {
    var user = currentUser();
    if (!user) return [];
    return readIds(keyFor(user));
  }

  function addToCart(productId) {
    var user = currentUser();
    if (!user) {
      // A visitor must log in first and is brought back to this page afterwards.
      window.location.assign('/login.html?next=' + encodeURIComponent(window.location.pathname + window.location.search));
      return { ok: false, reason: 'anonymous' };
    }
    if (user.role === 'admin') return { ok: false, reason: 'admin' }; // admins cannot place orders
    var id = normalizeId(productId);
    if (!id) return { ok: false, reason: 'invalid' };
    var key = keyFor(user);
    var ids = readIds(key);
    if (ids.indexOf(id) !== -1) return { ok: false, reason: 'duplicate' };
    if (ids.length >= MAX_ITEMS) return { ok: false, reason: 'full' };
    ids.push(id);
    if (!writeIds(key, ids)) return { ok: false, reason: 'storage' };
    return { ok: true };
  }

  // Removes the given ids; returns how many were really in the cart. Saves only when something changed.
  function removeIds(wanted) {
    var user = currentUser();
    if (!user) return 0;
    var key = keyFor(user);
    var ids = readIds(key);
    var kept = ids.filter(function (id) {
      return wanted.indexOf(id) === -1;
    });
    var removed = ids.length - kept.length;
    if (removed === 0) return 0;
    return writeIds(key, kept) ? removed : 0;
  }

  function removeFromCart(id) {
    var normalized = normalizeId(id);
    if (!normalized) return false;
    return removeIds([normalized]) === 1;
  }

  // Only the supplied ids are removed; every other id in the cart stays (checkout relies on this).
  function removeMany(ids) {
    if (!Array.isArray(ids)) return 0;
    var wanted = [];
    for (var i = 0; i < ids.length; i++) {
      var id = normalizeId(ids[i]);
      if (id && wanted.indexOf(id) === -1) wanted.push(id);
    }
    if (wanted.length === 0) return 0;
    return removeIds(wanted);
  }

  function cartCount() {
    return getCart().length;
  }

  window.getCart = getCart;
  window.addToCart = addToCart;
  window.removeFromCart = removeFromCart;
  window.removeMany = removeMany;
  window.cartCount = cartCount;
})();
