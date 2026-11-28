/* cart-page.js - the cart page (task 6.5, design 5.2, 5.12 and 6.3, requirements 5.5 and 5.6).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see cart.html).
 *   - requireUser(): a visitor is sent to login (and comes back here); an admin is sent to the home page. Nothing is
 *     read or drawn before that check passes.
 *   - The cart (cart.js) holds product ids only. Every title, price, image and status shown here comes from
 *     GET /api/products/:id, one request per cart item, all started together (a cart has 20 items at most).
 *   - Each item is one of:
 *       available    the product is for sale: counted in the total and allowed to go to checkout
 *       sold         status "sold": a Sold badge, not counted
 *       unavailable  the server answered 404 (deleted, unknown, or its seller is blocked, design 5.12): "No longer
 *                    available", not counted
 *       own          the caller is the seller: "Your own listing", not counted
 *       error        any other failure (no network, 429, 5xx, an unreadable answer): "Could not be loaded" with a
 *                    Retry button. It is NOT called unavailable. While one remains, checkout is disabled.
 *   - Remove works for every kind of item. It re-reads the cart first, so a cart changed in another tab is respected.
 *     Nothing is ever removed silently.
 *   - The total adds up the current server prices of the available items only. It is advice for the buyer: the server
 *     reads the real prices when the order is placed. No price is passed to checkout.
 *   - "Go to checkout" is a plain link to /checkout.html (built in task 6.6). It is switched off when nothing can be
 *     ordered or while an item failed to load.
 *   - Stale answers (an older load, or a retry for an item that was removed or retried again) are ignored.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var pageUser = window.requireUser();
  if (!pageUser) return; // a visitor or an admin is on the way somewhere else

  var PLACEHOLDER = '/img/placeholder.png';
  // The storage keys, exactly as auth.js and cart.js write them ("campuskart_cart_" + the user's id).
  var ACCOUNT_KEYS = ['campuskart_token', 'campuskart_user'];
  var CART_KEY_PREFIX = 'campuskart_cart_';
  var CHECKOUT_PATH = '/checkout.html';

  var itemsTarget = document.getElementById('cart-items');
  var summaryTarget = document.getElementById('cart-summary');
  var countTarget = document.getElementById('cart-count');

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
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

  // ---- state ------------------------------------------------------------------------------
  // items: [{ id, state, product, busy, token }] in cart order. `token` counts the requests made for this item, so only
  // the newest answer is used. `loadToken` does the same for a whole-page load.
  var items = [];
  var loadToken = 0;
  var tokenSource = 0;
  var loadedIds = null; // the cart (as text) that the newest load was started for

  function findItem(id) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }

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
    var user = window.getUser();
    var sellerId = product.seller && typeof product.seller._id === 'string' ? product.seller._id.toLowerCase() : null;
    if (user && sellerId && sellerId === String(user.id).toLowerCase()) return { state: 'own', product: product };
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

  // ---- rendering --------------------------------------------------------------------------
  var STATE_LABEL = { sold: 'Sold', unavailable: 'No longer available', own: 'Your own listing', error: 'Could not be loaded' };
  var STATE_BADGE = { sold: 'status-badge status-sold', unavailable: 'status-badge status-rejected', own: 'badge text-bg-secondary', error: 'badge text-bg-warning' };

  function buildItem(item) {
    var row = make('div', 'ck-card d-flex flex-wrap gap-3 align-items-start mb-3' + (item.state === 'available' ? '' : ' bg-light'));
    row.setAttribute('data-id', item.id);
    row.setAttribute('data-state', item.state);
    var product = item.product;
    var dim = item.state === 'sold' || item.state === 'unavailable' || item.state === 'own' ? ' opacity-50' : '';

    var image = make('img', 'rounded border flex-shrink-0' + dim);
    image.setAttribute('src', product ? safeImagePath(product.image) : PLACEHOLDER);
    image.setAttribute('alt', product && typeof product.title === 'string' ? product.title : '');
    image.setAttribute('width', '96');
    image.setAttribute('height', '72');
    row.appendChild(image);

    var body = make('div', 'flex-grow-1');
    var titleText = product && typeof product.title === 'string' ? product.title : item.state === 'unavailable' ? 'Item no longer available' : 'Item could not be loaded';
    var title;
    if (product && typeof product._id === 'string' && /^[a-f0-9]{24}$/i.test(product._id)) {
      title = make('a', 'h6 d-block mb-1 text-decoration-none' + dim, titleText);
      title.setAttribute('href', '/product.html?id=' + encodeURIComponent(product._id));
    } else {
      title = make('div', 'h6 mb-1' + dim, titleText);
    }
    body.appendChild(title);

    if (product) {
      var meta = [];
      if (product.condition) meta.push(String(product.condition));
      if (product.category) meta.push(String(product.category));
      if (meta.length > 0) body.appendChild(make('div', 'text-muted small' + dim, meta.join(' / ')));
      body.appendChild(make('div', 'fw-bold' + dim, window.formatPrice(product.price)));
    }

    var badges = make('div', 'd-flex flex-wrap gap-2 mt-2');
    if (item.state === 'available') badges.appendChild(make('span', 'badge text-bg-success', 'Available'));
    else badges.appendChild(make('span', STATE_BADGE[item.state], STATE_LABEL[item.state]));
    if (item.state === 'own' && product && product.status === 'sold') badges.appendChild(make('span', 'status-badge status-sold', 'Sold'));
    body.appendChild(badges);
    if (item.state === 'error') body.appendChild(make('div', 'text-muted small mt-1', 'We could not check this item. Retry, or remove it.'));
    row.appendChild(body);

    var actions = make('div', 'd-flex flex-column gap-2');
    if (item.state === 'error') {
      var retry = make('button', 'btn btn-outline-primary btn-sm', item.busy ? 'Retrying...' : 'Retry');
      retry.type = 'button';
      retry.setAttribute('data-action', 'retry');
      if (item.busy) retry.disabled = true;
      retry.addEventListener('click', function () {
        onRetry(item.id);
      });
      actions.appendChild(retry);
    }
    var remove = make('button', 'btn btn-outline-danger btn-sm', 'Remove');
    remove.type = 'button';
    remove.setAttribute('data-action', 'remove');
    if (item.busy) remove.disabled = true;
    remove.addEventListener('click', function () {
      onRemove(item.id);
    });
    actions.appendChild(remove);
    row.appendChild(actions);
    return row;
  }

  function renderSummary() {
    clear(summaryTarget);
    var available = items.filter(function (item) {
      return item.state === 'available';
    });
    var failed = items.filter(function (item) {
      return item.state === 'error';
    }).length;
    var skipped = items.length - available.length - failed;
    var total = 0;
    available.forEach(function (item) {
      if (typeof item.product.price === 'number' && isFinite(item.product.price)) total += item.product.price;
    });

    var box = make('div', 'ck-card');
    box.appendChild(make('h2', 'h5 mb-3', 'Summary'));
    var countRow = make('div', 'd-flex justify-content-between mb-1');
    countRow.appendChild(make('span', '', 'Items you can order'));
    var countValue = make('span', '', String(available.length));
    countValue.setAttribute('id', 'summary-count');
    countRow.appendChild(countValue);
    box.appendChild(countRow);
    var totalRow = make('div', 'd-flex justify-content-between fw-bold mb-3');
    totalRow.appendChild(make('span', '', 'Total'));
    var totalValue = make('span', '', window.formatPrice(total));
    totalValue.setAttribute('id', 'summary-total');
    totalRow.appendChild(totalValue);
    box.appendChild(totalRow);
    if (skipped > 0) box.appendChild(make('div', 'text-muted small mb-2', skipped + (skipped === 1 ? ' item is' : ' items are') + ' not counted (sold, no longer available or your own listing).'));
    box.appendChild(make('div', 'text-muted small mb-3', 'The final price is confirmed when you place the order. Payment is cash on pickup.'));

    var blocked = available.length === 0 || failed > 0;
    var checkout = make('a', 'btn btn-primary w-100' + (blocked ? ' disabled' : ''), 'Go to checkout');
    checkout.setAttribute('id', 'checkout-link');
    if (blocked) {
      checkout.setAttribute('aria-disabled', 'true');
      checkout.setAttribute('tabindex', '-1');
      checkout.addEventListener('click', function (event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
      });
    } else {
      checkout.setAttribute('href', CHECKOUT_PATH);
    }
    box.appendChild(checkout);
    if (failed > 0) box.appendChild(make('div', 'text-danger small mt-2', 'Some items could not be loaded. Retry or remove them to continue.'));
    else if (available.length === 0) box.appendChild(make('div', 'text-muted small mt-2', 'There is nothing in your cart that can be ordered.'));
    summaryTarget.appendChild(box);
  }

  function render() {
    countTarget.textContent = items.length === 0 ? '' : items.length === 1 ? '1 item' : items.length + ' items';
    if (items.length === 0) {
      clear(summaryTarget);
      window.showEmpty(itemsTarget, 'Your cart is empty.', { text: 'Browse products', href: '/products.html' });
      return;
    }
    clear(itemsTarget);
    items.forEach(function (item) {
      itemsTarget.appendChild(buildItem(item));
    });
    renderSummary();
  }

  // ---- loading ----------------------------------------------------------------------------
  async function loadAll() {
    var mine = ++loadToken; // this also makes every older, still pending load out of date
    var ids = window.getCart();
    loadedIds = ids.join(',');
    if (ids.length === 0) {
      items = [];
      render();
      return;
    }
    clear(summaryTarget);
    countTarget.textContent = '';
    window.showLoading(itemsTarget, 'Loading your cart...');
    var outcomes = await Promise.all(ids.map(fetchOne));
    if (mine !== loadToken) return; // a newer load was started: this answer is out of date
    items = ids.map(function (id, index) {
      var result = classify(outcomes[index]);
      return { id: id, state: result.state, product: result.product, busy: false, token: ++tokenSource };
    });
    render();
  }

  // ---- retry ------------------------------------------------------------------------------
  async function onRetry(id) {
    var item = findItem(id);
    if (!item || item.state !== 'error' || item.busy) return; // already running, or no longer a failed item
    item.busy = true;
    var mine = (item.token = ++tokenSource);
    render();
    var outcome = await fetchOne(id);
    var current = findItem(id);
    if (!current || current !== item || current.token !== mine) return; // removed, or retried again: ignore this answer
    var result = classify(outcome);
    item.state = result.state;
    item.product = result.product;
    item.busy = false;
    render();
    if (result.state === 'error') window.toast('This item still could not be loaded. Please try again.', 'danger');
  }

  // ---- remove -----------------------------------------------------------------------------
  function onRemove(id) {
    var item = findItem(id);
    if (!item || item.busy) return; // already being handled
    item.busy = true;
    item.token = ++tokenSource; // any answer still on its way for this item is now out of date
    // Read the cart again: another tab may have changed it since this page was drawn.
    if (window.getCart().indexOf(id) === -1) {
      items = items.filter(function (entry) {
        return entry !== item;
      });
      render();
      refreshBadge();
      window.toast('That item was already removed from your cart.', 'info');
      return;
    }
    if (!window.removeFromCart(id)) {
      item.busy = false;
      render();
      window.toast('We could not update your cart. Please check your browser settings and try again.', 'danger');
      return;
    }
    items = items.filter(function (entry) {
      return entry !== item;
    });
    render();
    refreshBadge();
    window.toast('Removed from your cart', 'success');
  }

  // ---- changes made in OTHER tabs ---------------------------------------------------------
  // The browser sends "storage" only to the tabs that did NOT make the change, so this page's own Remove never comes
  // back here. Only two kinds of change matter; every other key is ignored:
  //   - the login (campuskart_token / campuskart_user, or the whole storage cleared): the account may have changed;
  //   - this account's own cart key.
  // A cart change starts a normal load. loadAll() takes a new loadToken, so a load that is still waiting for answers
  // can no longer draw its (older) cart. A load is skipped when the cart is the one the newest load already covers.
  function onStorage(event) {
    var key = event ? event.key : null;
    if (key === null || ACCOUNT_KEYS.indexOf(key) !== -1) {
      var user = window.requireUser(); // logged out or an admin: it redirects, as on page load
      if (!user) {
        loadToken++; // nothing still on its way may draw the previous account's cart
        items = [];
        loadedIds = null;
        clear(itemsTarget);
        clear(summaryTarget);
        countTarget.textContent = '';
        return;
      }
      if (String(user.id).toLowerCase() !== String(pageUser.id).toLowerCase()) {
        pageUser = user; // another account: show that account's own cart, never the previous one's
        loadedIds = null;
        loadAll();
        return;
      }
      if (key !== null) return; // same account: only a login refresh
    }
    if (key !== null && key !== CART_KEY_PREFIX + pageUser.id) return; // another account's cart or an unrelated key
    if (window.getCart().join(',') === loadedIds) return; // nothing new to load
    loadAll();
  }

  window.addEventListener('storage', onStorage);

  loadAll();
})();
