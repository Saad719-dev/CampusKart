/* admin-orders.js - the admin orders page (task 7.7, design 6.3, 5.11 and 5.13, requirements 12.3 and 12.7).
 *
 * Loaded as /admin/js/admin-orders.js after /js/api.js, /js/auth.js, /js/ui.js and /js/layout.js (design 2).
 *   - requireAdmin(): a visitor is sent to login (and comes back here), a normal user is sent to the home page. Nothing is
 *     requested or drawn before that check passes. (The page file is public; the API is what refuses non-admins.)
 *   - GET /api/admin/orders?status&needsAction&page lists ALL orders, newest first, 12 per page. The status filter and the
 *     "Needs admin action" checkbox apply together (AND) as soon as they change, and live in the address with the page.
 *   - Each row shows the product title, price, buyer, seller (a "Blocked" mark when that account is blocked), status,
 *     date, a "Needs admin action" badge only when needsAction is true and a "Resolved by admin" label only when
 *     resolvedByAdmin is true. The live name is used while the account exists, the saved snapshot name when it is gone.
 *     The API sends no phone number, e-mail or product object, and none is shown.
 *   - Orders are read-only EXCEPT the stuck ones (an Accepted order whose seller is blocked): those, and only those, get
 *     two buttons, "Resolve as Completed" and "Resolve as Rejected". Each one asks confirmAction() first (cancel sends
 *     nothing) and then sends PUT /api/admin/orders/:id/resolve with { status } and nothing else.
 *   - An order's buttons are locked while its request runs (and stay locked across reloads). After a success, or a
 *     400 / 404 / 409 answer, the list is loaded again (the order then shows "Resolved by admin" and no buttons). The
 *     server's own message is shown for every API error, for example "Order is not a stuck order"; these answers never log
 *     the admin out.
 *   - Loading, empty, error (with Retry) and "page does not exist" states. Stale answers are ignored.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var me = window.requireAdmin();
  if (!me) return; // a visitor or a normal user is on the way somewhere else

  var PAGE_PATH = '/admin/orders.html';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var STATUSES = ['Pending', 'Accepted', 'Rejected', 'Completed'];
  var STATUS_CLASS = { Pending: 'status-pending', Accepted: 'status-accepted', Rejected: 'status-rejected', Completed: 'status-completed' };
  var LOAD_ERROR = 'We could not load the orders. Please try again.';
  var ACTION_ERROR = 'The order could not be resolved. Please try again.';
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

  var resultsTarget = byId('orders-results');
  var paginationTarget = byId('pagination');
  var countTarget = byId('order-count');
  var statusSelect = byId('status-select');
  var needsActionBox = byId('needs-action');

  // ---- the address (status, needsAction, page) --------------------------------------------
  function readParams() {
    var params = new URLSearchParams(window.location.search);
    var rawPage = params.get('page');
    var pageText = typeof rawPage === 'string' ? rawPage.trim() : '';
    var page = /^\d+$/.test(pageText) && Number.isSafeInteger(Number(pageText)) && Number(pageText) >= 1 ? Number(pageText) : 1;
    var rawStatus = params.get('status');
    return { status: STATUSES.indexOf(rawStatus) !== -1 ? rawStatus : '', needsAction: params.get('needsAction') === 'true', page: page };
  }

  function pageUrl(status, needsAction, page) {
    var params = new URLSearchParams();
    if (status) params.set('status', status);
    if (needsAction) params.set('needsAction', 'true');
    if (page > 1) params.set('page', String(page));
    var query = params.toString();
    return query ? PAGE_PATH + '?' + query : PAGE_PATH;
  }

  var initial = readParams();
  var currentStatus = initial.status;
  var currentNeedsAction = initial.needsAction;
  var currentPage = initial.page;
  statusSelect.value = currentStatus;
  needsActionBox.checked = currentNeedsAction;

  function syncAddress(page) {
    if (window.history && typeof window.history.replaceState === 'function') window.history.replaceState(null, '', pageUrl(currentStatus, currentNeedsAction, page));
  }

  function setCount(total) {
    if (total === null) countTarget.textContent = '';
    else countTarget.textContent = (total === 1 ? '1 order' : total + ' orders') + (currentStatus || currentNeedsAction ? ' found' : '');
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
      anchor.setAttribute('href', pageUrl(currentStatus, currentNeedsAction, targetPage));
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
  var busyIds = {}; // order ids with a request in flight: their buttons stay disabled, even after a reload
  var rowButtons = {}; // order id -> its Resolve buttons on the page now (rebuilt with every list)

  // A person cell: the live name while the account exists, otherwise the saved snapshot name.
  function personCell(role, liveUser, snapshotName) {
    var cell = make('td');
    cell.setAttribute('data-role', role);
    cell.appendChild(make('span', '', liveUser && typeof liveUser === 'object' && typeof liveUser.name === 'string' ? liveUser.name : text(snapshotName)));
    if (liveUser && typeof liveUser === 'object' && liveUser.isBlocked === true) {
      var blocked = make('span', 'status-badge status-rejected ms-2', 'Blocked');
      blocked.setAttribute('data-role', role + '-blocked');
      cell.appendChild(blocked);
    }
    return cell;
  }

  function resolveButton(order, label, className, status) {
    var button = make('button', className, label);
    button.type = 'button';
    button.setAttribute('data-action', status);
    (rowButtons[order._id] = rowButtons[order._id] || []).push(button);
    if (busyIds[order._id]) button.disabled = true;
    button.addEventListener('click', function () {
      onResolve(order, status);
    });
    return button;
  }

  function buildRow(order) {
    var row = make('tr');
    row.setAttribute('data-id', order._id);
    row.appendChild(make('td', 'fw-semibold', text(order.productTitle)));
    row.appendChild(make('td', 'text-nowrap', window.formatPrice(order.price)));
    row.appendChild(personCell('buyer', order.buyer, order.buyerName));
    row.appendChild(personCell('seller', order.seller, order.sellerName));

    var statusCell = make('td');
    var status = STATUS_CLASS[order.status] ? make('span', 'status-badge ' + STATUS_CLASS[order.status], order.status) : make('span', 'badge text-bg-secondary', text(order.status));
    status.setAttribute('data-role', 'status');
    statusCell.appendChild(status);
    if (order.needsAction === true) {
      var needs = make('span', 'badge text-bg-warning ms-2', 'Needs admin action');
      needs.setAttribute('data-role', 'needs-action');
      statusCell.appendChild(needs);
    }
    if (order.resolvedByAdmin === true) {
      var resolved = make('span', 'badge text-bg-info ms-2', 'Resolved by admin');
      resolved.setAttribute('data-role', 'resolved');
      statusCell.appendChild(resolved);
    }
    row.appendChild(statusCell);

    row.appendChild(make('td', 'text-nowrap', window.formatDate(order.createdAt)));

    // Orders are read-only, except that a stuck order can be resolved (requirements 12.3 and 12.7).
    var actions = make('td');
    if (order.needsAction === true) {
      var group = make('div', 'd-flex flex-wrap gap-2');
      group.appendChild(resolveButton(order, 'Resolve as Completed', 'btn btn-outline-success btn-sm', 'Completed'));
      group.appendChild(resolveButton(order, 'Resolve as Rejected', 'btn btn-outline-danger btn-sm', 'Rejected'));
      actions.appendChild(group);
    }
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
    info.textContent = 'Page ' + currentPage + ' does not exist. There ' + (totalPages === 1 ? 'is 1 page' : 'are ' + totalPages + ' pages') + ' of orders.';
    var anchor = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    anchor.setAttribute('href', pageUrl(currentStatus, currentNeedsAction, totalPages));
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
    ['Product', 'Price', 'Buyer', 'Seller', 'Status', 'Ordered', 'Actions'].forEach(function (label) {
      var cell = make('th', '', label);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = make('tbody');
    data.items.forEach(function (order) {
      if (order && typeof order === 'object' && validId(order._id)) body.appendChild(buildRow(order));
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
    window.showLoading(resultsTarget, 'Loading orders...');
    var query = [];
    if (currentStatus) query.push('status=' + encodeURIComponent(currentStatus));
    if (currentNeedsAction) query.push('needsAction=true');
    if (page > 1) query.push('page=' + page);
    try {
      var data = await window.api('/admin/orders' + (query.length ? '?' + query.join('&') : ''));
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
        var filtered = currentStatus || currentNeedsAction;
        window.showEmpty(resultsTarget, currentNeedsAction ? 'No orders need admin action.' : filtered ? 'No orders match these filters.' : 'There are no orders yet.', filtered ? { text: 'Clear filters', href: PAGE_PATH } : undefined);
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

  // ---- resolve ----------------------------------------------------------------------------
  // The server's own message is shown for every API error; only a missing message gets the generic text.
  function actionMessage(err) {
    if (!(err instanceof window.ApiError) || typeof err.message !== 'string' || err.message.trim() === '') return { text: ACTION_ERROR, type: 'danger' };
    return { text: err.message, type: err.status === 409 ? 'warning' : err.status === 404 ? 'info' : 'danger' };
  }

  function setRowBusy(id, busy) {
    var buttons = rowButtons[id] || [];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
  }

  async function onResolve(order, status) {
    var id = order._id;
    if (busyIds[id]) return; // a request for this order is already running: no second question either
    var title = text(order.productTitle) || 'this order';
    var message =
      status === 'Completed'
        ? 'Resolve the order for "' + title + '" as Completed?\n\nThe seller is blocked and cannot finish this order. The product stays sold. The order is marked as resolved by an admin. This cannot be undone.'
        : 'Resolve the order for "' + title + '" as Rejected?\n\nThe product becomes available again (it stays hidden from the public while its seller is blocked). The order is marked as resolved by an admin. This cannot be undone.';
    if (!window.confirmAction(message)) return;

    busyIds[id] = true; // set at once, so a second click cannot start another request
    setRowBusy(id, true);
    var reload = false;
    try {
      await window.api('/admin/orders/' + encodeURIComponent(id) + '/resolve', { method: 'PUT', body: { status: status } });
      window.toast('Order resolved as ' + status, 'success');
      reload = true;
    } catch (err) {
      var shown = actionMessage(err);
      window.toast(shown.text, shown.type);
      // The order changed under us (already resolved, seller unblocked, gone): show what the server says now.
      if (err instanceof window.ApiError && (err.status === 400 || err.status === 404 || err.status === 409)) reload = true;
    }
    delete busyIds[id];
    if (reload) await loadList(currentPage, true);
    else setRowBusy(id, false);
  }

  // ---- filters ----------------------------------------------------------------------------
  function applyFilters() {
    currentStatus = STATUSES.indexOf(statusSelect.value) !== -1 ? statusSelect.value : '';
    currentNeedsAction = needsActionBox.checked === true;
    syncAddress(1);
    loadList(1, false);
  }

  statusSelect.addEventListener('change', applyFilters);
  needsActionBox.addEventListener('change', applyFilters);

  loadList(currentPage, false);
})();
