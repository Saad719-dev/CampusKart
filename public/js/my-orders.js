/* my-orders.js - the "My orders" page for the BUYER (task 6.7, design 4.5, 5.11 and 6.3, requirements 6.7, 6.8, 12.7).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see my-orders.html).
 *   - requireUser(): a visitor is sent to login (and comes back here); an admin is sent to the home page.
 *   - GET /api/orders/mine lists ONLY the caller's own orders, newest first (the server's order), 12 per page.
 *     The page number lives in the address (?page=N).
 *   - Each order shows: the product image, the snapshot title, the snapshot price, the order date, a status badge,
 *     the seller's name (and department when the API sends it) and, ONLY when the API sends one, the seller's phone
 *     (the server adds it for Accepted and Completed orders only). A "Resolved by admin" label shows only when
 *     resolvedByAdmin is exactly true.
 *   - product === null means the product was deleted: the snapshot title and the generic image are shown and there is
 *     no link to a product page.
 *   - A buyer has no Accept, Reject or Complete buttons: those belong to the seller (incoming-orders.html).
 *   - Loading, empty (with a link to Products), error (with Retry) and "page does not exist" states. Stale answers are
 *     ignored.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  if (!window.requireUser()) return; // a visitor or an admin is on the way somewhere else

  var PAGE_PATH = '/my-orders.html';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var PLACEHOLDER = '/img/placeholder.png';
  var LOAD_ERROR = 'We could not load your orders. Please try again.';
  // api.js messages for these statuses are written for users (network problem, rate limit), so they are shown.
  var SHOW_API_MESSAGE = [0, 429];
  var STATUS_CLASS = { Pending: 'status-pending', Accepted: 'status-accepted', Rejected: 'status-rejected', Completed: 'status-completed' };

  function byId(id) {
    return document.getElementById(id);
  }

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  var resultsTarget = byId('orders-results');
  var paginationTarget = byId('pagination');
  var countTarget = byId('order-count');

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

  function validId(value) {
    return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
  }

  function text(value) {
    return typeof value === 'string' ? value : '';
  }

  // ---- the address (page number) ----------------------------------------------------------
  function readPage() {
    var value = new URLSearchParams(window.location.search).get('page');
    var raw = typeof value === 'string' ? value.trim() : '';
    return /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) >= 1 ? Number(raw) : 1;
  }

  function pageUrl(page) {
    return page > 1 ? PAGE_PATH + '?page=' + page : PAGE_PATH;
  }

  var currentPage = readPage();

  // Keeps the address in step with the page that is shown, without a reload.
  function syncAddress(page) {
    if (window.history && typeof window.history.replaceState === 'function') window.history.replaceState(null, '', pageUrl(page));
  }

  function setCount(total) {
    countTarget.textContent = total === null ? '' : total === 1 ? '1 order' : total + ' orders';
  }

  // ---- pagination -------------------------------------------------------------------------
  function pageItem(list, label, targetPage, kind, ariaLabel) {
    var item = make('li', 'page-item' + (kind === 'disabled' || kind === 'gap' ? ' disabled' : '') + (kind === 'active' ? ' active' : ''));
    if (kind === 'disabled' || kind === 'gap') {
      var span = make('span', 'page-link', label);
      if (kind === 'disabled') span.setAttribute('aria-disabled', 'true');
      item.appendChild(span);
    } else {
      var anchor = make('a', 'page-link', label);
      anchor.setAttribute('href', pageUrl(targetPage));
      if (ariaLabel) anchor.setAttribute('aria-label', ariaLabel);
      if (kind === 'active') anchor.setAttribute('aria-current', 'page');
      item.appendChild(anchor);
    }
    list.appendChild(item);
  }

  function renderPagination(page, totalPages) {
    clear(paginationTarget);
    if (totalPages <= 1) return;
    var list = make('ul', 'pagination justify-content-center flex-wrap mb-0');
    pageItem(list, 'Previous', page - 1, page <= 1 ? 'disabled' : 'link', 'Previous page');
    var wanted = [1, totalPages];
    for (var n = page - PAGE_WINDOW; n <= page + PAGE_WINDOW; n++) {
      if (n >= 1 && n <= totalPages) wanted.push(n);
    }
    var pages = wanted
      .filter(function (value, index) {
        return wanted.indexOf(value) === index;
      })
      .sort(function (a, b) {
        return a - b;
      });
    var previous = 0;
    pages.forEach(function (number) {
      if (number - previous === 2) pageItem(list, String(previous + 1), previous + 1, previous + 1 === page ? 'active' : 'link', 'Page ' + (previous + 1));
      else if (number - previous > 2) pageItem(list, '...', 0, 'gap');
      pageItem(list, String(number), number, number === page ? 'active' : 'link', 'Page ' + number);
      previous = number;
    });
    pageItem(list, 'Next', page + 1, page >= totalPages ? 'disabled' : 'link', 'Next page');
    paginationTarget.appendChild(list);
  }

  // ---- one order --------------------------------------------------------------------------
  function buildOrder(order) {
    var card = make('div', 'ck-card d-flex flex-wrap gap-3 align-items-start mb-3');
    card.setAttribute('data-id', order._id);
    var product = order.product && typeof order.product === 'object' ? order.product : null; // null = deleted

    var image = make('img', 'rounded border flex-shrink-0');
    image.setAttribute('src', product ? safeImagePath(product.image) : PLACEHOLDER);
    image.setAttribute('alt', text(order.productTitle));
    image.setAttribute('width', '96');
    image.setAttribute('height', '72');
    card.appendChild(image);

    var body = make('div', 'flex-grow-1');
    var title;
    if (product && validId(product._id)) {
      title = make('a', 'h6 d-block mb-1 text-decoration-none', text(order.productTitle));
      title.setAttribute('href', '/product.html?id=' + encodeURIComponent(product._id));
    } else {
      title = make('div', 'h6 mb-1', text(order.productTitle)); // deleted product: the snapshot title, no link
    }
    body.appendChild(title);
    body.appendChild(make('div', 'fw-bold', window.formatPrice(order.price)));
    var posted = window.formatDate(order.createdAt);
    if (posted) body.appendChild(make('div', 'text-muted small', 'Ordered ' + posted));

    var seller = order.seller && typeof order.seller === 'object' ? order.seller : {};
    var who = 'Seller: ' + text(seller.name);
    if (typeof seller.department === 'string' && seller.department !== '') who += ' (' + seller.department + ')';
    body.appendChild(make('div', 'small mt-1', who));
    // Only what the server sent: it adds the phone for Accepted and Completed orders and never otherwise.
    if (typeof seller.phone === 'string' && seller.phone !== '') body.appendChild(make('div', 'small fw-semibold', 'Seller phone: ' + seller.phone));
    if (!product) body.appendChild(make('div', 'text-muted small', 'This product is no longer listed.'));
    card.appendChild(body);

    var side = make('div', 'd-flex flex-column align-items-end gap-2');
    var badge = STATUS_CLASS[order.status] ? make('span', 'status-badge ' + STATUS_CLASS[order.status], order.status) : make('span', 'badge text-bg-secondary', text(order.status));
    badge.setAttribute('data-role', 'status');
    side.appendChild(badge);
    if (order.resolvedByAdmin === true) {
      var resolved = make('span', 'badge text-bg-info', 'Resolved by admin');
      resolved.setAttribute('data-role', 'resolved');
      side.appendChild(resolved);
    }
    card.appendChild(side);
    return card;
  }

  // ---- states and rendering ---------------------------------------------------------------
  function showError(err) {
    clear(resultsTarget);
    clear(paginationTarget);
    setCount(null);
    var box = make('div', 'text-center py-4');
    var alert = make('div', 'alert alert-danger d-inline-block');
    alert.setAttribute('role', 'alert');
    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    alert.textContent = known ? err.message : LOAD_ERROR;
    var retry = make('button', 'btn btn-outline-primary btn-sm d-block mx-auto', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', function () {
      loadList(currentPage);
    });
    box.appendChild(alert);
    box.appendChild(retry);
    resultsTarget.appendChild(box);
  }

  function showBeyondLastPage(totalPages) {
    clear(resultsTarget);
    var box = make('div', 'text-center py-4');
    var info = make('div', 'alert alert-info d-inline-block');
    info.textContent = 'Page ' + currentPage + ' does not exist. You have ' + totalPages + (totalPages === 1 ? ' page' : ' pages') + ' of orders.';
    var anchor = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    anchor.setAttribute('href', pageUrl(totalPages));
    box.appendChild(info);
    box.appendChild(anchor);
    resultsTarget.appendChild(box);
  }

  function renderList(data) {
    clear(resultsTarget);
    var list = make('div', '');
    data.items.forEach(function (order) {
      if (order && typeof order === 'object' && validId(order._id)) list.appendChild(buildOrder(order));
    });
    resultsTarget.appendChild(list);
  }

  var request = 0;

  async function loadList(page) {
    var mine = ++request;
    currentPage = page;
    clear(paginationTarget);
    setCount(null);
    window.showLoading(resultsTarget, 'Loading your orders...');
    try {
      var data = await window.api('/orders/mine' + (page > 1 ? '?page=' + page : ''));
      if (mine !== request) return; // a newer request was started: this answer is out of date
      var valid = data && Array.isArray(data.items) && typeof data.total === 'number' && typeof data.totalPages === 'number';
      if (!valid) {
        showError(null);
        return;
      }
      setCount(data.total);
      if (data.total === 0) {
        if (page > 1) syncAddress(1);
        currentPage = 1;
        window.showEmpty(resultsTarget, 'You have not placed any orders yet.', { text: 'Browse products', href: '/products.html' });
        return;
      }
      if (data.items.length === 0 && page > data.totalPages) {
        showBeyondLastPage(data.totalPages);
        return;
      }
      renderList(data);
      renderPagination(page, data.totalPages);
    } catch (err) {
      if (mine !== request) return;
      showError(err);
    }
  }

  loadList(currentPage);
})();
