/* ui.js - small shared UI helpers (task 4.2, design 6.1).
 *
 * Plain script, no modules. Load it FIRST on a page (before auth.js and api.js).
 * Globals added to `window`:
 *   escapeHtml(value)                 text -> HTML-safe text
 *   toast(message, type, timeoutMs)   small Bootstrap-styled notification
 *   showLoading(target, message)      spinner inside a container
 *   showEmpty(target, message, link)  empty-state message (optional link, e.g. "Clear filters")
 *   productCardHtml(product)          HTML string for one product card (public ProductCard data)
 *   formatPrice(value)                1500 -> "Rs. 1,500"
 *   formatDate(value)                 "2026-01-15T..." -> "15 Jan 2026"
 *   confirmAction(message)            native confirm dialog, returns true / false
 *
 * Everything that comes from the server or a user is escaped before it becomes HTML
 * (requirements 13.5). Messages shown by toast / showLoading / showEmpty are set with
 * textContent, never as HTML.
 */
(function () {
  'use strict';

  var PLACEHOLDER = '/img/placeholder.png';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---- escaping ---------------------------------------------------------------------------
  // Escapes & < > " ' so the result is safe in element text AND inside a quoted attribute.
  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---- formatting -------------------------------------------------------------------------
  // 1500 -> "Rs. 1,500", 12.5 -> "Rs. 12.50". Anything that is not a number of 0 or more -> "Rs. N/A".
  function formatPrice(value) {
    var number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!isFinite(number) || number < 0) return 'Rs. N/A';
    var whole = Math.round(number * 100) % 100 === 0;
    var text = number.toLocaleString('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    });
    return 'Rs. ' + text;
  }

  // Date (or date text such as the API's createdAt) -> "15 Jan 2026", in the viewer's local time.
  // An invalid or missing date gives an empty string.
  function formatDate(value) {
    if (value === undefined || value === null || value === '') return '';
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear();
  }

  // ---- DOM helpers ------------------------------------------------------------------------
  // `target` is an element or a CSS selector. Returns the element, or null when it is not found.
  function resolveTarget(target) {
    if (typeof target === 'string') return document.querySelector(target);
    return target || null;
  }

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  // A link may only point inside this site ("/products.html"), never to another site or a script.
  function isSafeLink(href) {
    return typeof href === 'string' && /^\/(?![\/\\])[^\u0000-\u001f\u007f\\]*$/.test(href);
  }

  // Toast type -> Bootstrap background class.
  var TOAST_CLASSES = {
    success: 'text-bg-success',
    danger: 'text-bg-danger',
    error: 'text-bg-danger',
    warning: 'text-bg-warning',
    info: 'text-bg-primary',
  };

  // Shows a small notification in the top-right corner and removes it after `timeoutMs` (default 4000).
  // type: "success" (default), "danger" / "error", "warning" or "info". Returns the toast element.
  function toast(message, type, timeoutMs) {
    var container = document.getElementById('ck-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'ck-toast-container';
      container.className = 'position-fixed top-0 end-0 p-3';
      container.style.zIndex = '2000';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    var item = document.createElement('div');
    item.className = 'toast show align-items-center border-0 mb-2 ' + (TOAST_CLASSES[type] || TOAST_CLASSES.success);
    item.setAttribute('role', type === 'danger' || type === 'error' ? 'alert' : 'status');

    var row = document.createElement('div');
    row.className = 'd-flex';
    var body = document.createElement('div');
    body.className = 'toast-body';
    body.textContent = String(message === undefined || message === null ? '' : message);
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn-close btn-close-white me-2 m-auto';
    close.setAttribute('aria-label', 'Close');

    row.appendChild(body);
    row.appendChild(close);
    item.appendChild(row);
    container.appendChild(item);

    function remove() {
      if (item.parentNode) item.parentNode.removeChild(item);
    }
    close.addEventListener('click', remove);
    var delay = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 4000;
    setTimeout(remove, delay);
    return item;
  }

  // Replaces the content of `target` with a spinner and a message (default "Loading...").
  function showLoading(target, message) {
    var element = resolveTarget(target);
    if (!element) return null;
    clear(element);
    var box = document.createElement('div');
    box.className = 'text-center py-5';
    box.setAttribute('role', 'status');
    var spinner = document.createElement('div');
    spinner.className = 'spinner-border text-primary';
    spinner.setAttribute('aria-hidden', 'true');
    var text = document.createElement('p');
    text.className = 'mt-2 mb-0 text-muted';
    text.textContent = message === undefined || message === null ? 'Loading...' : String(message);
    box.appendChild(spinner);
    box.appendChild(text);
    element.appendChild(box);
    return element;
  }

  // Replaces the content of `target` with an empty-state message. `link` is optional:
  // { text: 'Clear filters', href: '/products.html' } (href must be a path on this site).
  function showEmpty(target, message, link) {
    var element = resolveTarget(target);
    if (!element) return null;
    clear(element);
    var box = document.createElement('div');
    box.className = 'text-center py-5 text-muted';
    var text = document.createElement('p');
    text.className = 'mb-2';
    text.textContent = message === undefined || message === null ? 'Nothing to show.' : String(message);
    box.appendChild(text);
    if (link && isSafeLink(link.href) && link.text) {
      var anchor = document.createElement('a');
      anchor.className = 'btn btn-outline-primary btn-sm';
      anchor.setAttribute('href', link.href);
      anchor.textContent = String(link.text);
      box.appendChild(anchor);
    }
    element.appendChild(box);
    return element;
  }

  // Native confirm dialog. Returns true when the user presses OK.
  function confirmAction(message) {
    return window.confirm(message === undefined || message === null ? 'Are you sure?' : String(message)) === true;
  }

  // ---- product card -----------------------------------------------------------------------
  // Only paths this project really produces are used in <img src>: an uploaded file (on this server, or in
  // Cloudinary mode an https://res.cloudinary.com/<cloud>/image/upload/[v<n>/]campuskart/<32 hex>.<ext> URL), a demo
  // image or the placeholder. Anything else (another site, "javascript:", "data:", "..", a missing value) -> placeholder.
  function safeImagePath(image) {
    if (typeof image !== 'string') return PLACEHOLDER;
    if (image === PLACEHOLDER) return image;
    if (/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    // An image uploaded in Cloudinary mode (task 11.4): only this exact https shape (project folder, random name).
    if (/^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]{1,64}\/image\/upload\/(?:v\d{1,15}\/)?campuskart\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    if (/^\/demo\/[A-Za-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$/.test(image)) return image;
    return PLACEHOLDER;
  }

  // HTML for one product card. `product` is the public ProductCard shape
  // { _id, title, price, image, condition, category, status, createdAt }. Uses the task 4.1 classes.
  // Put the cards inside an element with the "product-grid" class.
  function productCardHtml(product) {
    var p = product && typeof product === 'object' ? product : {};
    var id = typeof p._id === 'string' && /^[a-f0-9]{24}$/i.test(p._id) ? p._id : null;
    var href = id ? '/product.html?id=' + encodeURIComponent(id) : '#';
    var title = typeof p.title === 'string' ? p.title : '';
    var sold = p.status === 'sold';
    var html =
      '<a class="product-card" href="' + escapeHtml(href) + '">' +
      '<img class="product-card-img" src="' + escapeHtml(safeImagePath(p.image)) + '" alt="' + escapeHtml(title) + '" loading="lazy">' +
      '<div class="product-card-body">' +
      '<h3 class="product-card-title">' + escapeHtml(title) + '</h3>' +
      '<p class="product-card-price">' + escapeHtml(formatPrice(p.price)) + '</p>' +
      '<div class="product-card-meta">' +
      (p.condition ? '<span class="badge-condition">' + escapeHtml(p.condition) + '</span>' : '') +
      (p.category ? '<span class="category-label">' + escapeHtml(p.category) + '</span>' : '') +
      (sold ? '<span class="status-badge status-sold">Sold</span>' : '') +
      '</div>' +
      '</div>' +
      '</a>';
    return html;
  }

  window.escapeHtml = escapeHtml;
  window.toast = toast;
  window.showLoading = showLoading;
  window.showEmpty = showEmpty;
  window.productCardHtml = productCardHtml;
  window.formatPrice = formatPrice;
  window.formatDate = formatDate;
  window.confirmAction = confirmAction;
})();
