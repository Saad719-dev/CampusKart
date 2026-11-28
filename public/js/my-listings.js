/* my-listings.js - the "My listings" page (task 5.5, design 6.3, requirements 2.5, 2.6 and 2.8).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see my-listings.html).
 *   - requireUser(): a visitor is sent to login (and comes back here); an admin is sent to the home page.
 *   - GET /api/products/mine lists ONLY the caller's own products (any status), newest first, 12 per page. The page
 *     number lives in the address (?page=N).
 *   - Each listing is the shared product card (productCardHtml) with an actions bar below it: the status, the posted
 *     date, Edit (a link to /add-product.html?id=<id>), Delete (with a confirmation) and, for an available product
 *     only, "Mark as sold" (task 6.4): confirmAction(), then PUT /api/products/:id/sold. Success -> a toast and the
 *     list is loaded again. 403 / 409 / 404 show the server's wording; the button is disabled while the call runs.
 *   - Delete: confirmAction(), then DELETE /api/products/:id. Success -> a toast and the list is loaded again from the
 *     server (a page that became empty moves to the last valid page). The server stays the final authority: 403 (not
 *     the owner), 404 (already gone) and 409 (an Accepted order exists) are shown with the server's own wording.
 *   - Loading, empty and error (with Retry) states; stale answers are ignored.
 *   - Server values are shown through productCardHtml() (it escapes everything) or textContent, never as raw HTML.
 */
