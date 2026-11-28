/* checkout.js - the checkout page (task 6.6, design 4.5, 5.2, 5.3, 6.1 and 6.3, requirements 6.1 to 6.6).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see checkout.html).
 *   - requireUser(): a visitor is sent to login (and comes back here); an admin is sent to the home page. Nothing is
 *     read or drawn before that check passes.
 *   - The ids come from the logged-in user's own cart (getCart(), cart.js). Nothing is passed from the cart page.
 *     An empty cart on page load goes back to /cart.html.
 *   - REVIEW: GET /api/products/:id for every cart item, all started together, to show current titles and prices
 *     (a load token makes sure only the newest load is drawn). Items are available / sold / unavailable (404 only) /
 *     own / error ("Could not be loaded"). The review total counts the available items only. It is information:
 *     the server reads the real prices.
 *   - CONFIRM (one button, no extra dialog): the guard and the cart are read AGAIN. If the cart is no longer what the
 *     review showed, the review is refreshed and the buyer confirms again. Otherwise ALL current cart ids are sent,
 *     and nothing else:  api('/orders', { method: 'POST', body: { productIds: ids } }).  The server decides, item by
 *     item, and its reasons are shown as they are (requirements 6.4).
 *   - RESULT: read from the 201 body, or from err.data.results when api() throws the 400 "no order was created".
 *     Only results for ids that were really sent are used (compared without regard to letter case). Only the ids
 *     whose result has ok === true leave the cart (removeMany). Failed items stay in the cart.
 *   - An error WITHOUT per-item results (validation, 429, 5xx, no network): the cart is left alone, the button is
 *     usable again, and the page warns that some orders may already exist and links to My Orders.
 *   - Other tabs ("storage" event): a change of this account's cart refreshes the review; a login change re-runs the
 *     guard (logged out or admin: redirect and clear; another account: that account's own cart). Answers that belong
 *     to an earlier account or an earlier load are ignored. A finished result summary is never replaced by a cart change.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var pageUser = window.requireUser();
  if (!pageUser) return; // a visitor or an admin is on the way somewhere else

  var PLACEHOLDER = '/img/placeholder.png';
  var CART_PATH = '/cart.html';
  var ORDERS_PATH = '/my-orders.html';
  var PRODUCTS_PATH = '/products.html';
  // The storage keys, exactly as auth.js and cart.js write them ("campuskart_cart_" + the user's id).
  var ACCOUNT_KEYS = ['campuskart_token', 'campuskart_user'];
  var CART_KEY_PREFIX = 'campuskart_cart_';
  var MAX_ITEMS = 20;
  var ID_PATTERN = /^[a-f0-9]{24}$/i;
  var FALLBACK_REASON = 'This item could not be ordered.';
  var NO_RESULT = 'No result was reported for this item. Please check My Orders.';
  var AMBIGUOUS = 'If your request reached the server, some orders may already have been placed. Please check My Orders before trying again.';

  var countTarget = document.getElementById('checkout-count');
  var messageTarget = document.getElementById('checkout-message');
  var reviewTarget = document.getElementById('checkout-review');
  var itemsTarget = document.getElementById('review-items');
  var summaryTarget = document.getElementById('review-summary');
  var resultTarget = document.getElementById('checkout-result');

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function link(href, text, className) {
    var anchor = make('a', className || 'btn btn-outline-primary btn-sm', text);
    anchor.setAttribute('href', href);
    return anchor;
  }

  // The same rule as the product card (ui.js): only an uploaded file, a demo image or the placeholder is ever used.
  function safeImagePath(image) {
    if (typeof image !== 'string') return PLACEHOLDER;
    if (image === PLACEHOLDER) return image;
    if (/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    // An image uploaded in Cloudinary mode (task 11.4): only this exact https shape (project folder, random name).
    if (/^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]{1,64}\/image\/upload\/(?:v\d{1,15}\/)?campuskart\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    if (/^\/demo\/[A-Za-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$/.test(image)) return image;
    return PLACEHOLDER;
  }

  function refreshBadge() {
    if (window.CampusKartLayout && typeof window.CampusKartLayout.refreshCartBadge === 'function') window.CampusKartLayout.refreshCartBadge();
  }

  function sameUser(a, b) {
    return !!a && !!b && String(a.id).toLowerCase() === String(b.id).toLowerCase();
  }

  // ---- state ------------------------------------------------------------------------------
  // phase: 'review' (the review is shown), 'done' (a result summary is shown), 'gone' (logged out: nothing is shown)
  var phase = 'review';
  var items = []; // [{ id, state, product }] in cart order, as shown in the review
  var reviewIds = null; // the cart (as text) that the newest load was started for
  var loading = false;
  var submitting = false;
  var loadToken = 0; // every load takes a new one: an older load can no longer draw
  var sessionToken = 0; // changes with the account: an answer of an earlier account is ignored

  // Turns an answer (or an error) into { state, product }.
  function classify(outcome) {
    if (outcome.error) {
      var err = outcome.error;
      if (err instanceof window.ApiError && err.status === 404) return { state: 'unavailable', product: null };
      return { state: 'error', product: null };
    }
    var data = outcome.data;
    var product = data && typeof data === 'object' ? data.product : null;
    if (!product || typeof product !== 'object' || (product.status !== 'available' && product.status !== 'sold')) return { state: 'error', product: null };
    var sellerId = product.seller && typeof product.seller._id === 'string' ? product.seller._id.toLowerCase() : null;
    if (pageUser && sellerId && sellerId === String(pageUser.id).toLowerCase()) return { state: 'own', product: product };
    return { state: product.status === 'sold' ? 'sold' : 'available', product: product };
  }

  function fetchOne(id) {
    return window
      .api('/products/' + encodeURIComponent(id))
      .then(function (data) {
        return { data: data };
      })
      .catch(function (err) {
        return { error: err };
      });
  }

  function titleOf(id) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id && items[i].product && typeof items[i].product.title === 'string' && items[i].product.title !== '') return items[i].product.title;
    }
    return 'Item';
  }

  // ---- messages ---------------------------------------------------------------------------
  function showMessage(text, type, extraLinks, detail) {
    clear(messageTarget);
    if (!text) return;
    var box = make('div', 'alert alert-' + (type || 'info'));
    box.setAttribute('role', type === 'danger' || type === 'warning' ? 'alert' : 'status');
    box.appendChild(make('div', '', text));
    if (detail) box.appendChild(make('div', 'small mt-1', detail));
    if (extraLinks) {
      var row = make('div', 'mt-2 d-flex flex-wrap gap-2');
      extraLinks.forEach(function (entry) {
        row.appendChild(link(entry.href, entry.text));
      });
      box.appendChild(row);
    }
    messageTarget.appendChild(box);
  }

  // ---- review rendering -------------------------------------------------------------------
  var STATE_LABEL = { available: 'Available', sold: 'Sold', unavailable: 'No longer available', own: 'Your own listing', error: 'Could not be loaded' };
  var STATE_BADGE = { available: 'badge text-bg-success', sold: 'status-badge status-sold', unavailable: 'status-badge status-rejected', own: 'badge text-bg-secondary', error: 'badge text-bg-warning' };

  function buildItem(item) {
    var row = make('div', 'ck-card d-flex flex-wrap gap-3 align-items-start mb-3' + (item.state === 'available' ? '' : ' bg-light'));
    row.setAttribute('data-id', item.id);
    row.setAttribute('data-state', item.state);
    var product = item.product;
    var dim = item.state === 'available' || item.state === 'error' ? '' : ' opacity-50';

    var image = make('img', 'rounded border flex-shrink-0' + dim);
    image.setAttribute('src', product ? safeImagePath(product.image) : PLACEHOLDER);
    image.setAttribute('alt', product && typeof product.title === 'string' ? product.title : '');
    image.setAttribute('width', '96');
    image.setAttribute('height', '72');
    row.appendChild(image);

    var body = make('div', 'flex-grow-1');
    var titleText = product && typeof product.title === 'string' ? product.title : item.state === 'unavailable' ? 'Item no longer available' : 'Item could not be loaded';
    body.appendChild(make('div', 'h6 mb-1' + dim, titleText));
    if (product) {
      var meta = [];
      if (product.condition) meta.push(String(product.condition));
      if (product.category) meta.push(String(product.category));
      if (meta.length > 0) body.appendChild(make('div', 'text-muted small' + dim, meta.join(' / ')));
      body.appendChild(make('div', 'fw-bold' + dim, window.formatPrice(product.price)));
    }
    var badges = make('div', 'd-flex flex-wrap gap-2 mt-2');
    badges.appendChild(make('span', STATE_BADGE[item.state], STATE_LABEL[item.state]));
    body.appendChild(badges);
    row.appendChild(body);
    return row;
  }

  function renderReview() {
    countTarget.textContent = items.length === 0 ? '' : items.length === 1 ? '1 item' : items.length + ' items';
    clear(itemsTarget);
    items.forEach(function (item) {
      itemsTarget.appendChild(buildItem(item));
    });
    renderSummary();
  }

  function renderSummary() {
    clear(summaryTarget);
    var available = items.filter(function (item) {
      return item.state === 'available';
    });
    var total = 0;
    available.forEach(function (item) {
      if (typeof item.product.price === 'number' && isFinite(item.product.price)) total += item.product.price;
    });
    var box = make('div', 'ck-card');
    box.appendChild(make('h2', 'h5 mb-3', 'Order review'));
    var countRow = make('div', 'd-flex justify-content-between mb-1');
    countRow.appendChild(make('span', '', 'Items that can be ordered'));
    var countValue = make('span', '', String(available.length));
    countValue.setAttribute('id', 'review-count');
    countRow.appendChild(countValue);
    box.appendChild(countRow);
    var totalRow = make('div', 'd-flex justify-content-between fw-bold mb-3');
    totalRow.appendChild(make('span', '', 'Total'));
    var totalValue = make('span', '', window.formatPrice(total));
    totalValue.setAttribute('id', 'review-total');
    totalRow.appendChild(totalValue);
    box.appendChild(totalRow);
    box.appendChild(make('div', 'text-muted small mb-2', 'Every item in your cart is sent when you confirm. The server decides which ones can be ordered and tells you why when it cannot.'));
    box.appendChild(make('div', 'text-muted small mb-3', 'The final price is confirmed by the server. Payment is cash on pickup inside the campus.'));
    var confirm = make('button', 'btn btn-primary w-100', submitting ? 'Placing order...' : 'Confirm order');
    confirm.type = 'button';
    confirm.setAttribute('id', 'confirm-order');
    if (submitting || loading || items.length === 0) confirm.disabled = true;
    if (submitting) confirm.setAttribute('aria-busy', 'true');
    confirm.addEventListener('click', function () {
      onConfirm();
    });
    box.appendChild(confirm);
    box.appendChild(link(CART_PATH, 'Back to cart', 'btn btn-link w-100 mt-2'));
    summaryTarget.appendChild(box);
  }

  function setReviewVisible(visible) {
    if (visible) reviewTarget.removeAttribute('hidden');
    else reviewTarget.setAttribute('hidden', '');
  }

  // ---- loading the review -----------------------------------------------------------------
  async function loadReview() {
    var mine = ++loadToken; // this also makes every older, still pending load out of date
    var ids = window.getCart();
    if (ids.length === 0) {
      if (phase !== 'done') window.location.replace(CART_PATH); // an empty cart has nothing to check out
      return;
    }
    reviewIds = ids.join(',');
    loading = true;
    items = [];
    clear(messageTarget);
    setReviewVisible(true);
    clear(resultTarget);
    clear(summaryTarget);
    countTarget.textContent = '';
    window.showLoading(itemsTarget, 'Checking your items...');
    var outcomes = await Promise.all(ids.map(fetchOne));
    if (mine !== loadToken) return; // a newer load was started: this answer is out of date
    items = ids.map(function (id, index) {
      var result = classify(outcomes[index]);
      return { id: id, state: result.state, product: result.product };
    });
    loading = false;
    renderReview();
  }

  // ---- confirm ----------------------------------------------------------------------------
  function validIds(ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_ITEMS) return false;
    var seen = {};
    for (var i = 0; i < ids.length; i++) {
      if (typeof ids[i] !== 'string' || !ID_PATTERN.test(ids[i])) return false;
      var key = ids[i].toLowerCase();
      if (seen[key]) return false;
      seen[key] = true;
    }
    return true;
  }

  function dropEverything() {
    loadToken++; // nothing still on its way may draw
    sessionToken++;
    phase = 'gone';
    items = [];
    reviewIds = null;
    loading = false;
    submitting = false;
    clear(itemsTarget);
    clear(summaryTarget);
    clear(resultTarget);
    clear(messageTarget);
    countTarget.textContent = '';
  }

  function switchAccount(user) {
    sessionToken++; // an answer meant for the previous account is ignored
    pageUser = user;
    phase = 'review';
    submitting = false;
    reviewIds = null;
    loadReview();
  }

  async function onConfirm() {
    if (submitting || loading || phase !== 'review') return; // a request is already running
    submitting = true; // set at once, so a second click cannot start another request
    renderSummary();

    // 1. The guard again: still logged in, not an admin, and the same account as the review.
    var user = window.requireUser();
    if (!user) {
      dropEverything();
      return;
    }
    if (!sameUser(user, pageUser)) {
      switchAccount(user);
      return;
    }
    // 2. The cart again. If it is not what the review showed, refresh the review: the buyer confirms again.
    var ids = window.getCart();
    if (ids.length === 0) {
      submitting = false;
      window.location.replace(CART_PATH);
      return;
    }
    if (ids.join(',') !== reviewIds || !validIds(ids)) {
      submitting = false;
      await loadReview();
      showMessage('Your cart changed, so the review was refreshed. Please check it and confirm again.', 'warning');
      return;
    }

    var session = sessionToken;
    var sent = ids.slice();
    var outcome;
    try {
      outcome = { data: await window.api('/orders', { method: 'POST', body: { productIds: sent } }) };
    } catch (err) {
      outcome = { error: err };
    }
    if (session !== sessionToken) return; // the account changed meanwhile: this answer belongs to someone else

    var data = outcome.error ? (outcome.error instanceof window.ApiError ? outcome.error.data : null) : outcome.data;
    var results = data && typeof data === 'object' && Array.isArray(data.results) ? data.results : null;
    var completed = results !== null && (!outcome.error || outcome.error.status === 400);
    if (completed) {
      showResult(sent, results);
      return;
    }
    failWithoutResults(outcome.error || null);
  }

  // An error without per-item results: the cart is not touched and the buyer may try again.
  async function failWithoutResults(err) {
    submitting = false;
    var text = 'Your order could not be placed.';
    var detail = null;
    if (err instanceof window.ApiError) {
      if ((err.status === 0 || err.status === 429) && err.message) text = err.message;
      else if (err.status === 400 && err.message) text = err.message;
      var field = err.data && err.data.errors && typeof err.data.errors.productIds === 'string' ? err.data.errors.productIds : null;
      if (field) detail = field;
    }
    // The cart may have changed in another tab while the request ran: the review must not be stale.
    if (window.getCart().join(',') !== reviewIds) {
      await loadReview();
    } else {
      renderSummary();
    }
    showMessage(text + ' ' + AMBIGUOUS, 'danger', [{ href: ORDERS_PATH, text: 'My orders' }], detail);
  }

  // ---- the result -------------------------------------------------------------------------
  function showResult(sent, results) {
    // Results count only for ids that were really sent (letter case does not matter); the first one for an id wins.
    var byId = {};
    results.forEach(function (entry) {
      if (!entry || typeof entry !== 'object' || typeof entry.productId !== 'string') return;
      var key = entry.productId.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(byId, key)) byId[key] = entry;
    });
    var rows = sent.map(function (id) {
      var entry = Object.prototype.hasOwnProperty.call(byId, id.toLowerCase()) ? byId[id.toLowerCase()] : null;
      if (!entry) return { id: id, ok: false, text: NO_RESULT };
      if (entry.ok === true) return { id: id, ok: true, text: 'Order placed' };
      var message = typeof entry.message === 'string' && entry.message.trim() !== '' ? entry.message : FALLBACK_REASON;
      return { id: id, ok: false, text: message }; // the server's words, as they are
    });
    var okIds = rows
      .filter(function (row) {
        return row.ok;
      })
      .map(function (row) {
        return row.id;
      });

    // Only the ordered items leave the cart. Nothing is removed when every item failed.
    var removed = okIds.length > 0 ? window.removeMany(okIds) : 0;
    if (okIds.length > 0) refreshBadge();

    phase = 'done';
    submitting = false;
    loadToken++; // no earlier load may draw over the summary
    setReviewVisible(false);
    clear(itemsTarget); // the review is over: no Confirm button is left behind
    clear(summaryTarget);
    clear(messageTarget);
    clear(resultTarget);
    var failed = rows.length - okIds.length;
    countTarget.textContent = '';

    var box = make('div', 'ck-card');
    box.setAttribute('id', 'result-summary');
    box.appendChild(make('h2', 'h5 mb-2', 'Order summary'));
    var line = make('p', 'mb-3', okIds.length + (okIds.length === 1 ? ' order placed' : ' orders placed') + ', ' + failed + (failed === 1 ? ' item not ordered' : ' items not ordered'));
    line.setAttribute('id', 'result-counts');
    box.appendChild(line);
    var list = make('div', 'd-flex flex-column gap-2 mb-3');
    rows.forEach(function (row) {
      var entry = make('div', 'd-flex flex-wrap justify-content-between gap-2 border rounded p-2' + (row.ok ? '' : ' bg-light'));
      entry.setAttribute('data-id', row.id);
      entry.setAttribute('data-ok', row.ok ? 'true' : 'false');
      entry.appendChild(make('span', 'fw-semibold', titleOf(row.id)));
      entry.appendChild(make('span', row.ok ? 'badge text-bg-success' : 'text-danger', row.text));
      list.appendChild(entry);
    });
    box.appendChild(list);
    if (okIds.length > 0) box.appendChild(make('p', 'text-muted small', 'Payment is cash on pickup inside the campus. The seller will respond in My Orders.'));
    if (failed > 0) box.appendChild(make('p', 'text-muted small', 'Items that were not ordered are still in your cart.'));
    if (removed < okIds.length) box.appendChild(make('p', 'text-danger small', 'We could not update your cart in this browser. Please check it before ordering again.'));
    var links = make('div', 'd-flex flex-wrap gap-2');
    links.appendChild(link(ORDERS_PATH, 'My orders', 'btn btn-primary btn-sm'));
    links.appendChild(link(CART_PATH, 'Cart'));
    links.appendChild(link(PRODUCTS_PATH, 'Products'));
    box.appendChild(links);
    resultTarget.appendChild(box);
  }

  // ---- changes made in OTHER tabs ---------------------------------------------------------
  // The browser sends "storage" only to the tabs that did NOT make the change. Only two kinds of change matter;
  // every other key (and every other account's cart) is ignored.
  function onStorage(event) {
    var key = event ? event.key : null;
    if (key === null || ACCOUNT_KEYS.indexOf(key) !== -1) {
      var user = window.requireUser(); // logged out or an admin: it redirects, as on page load
      if (!user) {
        dropEverything();
        return;
      }
      if (phase === 'gone' || !sameUser(user, pageUser)) {
        switchAccount(user); // another account (or a login after a logout): its own cart, never the previous account's
        return;
      }
      if (key !== null) return; // same account: only a login refresh
    }
    if (key !== null && key !== CART_KEY_PREFIX + pageUser.id) return; // another account's cart or an unrelated key
    if (phase !== 'review' || submitting) return; // a finished summary stays; a running request is handled when it ends
    if (window.getCart().join(',') === reviewIds) return; // nothing new to load
    loadReview();
  }

  window.addEventListener('storage', onStorage);

  loadReview();
})();
