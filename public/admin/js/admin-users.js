/* admin-users.js - the admin users page (task 7.6, design 6.3, requirements 10.1, 11.1, 11.2, 11.4, 11.5, 11.6).
 *
 * Loaded as /admin/js/admin-users.js after /js/api.js, /js/auth.js, /js/ui.js and /js/layout.js (design 2).
 *   - requireAdmin(): a visitor is sent to login (and comes back here), a normal user is sent to the home page. Nothing is
 *     requested or drawn before that check passes. (The page file is public; the API is what refuses non-admins.)
 *   - GET /api/admin/users?q&page lists 12 users per page, newest first. The search text (q) and the page number live in
 *     the address (?q=...&page=N). A search runs when the form is submitted (Enter or the Search button), never on
 *     every key.
 *   - The table shows name, email, department, role, blocked state, joined date and actions. The phone number and
 *     everything else the API may send are never shown.
 *   - Block / Unblock: PUT /api/admin/users/:id/block with { blocked: true | false } and nothing else; no confirmation.
 *   - Delete: confirmAction() first (cancel sends nothing), then DELETE /api/admin/users/:id.
 *   - Neither button is offered for the logged-in admin's own row or for any admin account (requirement 11.4; the
 *     server refuses those requests anyway).
 *   - While a request for a user runs, that user's buttons are disabled (and stay disabled across reloads). After a
 *     success, and after a 400 / 403 / 404 / 409 answer (the data changed under us), the list is loaded again; a page
 *     that became empty moves back to the last valid page. The server's own message is shown for every API error,
 *     for example "User has an accepted order that is not completed". These answers never log the admin out.
 *   - Loading, empty, error (with Retry) and "page does not exist" states. Stale answers are ignored.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var me = window.requireAdmin();
  if (!me) return; // a visitor or a normal user is on the way somewhere else

  var PAGE_PATH = '/admin/users.html';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var LOAD_ERROR = 'We could not load the users. Please try again.';
  var ACTION_ERROR = 'The action could not be completed. Please try again.';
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

  var resultsTarget = byId('users-results');
  var paginationTarget = byId('pagination');
  var countTarget = byId('user-count');
  var searchForm = byId('search-form');
  var searchInput = byId('search-input');

  // ---- the address (search text and page number) ------------------------------------------
  function readParams() {
    var params = new URLSearchParams(window.location.search);
    var rawPage = params.get('page');
    var pageText = typeof rawPage === 'string' ? rawPage.trim() : '';
    var page = /^\d+$/.test(pageText) && Number.isSafeInteger(Number(pageText)) && Number(pageText) >= 1 ? Number(pageText) : 1;
    var rawQ = params.get('q');
    return { q: typeof rawQ === 'string' ? rawQ.trim() : '', page: page };
  }

  // The address for a search text and a page: only the parts that are set.
  function pageUrl(q, page) {
    var params = new URLSearchParams();
    if (q) params.set('q', q);
    if (page > 1) params.set('page', String(page));
    var query = params.toString();
    return query ? PAGE_PATH + '?' + query : PAGE_PATH;
  }

  var initial = readParams();
  var currentQ = initial.q;
  var currentPage = initial.page;
  searchInput.value = currentQ;

  // Keeps the address in step with what is shown, without a reload.
  function syncAddress(q, page) {
    if (window.history && typeof window.history.replaceState === 'function') window.history.replaceState(null, '', pageUrl(q, page));
  }

  function setCount(total) {
    if (total === null) countTarget.textContent = '';
    else countTarget.textContent = (total === 1 ? '1 user' : total + ' users') + (currentQ ? ' found' : '');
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
      anchor.setAttribute('href', pageUrl(currentQ, targetPage));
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
  var busyIds = {}; // user ids with a request in flight: their buttons stay disabled, even after a reload
  var rowButtons = {}; // user id -> its action buttons on the page now (rebuilt with every list)

  function actionButton(user, label, className, kind) {
    var button = make('button', className, label);
    button.type = 'button';
    button.setAttribute('data-action', kind);
    (rowButtons[user._id] = rowButtons[user._id] || []).push(button);
    if (busyIds[user._id]) button.disabled = true;
    button.addEventListener('click', function () {
      if (kind === 'delete') onDelete(user);
      else onBlock(user, kind === 'block');
    });
    return button;
  }

  // Neither action is offered for the logged-in admin or for any admin account (requirement 11.4).
  function isProtected(user) {
    return user.role === 'admin' || String(user._id).toLowerCase() === String(me.id).toLowerCase();
  }

  function buildRow(user) {
    var row = make('tr');
    row.setAttribute('data-id', user._id);
    row.appendChild(make('td', 'fw-semibold', text(user.name)));
    row.appendChild(make('td', '', text(user.email)));
    row.appendChild(make('td', '', text(user.department)));

    var roleCell = make('td');
    var admin = user.role === 'admin';
    var role = make('span', admin ? 'badge text-bg-dark' : 'badge text-bg-secondary', admin ? 'Admin' : 'User');
    role.setAttribute('data-role', 'role');
    roleCell.appendChild(role);
    row.appendChild(roleCell);

    var stateCell = make('td');
    var blocked = user.isBlocked === true;
    var state = make('span', blocked ? 'status-badge status-rejected' : 'badge text-bg-success', blocked ? 'Blocked' : 'Active');
    state.setAttribute('data-role', 'state');
    stateCell.appendChild(state);
    row.appendChild(stateCell);

    row.appendChild(make('td', 'text-nowrap', window.formatDate(user.createdAt)));

    var actions = make('td', 'text-nowrap');
    if (isProtected(user)) {
      actions.appendChild(make('span', 'text-muted small', 'Protected'));
    } else {
      var group = make('div', 'd-flex flex-wrap gap-2');
      group.appendChild(blocked ? actionButton(user, 'Unblock', 'btn btn-outline-success btn-sm', 'unblock') : actionButton(user, 'Block', 'btn btn-outline-warning btn-sm', 'block'));
      group.appendChild(actionButton(user, 'Delete', 'btn btn-outline-danger btn-sm', 'delete'));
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
    info.textContent = 'Page ' + currentPage + ' does not exist. There ' + (totalPages === 1 ? 'is 1 page' : 'are ' + totalPages + ' pages') + ' of users.';
    var anchor = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    anchor.setAttribute('href', pageUrl(currentQ, totalPages));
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
    ['Name', 'Email', 'Department', 'Role', 'Status', 'Joined', 'Actions'].forEach(function (label) {
      var cell = make('th', '', label);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = make('tbody');
    data.items.forEach(function (user) {
      if (user && typeof user === 'object' && validId(user._id)) body.appendChild(buildRow(user));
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
    window.showLoading(resultsTarget, 'Loading users...');
    var query = [];
    if (currentQ) query.push('q=' + encodeURIComponent(currentQ));
    if (page > 1) query.push('page=' + page);
    try {
      var data = await window.api('/admin/users' + (query.length ? '?' + query.join('&') : ''));
      if (mine !== request) return; // a newer request was started: this answer is out of date
      var valid = data && Array.isArray(data.items) && typeof data.total === 'number' && typeof data.totalPages === 'number';
      if (!valid) {
        showError(null);
        return;
      }
      setCount(data.total);
      if (data.total === 0) {
        if (page > 1) syncAddress(currentQ, 1);
        currentPage = 1;
        window.showEmpty(resultsTarget, currentQ ? 'No users match "' + currentQ + '".' : 'There are no users yet.', currentQ ? { text: 'Clear search', href: PAGE_PATH } : undefined);
        return;
      }
      if (data.items.length === 0 && page > data.totalPages) {
        if (afterAction) {
          syncAddress(currentQ, data.totalPages);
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

  // ---- block, unblock and delete ----------------------------------------------------------
  // The server's own message is shown for every API error; only a missing message gets the generic text.
  function actionMessage(err) {
    if (!(err instanceof window.ApiError) || typeof err.message !== 'string' || err.message.trim() === '') return { text: ACTION_ERROR, type: 'danger' };
    return { text: err.message, type: err.status === 409 ? 'warning' : err.status === 404 ? 'info' : 'danger' };
  }

  function setRowBusy(id, busy) {
    var buttons = rowButtons[id] || [];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
  }

  // Runs one request for one user: locks that user's buttons, shows the outcome, then reloads when the data may have changed.
  async function runAction(user, send, doneMessage) {
    var id = user._id;
    if (busyIds[id]) return; // a request for this user is already running
    busyIds[id] = true; // set at once, so a second click cannot start another request
    setRowBusy(id, true);
    var reload = false;
    try {
      await send();
      window.toast(doneMessage, 'success');
      reload = true;
    } catch (err) {
      var shown = actionMessage(err);
      window.toast(shown.text, shown.type);
      // The user changed under us (already gone, became an admin, has an Accepted order...): show what the server says now.
      if (err instanceof window.ApiError && (err.status === 400 || err.status === 403 || err.status === 404 || err.status === 409)) reload = true;
    }
    delete busyIds[id];
    if (reload) await loadList(currentPage, true);
    else setRowBusy(id, false);
  }

  function onBlock(user, blocked) {
    return runAction(
      user,
      function () {
        return window.api('/admin/users/' + encodeURIComponent(user._id) + '/block', { method: 'PUT', body: { blocked: blocked } });
      },
      blocked ? 'User blocked' : 'User unblocked'
    );
  }

  function onDelete(user) {
    if (busyIds[user._id]) return; // no second confirmation while a request for this user runs
    var name = text(user.name) || 'this user';
    var message = 'Delete "' + name + '"?\n\nTheir products will be deleted and their pending orders rejected. Completed orders stay in the history. This cannot be undone.';
    if (!window.confirmAction(message)) return;
    return runAction(
      user,
      function () {
        return window.api('/admin/users/' + encodeURIComponent(user._id), { method: 'DELETE' });
      },
      'User deleted'
    );
  }

  // ---- search -----------------------------------------------------------------------------
  searchForm.addEventListener('submit', function (event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    currentQ = searchInput.value.trim();
    syncAddress(currentQ, 1);
    loadList(1, false);
  });

  loadList(currentPage, false);
})();