(function () {
  'use strict';

  if (!window.requireUser()) return; // a visitor or an admin is on the way somewhere else

  var PAGE_PATH = '/my-listings.html';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var LOAD_ERROR = 'We could not load your listings. Please try again.';
  var DELETE_ERROR = 'The product could not be deleted. Please try again.';
  var SOLD_ERROR = 'The product could not be marked as sold. Please try again.';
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

  var resultsTarget = byId('listings-results');
  var paginationTarget = byId('pagination');
  var countTarget = byId('listing-count');

  // ---- the address (page number) ----------------------------------------------------------
  function readPage() {
    var value = new URLSearchParams(window.location.search).get('page');
    var text = typeof value === 'string' ? value.trim() : '';
    return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) >= 1 ? Number(text) : 1;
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
    countTarget.textContent = total === null ? '' : total === 1 ? '1 listing' : total + ' listings';
  }

  // ---- pagination -------------------------------------------------------------------------
  function pageItem(list, label, targetPage, kind, ariaLabel) {
    var item = make('li', 'page-item' + (kind === 'disabled' || kind === 'gap' ? ' disabled' : '') + (kind === 'active' ? ' active' : ''));
    if (kind === 'disabled' || kind === 'gap') {
      var span = make('span', 'page-link', label);
      if (kind === 'disabled') span.setAttribute('aria-disabled', 'true');
      item.appendChild(span);
    } else {
      var link = make('a', 'page-link', label);
      link.setAttribute('href', pageUrl(targetPage));
      if (ariaLabel) link.setAttribute('aria-label', ariaLabel);
      if (kind === 'active') link.setAttribute('aria-current', 'page');
      item.appendChild(link);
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

  // ---- one listing: card + actions bar ----------------------------------------------------
  function validId(value) {
    return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
  }

  function buildListing(item) {
    var wrapper = make('div', 'd-flex flex-column gap-2 h-100');

    var cardHost = make('div', 'flex-grow-1');
    // productCardHtml() escapes every value it puts into the HTML (ui.js); the card links to the detail page.
    cardHost.innerHTML = window.productCardHtml(item);
    wrapper.appendChild(cardHost);

    var bar = make('div', 'ck-card p-2');
    var info = make('div', 'd-flex flex-wrap align-items-center gap-2 mb-2');
    var sold = item.status === 'sold';
    info.appendChild(sold ? make('span', 'status-badge status-sold', 'Sold') : make('span', 'badge text-bg-success', 'Available'));
    var posted = window.formatDate(item.createdAt);
    if (posted) info.appendChild(make('span', 'text-muted small', 'Posted ' + posted));
    bar.appendChild(info);

    var buttons = make('div', 'd-flex flex-wrap gap-2');
    var edit = make('a', 'btn btn-outline-primary btn-sm', 'Edit');
    edit.setAttribute('href', '/add-product.html?id=' + encodeURIComponent(item._id));
    var remove = make('button', 'btn btn-outline-danger btn-sm', 'Delete');
    remove.type = 'button';
    remove.addEventListener('click', function () {
      onDelete(item, remove);
    });
    buttons.appendChild(edit);
    buttons.appendChild(remove);
    // "Mark as sold" is offered only for an available product.
    if (!sold) {
      var markSold = make('button', 'btn btn-outline-secondary btn-sm', 'Mark as sold');
      markSold.type = 'button';
      markSold.addEventListener('click', function () {
        onMarkSold(item, markSold);
      });
      buttons.appendChild(markSold);
    }
    bar.appendChild(buttons);
    wrapper.appendChild(bar);
    return wrapper;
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
    info.textContent = 'Page ' + currentPage + ' does not exist. You have ' + totalPages + (totalPages === 1 ? ' page' : ' pages') + ' of listings.';
    var link = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    link.setAttribute('href', pageUrl(totalPages));
    box.appendChild(info);
    box.appendChild(link);
    resultsTarget.appendChild(box);
  }

  function renderList(data) {
    clear(resultsTarget);
    var grid = make('div', 'product-grid');
    data.items.forEach(function (item) {
      if (item && validId(item._id)) grid.appendChild(buildListing(item));
    });
    resultsTarget.appendChild(grid);
  }

  var request = 0;

  // `afterDelete`: the list is being refreshed after a delete, so an emptied last page moves back by itself.
  async function loadList(page, afterDelete) {
    var mine = ++request;
    currentPage = page;
    clear(paginationTarget);
    setCount(null);
    window.showLoading(resultsTarget, 'Loading your listings...');
    try {
      var data = await window.api('/products/mine' + (page > 1 ? '?page=' + page : ''));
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
        window.showEmpty(resultsTarget, 'You have not listed anything yet.', { text: 'Sell an item', href: '/add-product.html' });
        return;
      }
      if (data.items.length === 0 && page > data.totalPages) {
        if (afterDelete) {
          syncAddress(data.totalPages);
          loadList(data.totalPages, true); // the page that was open no longer exists: show the last valid one
          return;
        }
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

  // ---- delete -----------------------------------------------------------------------------
  function deleteMessage(err) {
    if (!(err instanceof window.ApiError)) return { text: DELETE_ERROR, type: 'danger' };
    if (err.status === 404) return { text: 'This product no longer exists.', type: 'info' };
    if (err.status === 409 && err.message) return { text: err.message, type: 'warning' };
    if (err.status === 403 && err.message) return { text: err.message, type: 'danger' };
    if (SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message) return { text: err.message, type: 'danger' };
    return { text: DELETE_ERROR, type: 'danger' };
  }

  async function onDelete(item, button) {
    if (button.disabled) return; // a request for this listing is already running
    var title = typeof item.title === 'string' ? item.title : 'this product';
    var message = 'Delete "' + title + '"?\n\nThis cannot be undone. Any pending orders for this product will be rejected.';
    if (!window.confirmAction(message)) return;

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await window.api('/products/' + encodeURIComponent(item._id), { method: 'DELETE' });
      window.toast('Product deleted', 'success');
      await loadList(currentPage, true); // the list is read again from the server
    } catch (err) {
      var shown = deleteMessage(err);
      window.toast(shown.text, shown.type);
      if (err instanceof window.ApiError && err.status === 404) {
        await loadList(currentPage, true); // it is already gone: bring the list up to date
        return;
      }
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  // ---- mark as sold -----------------------------------------------------------------------
  function soldMessage(err) {
    // Every API error shows the server's own message. The generic text is only for an error that is not an
    // ApiError, or an ApiError without a usable message.
    if (!(err instanceof window.ApiError) || typeof err.message !== 'string' || err.message.trim() === '') return { text: SOLD_ERROR, type: 'danger' };
    if (err.status === 404) return { text: err.message, type: 'info' };
    if (err.status === 409) return { text: err.message, type: 'warning' };
    return { text: err.message, type: 'danger' };
  }

  async function onMarkSold(item, button) {
    if (button.disabled) return; // a request for this listing is already running
    var title = typeof item.title === 'string' ? item.title : 'this product';
    var message = 'Mark "' + title + '" as sold?\n\nIt will no longer be listed for sale and any pending orders for it will be rejected.';
    if (!window.confirmAction(message)) return;

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await window.api('/products/' + encodeURIComponent(item._id) + '/sold', { method: 'PUT' });
      window.toast('Product marked as sold', 'success');
      await loadList(currentPage, true); // the list is read again from the server
    } catch (err) {
      var shown = soldMessage(err);
      window.toast(shown.text, shown.type);
      if (err instanceof window.ApiError && (err.status === 404 || err.status === 409)) {
        await loadList(currentPage, true); // the product changed or is gone: bring the list up to date
        return;
      }
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  loadList(currentPage, false);
})();
