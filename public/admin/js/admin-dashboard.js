/* admin-dashboard.js - the admin dashboard (task 7.6, design 6.3, requirements 10.1 and 10.2).
 *
 * Loaded as /admin/js/admin-dashboard.js after /js/api.js, /js/auth.js, /js/ui.js and /js/layout.js (design 2).
 *   - requireAdmin(): a visitor is sent to login (and comes back here), a normal user is sent to the home page. Nothing is
 *     requested or drawn before that check passes. (The page file itself is public; the real protection is the API,
 *     which refuses everyone but an admin.)
 *   - GET /api/admin/stats -> { users, categories, products: { total, available, sold },
 *     orders: { total, Pending, Accepted, Rejected, Completed } }. Every number is shown as a card, a zero as 0.
 *   - Loading and error states (with Retry). Stale answers are ignored. Values are written with textContent only.
 */
(function () {
  'use strict';

  if (!window.requireAdmin()) return; // a visitor or a normal user is on the way somewhere else

  var LOAD_ERROR = 'We could not load the dashboard. Please try again.';
  // api.js messages for these statuses are written for users (network problem, rate limit), so they are shown.
  var SHOW_API_MESSAGE = [0, 429];

  var target = document.getElementById('stats-results');

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function isCount(value) {
    return typeof value === 'number' && isFinite(value) && value >= 0 && Math.floor(value) === value;
  }

  // The answer must have every number; anything else is treated as a failed load.
  function isValid(data) {
    if (!data || typeof data !== 'object') return false;
    var products = data.products;
    var orders = data.orders;
    if (!products || typeof products !== 'object' || !orders || typeof orders !== 'object') return false;
    return (
      isCount(data.users) &&
      isCount(data.categories) &&
      isCount(products.total) &&
      isCount(products.available) &&
      isCount(products.sold) &&
      isCount(orders.total) &&
      isCount(orders.Pending) &&
      isCount(orders.Accepted) &&
      isCount(orders.Rejected) &&
      isCount(orders.Completed)
    );
  }

  function card(label, value, id) {
    var column = make('div', 'col-6 col-md-4 col-lg-3');
    var box = make('div', 'ck-card h-100');
    box.setAttribute('data-stat', id);
    box.appendChild(make('div', 'text-muted small', label));
    var number = make('div', 'h2 mb-0', String(value));
    number.setAttribute('data-role', 'value');
    box.appendChild(number);
    column.appendChild(box);
    return column;
  }

  function section(title, cards) {
    var block = make('section', 'mb-4');
    block.appendChild(make('h2', 'h5 mb-3', title));
    var row = make('div', 'row g-3');
    cards.forEach(function (entry) {
      row.appendChild(card(entry[0], entry[1], entry[2]));
    });
    block.appendChild(row);
    return block;
  }

  function render(data) {
    clear(target);
    target.appendChild(section('Accounts and categories', [['Total users', data.users, 'users'], ['Categories', data.categories, 'categories']]));
    target.appendChild(
      section('Products', [
        ['Total products', data.products.total, 'products-total'],
        ['Available products', data.products.available, 'products-available'],
        ['Sold products', data.products.sold, 'products-sold'],
      ])
    );
    target.appendChild(
      section('Orders', [
        ['Total orders', data.orders.total, 'orders-total'],
        ['Pending orders', data.orders.Pending, 'orders-pending'],
        ['Accepted orders', data.orders.Accepted, 'orders-accepted'],
        ['Rejected orders', data.orders.Rejected, 'orders-rejected'],
        ['Completed orders', data.orders.Completed, 'orders-completed'],
      ])
    );
  }

  function showError(err) {
    clear(target);
    var box = make('div', 'text-center py-4');
    var alert = make('div', 'alert alert-danger d-inline-block');
    alert.setAttribute('role', 'alert');
    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    alert.textContent = known ? err.message : LOAD_ERROR;
    var retry = make('button', 'btn btn-outline-primary btn-sm d-block mx-auto', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', function () {
      load();
    });
    box.appendChild(alert);
    box.appendChild(retry);
    target.appendChild(box);
  }

  var request = 0;

  async function load() {
    var mine = ++request;
    window.showLoading(target, 'Loading the dashboard...');
    try {
      var data = await window.api('/admin/stats');
      if (mine !== request) return; // a newer request was started: this answer is out of date
      if (!isValid(data)) {
        showError(null);
        return;
      }
      render(data);
    } catch (err) {
      if (mine !== request) return;
      showError(err);
    }
  }

  load();
})();
