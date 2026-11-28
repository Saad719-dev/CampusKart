/* admin-products.js - the admin products page (task 7.7, design 6.3 and 5.5, requirements 12.1 and 12.2).
 *
 * Loaded as /admin/js/admin-products.js after /js/api.js, /js/auth.js, /js/ui.js and /js/layout.js (design 2).
 *   - requireAdmin(): a visitor is sent to login (and comes back here), a normal user is sent to the home page. Nothing is
 *     requested or drawn before that check passes. (The page file is public; the API is what refuses non-admins.)
 *   - GET /api/admin/products?status&q&page lists ALL products, newest first, 12 per page, the products of blocked sellers
 *     included. The status filter (All / Available / Sold), the search text (title and description) and the page number
 *     live in the address. The search runs when the form is submitted (Enter or the Search button); the status select
 *     applies at once.
 *   - Each row shows the image, title, category, price, condition, status, the seller (name and e-mail, or "Unknown
 *     seller" when the seller record is missing), a "Seller blocked" badge and the date.
 *   - The title links to the public product page ONLY when the seller exists and is not blocked (a blocked seller's
 *     product is a 404 for everyone). Otherwise it is plain text.
 *   - There is NO Edit control: an admin never edits another user's listing (requirement 12.2). The only action is Delete.
 *   - Delete: confirmAction() first (cancel sends nothing), then DELETE /api/products/:id. It works even when the product
 *     has an Accepted order (that order keeps its saved details); Pending orders are rejected and the image file is
 *     removed by the server. The button is locked while the request runs (and stays locked across reloads). After a
 *     success, or a 400 / 403 / 404 / 409 answer, the list is loaded again; an emptied last page moves back.
 *   - The server's own message is shown for every API error; these answers never log the admin out.
 *   - Loading, empty, error (with Retry) and "page does not exist" states. Stale answers are ignored.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var me = window.requireAdmin();
  if (!me) return; // a visitor or a normal user is on the way somewhere else

  var PAGE_PATH = '/admin/products.html';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var PLACEHOLDER = '/img/placeholder.png';
  var STATUSES = ['available', 'sold'];
  var LOAD_ERROR = 'We could not load the products. Please try again.';
  var ACTION_ERROR = 'The product could not be deleted. Please try again.';
  // api.js messages for these statuses are written for users (network problem, rate limit), so they are shown.
  var SHOW_API_MESSAGE = [0, 429];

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

  function text(value) {
    return typeof value === 'string' ? value : '';
  }

  function validId(value) {
    return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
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

  var resultsTarget = byId('products-results');
  var paginationTarget = byId('pagination');
  var countTarget = byId('product-count');
  var filterForm = byId('filter-form');
  var statusSelect = byId('status-select');
  var searchInput = byId('search-input');

  // ---- the address (status, search text, page) --------------------------------------------
  function readParams() {
    var params = new URLSearchParams(window.location.search);
    var rawPage = params.get('page');
    var pageText = typeof rawPage === 'string' ? rawPage.trim() : '';
    var page = /^\d+$/.test(pageText) && Number.isSafeInteger(Number(pageText)) && Number(pageText) >= 1 ? Number(pageText) : 1;
    var rawQ = params.get('q');
    var rawStatus = params.get('status');
    return { q: typeof rawQ === 'string' ? rawQ.trim() : '', status: STATUSES.indexOf(rawStatus) !== -1 ? rawStatus : '', page: page };
  }

  function pageUrl(status, q, page) {
    var params = new URLSearchParams();
    if (status) params.set('status', status);
    if (q) params.set('q', q);
    if (page > 1) params.set('page', String(page));
    var query = params.toString();
    return query ? PAGE_PATH + '?' + query : PAGE_PATH;
  }

  var initial = readParams();
  var currentStatus = initial.status;
  var currentQ = initial.q;
  var currentPage = initial.page;
  statusSelect.value = currentStatus;
  searchInput.value = currentQ;

  function syncAddress(page) {
    if (window.history && typeof window.history.replaceState === 'function') window.history.replaceState(null, '', pageUrl(currentStatus, currentQ, page));
  }

  function setCount(total) {
    if (total === null) countTarget.textContent = '';
    else countTarget.textContent = (total === 1 ? '1 product' : total + ' products') + (currentQ || currentStatus ? ' found' : '');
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
      anchor.setAttribute('href', pageUrl(currentStatus, currentQ, targetPage));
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

  // ---- one row ----------------------------------------------------------------------------
  var busyIds = {}; // product ids with a delete in flight: their button stays disabled, even after a reload
  var rowButtons = {}; // product id -> its Delete button on the page now (rebuilt with every list)

  function buildRow(product) {
    var row = make('tr');
    row.setAttribute('data-id', product._id);
    var seller = product.seller && typeof product.seller === 'object' ? product.seller : null; // null = no seller record
    var sellerBlocked = !!seller && seller.isBlocked === true;

    var imageCell = make('td');
    var image = make('img', 'rounded border');
    image.setAttribute('src', safeImagePath(product.image));
    image.setAttribute('alt', text(product.title));
    image.setAttribute('width', '64');
    image.setAttribute('height', '48');
    imageCell.appendChild(image);
    row.appendChild(imageCell);

    var titleCell = make('td', 'fw-semibold');
    // The public page answers 404 for a blocked seller's product, so a link is only offered when it can work.
    if (seller && !sellerBlocked) {
      var link = make('a', 'text-decoration-none', text(product.title));
      link.setAttribute('href', '/product.html?id=' + encodeURIComponent(product._id));
      titleCell.appendChild(link);
    } else {
      titleCell.textContent = text(product.title);
    }
    row.appendChild(titleCell);

    row.appendChild(make('td', '', text(product.category)));
    row.appendChild(make('td', 'text-nowrap', window.formatPrice(product.price)));
    row.appendChild(make('td', '', text(product.condition)));

    var statusCell = make('td');
    var sold = product.status === 'sold';
    var status = make('span', sold ? 'status-badge status-sold' : 'badge text-bg-success', sold ? 'Sold' : 'Available');
    status.setAttribute('data-role', 'status');
    statusCell.appendChild(status);
    row.appendChild(statusCell);

    var sellerCell = make('td');
    sellerCell.setAttribute('data-role', 'seller');
    if (seller) {
      sellerCell.appendChild(make('div', '', text(seller.name)));
      sellerCell.appendChild(make('div', 'text-muted small', text(seller.email)));
    } else {
      sellerCell.appendChild(make('div', 'text-muted', 'Unknown seller'));
    }
    if (sellerBlocked) {
      var blocked = make('span', 'status-badge status-rejected', 'Seller blocked');
      blocked.setAttribute('data-role', 'seller-blocked');
      sellerCell.appendChild(blocked);
    }
    row.appendChild(sellerCell);

    row.appendChild(make('td', 'text-nowrap', window.formatDate(product.createdAt)));

    // The only action: Delete. There is no Edit control for an admin (requirement 12.2).
    var actions = make('td', 'text-nowrap');
    var remove = make('button', 'btn btn-outline-danger btn-sm', 'Delete');
    remove.type = 'button';
    remove.setAttribute('data-action', 'delete');
    rowButtons[product._id] = remove;
    if (busyIds[product._id]) remove.disabled = true;
    remove.addEventListener('click', function () {
      onDelete(product);
    });
    actions.appendChild(remove);
    row.appendChild(actions);
    return row;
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
    info.textContent = 'Page ' + currentPage + ' does not exist. There ' + (totalPages === 1 ? 'is 1 page' : 'are ' + totalPages + ' pages') + ' of products.';
    var anchor = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    anchor.setAttribute('href', pageUrl(currentStatus, currentQ, totalPages));
    box.appendChild(info);
    box.appendChild(anchor);
    resultsTarget.appendChild(box);
  }

  function renderTable(data) {
    clear(resultsTarget);
    rowButtons = {};
    var wrapper = make('div', 'table-responsive');
    var table = make('table', 'table table-hover align-middle');
    var head = make('thead');
    var headRow = make('tr');
    ['Image', 'Title', 'Category', 'Price', 'Condition', 'Status', 'Seller', 'Listed', 'Actions'].forEach(function (label) {
      var cell = make('th', '', label);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = make('tbody');
    data.items.forEach(function (product) {
      if (product && typeof product === 'object' && validId(product._id)) body.appendChild(buildRow(product));
    });
    table.appendChild(body);
    wrapper.appendChild(table);
    resultsTarget.appendChild(wrapper);
  }

  var request = 0;

  // `afterAction`: the list is being refreshed after a change, so a page that became empty moves back by itself.
  async function loadList(page, afterAction) {
    var mine = ++request;
    currentPage = page;
    clear(paginationTarget);
    setCount(null);
    window.showLoading(resultsTarget, 'Loading products...');
    var query = [];
    if (currentStatus) query.push('status=' + encodeURIComponent(currentStatus));
    if (currentQ) query.push('q=' + encodeURIComponent(currentQ));
    if (page > 1) query.push('page=' + page);
    try {
      var data = await window.api('/admin/products' + (query.length ? '?' + query.join('&') : ''));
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
        var filtered = currentQ || currentStatus;
        window.showEmpty(resultsTarget, filtered ? 'No products match these filters.' : 'There are no products yet.', filtered ? { text: 'Clear filters', href: PAGE_PATH } : undefined);
        return;
      }
      if (data.items.length === 0 && page > data.totalPages) {
        if (afterAction) {
          syncAddress(data.totalPages);
          loadList(data.totalPages, true); // the page that was open no longer exists: show the last valid one
          return;
        }
        showBeyondLastPage(data.totalPages);
        return;
      }
      renderTable(data);
      renderPagination(page, data.totalPages);
    } catch (err) {
      if (mine !== request) return;
      showError(err);
    }
  }

  // ---- delete -----------------------------------------------------------------------------
  // The server's own message is shown for every API error; only a missing message gets the generic text.
  function actionMessage(err) {
    if (!(err instanceof window.ApiError) || typeof err.message !== 'string' || err.message.trim() === '') return { text: ACTION_ERROR, type: 'danger' };
    return { text: err.message, type: err.status === 409 ? 'warning' : err.status === 404 ? 'info' : 'danger' };
  }

  function setRowBusy(id, busy) {
    if (rowButtons[id]) rowButtons[id].disabled = busy;
  }

  async function onDelete(product) {
    var id = product._id;
    if (busyIds[id]) return; // a request for this product is already running: no second question either
    var title = text(product.title) || 'this product';
    var message =
      'Delete "' + title + '"?\n\n' +
      '- The product is removed for good.\n' +
      '- Its Pending orders will be rejected.\n' +
      '- An Accepted order stays in the order history with its saved details.\n' +
      '- The product image will be deleted.\n\n' +
      'This cannot be undone.';
    if (!window.confirmAction(message)) return;

    busyIds[id] = true; // set at once, so a second click cannot start another request
    setRowBusy(id, true);
    var reload = false;
    try {
      await window.api('/products/' + encodeURIComponent(id), { method: 'DELETE' });
      window.toast('Product deleted', 'success');
      reload = true;
    } catch (err) {
      var shown = actionMessage(err);
      window.toast(shown.text, shown.type);
      // The product changed under us (already deleted, ...): show what the server says now.
      if (err instanceof window.ApiError && (err.status === 400 || err.status === 403 || err.status === 404 || err.status === 409)) reload = true;
    }
    delete busyIds[id];
    if (reload) await loadList(currentPage, true);
    else setRowBusy(id, false);
  }

  // ---- filters ----------------------------------------------------------------------------
  function applyFilters() {
    currentStatus = STATUSES.indexOf(statusSelect.value) !== -1 ? statusSelect.value : '';
    currentQ = searchInput.value.trim();
    syncAddress(1);
    loadList(1, false);
  }

  filterForm.addEventListener('submit', function (event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    applyFilters();
  });
  statusSelect.addEventListener('change', applyFilters);

  loadList(currentPage, false);
})();
