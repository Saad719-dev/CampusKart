/* home.js - the homepage (task 5.1, design 6.3, requirement 3.1).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see index.html).
 *   - The hero search form opens /products.html?q=<search text> (or /products.html when the box is empty).
 *     It does not call the API itself: the products page does the searching.
 *   - GET /api/categories fills the "Shop by category" tiles. Whatever the API returns is shown, nothing else:
 *     no category name is written in this file or in index.html (design 3 and 6.3, requirement 12.6).
 *     Each tile links to /products.html?category=<name>.
 *   - GET /api/products?sort=latest&limit=8 fills the "Latest products" grid with productCardHtml() from ui.js.
 *   - The two sections load independently: each has its own loading, empty and error state (with a Retry button),
 *     and a failure in one never stops its neighbour.
 *   - Names and titles from the server are shown with textContent (tiles) or through productCardHtml(), which
 *     escapes everything. Nothing from the server is put into the page as HTML by this file.
 */
(function () {
  'use strict';

  var GENERIC_ERROR = 'Something went wrong. Please try again.';
  // api.js messages for these statuses are written for users (network problem, rate limit), so they are shown.
  var SHOW_API_MESSAGE = [0, 429];

  function byId(id) {
    return document.getElementById(id);
  }

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  // ---- hero search ------------------------------------------------------------------------
  var searchForm = byId('hero-search-form');
  var searchInput = byId('hero-search');
  searchForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var text = searchInput.value.trim();
    window.location.assign(text === '' ? '/products.html' : '/products.html?q=' + encodeURIComponent(text));
  });

  // ---- shared state helpers ---------------------------------------------------------------
  // A friendly error with a Retry button, inside the section's own container.
  function showError(target, err, fallbackMessage, retry) {
    clear(target);
    var box = document.createElement('div');
    box.className = 'text-center py-4';
    var alert = document.createElement('div');
    alert.className = 'alert alert-danger d-inline-block';
    alert.setAttribute('role', 'alert');
    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    alert.textContent = known ? err.message : fallbackMessage;
    var retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.className = 'btn btn-outline-primary btn-sm d-block mx-auto';
    retryButton.textContent = 'Retry';
    retryButton.addEventListener('click', retry);
    box.appendChild(alert);
    box.appendChild(retryButton);
    target.appendChild(box);
  }

  // ---- categories -------------------------------------------------------------------------
  // Decorative icons. The names still come from the API; the icon is derived from the name by the shared
  // engine in category-icons.js (window.CategoryIcons). The old local icon list has been removed.
  function categoryIcon(name) {
    return window.CategoryIcons ? window.CategoryIcons.html(name, { size: 22 }) : '';
  }
  var categoryTarget = byId('category-tiles');
  var categoriesLoading = false;

  function renderCategories(items) {
    clear(categoryTarget);
    var row = document.createElement('div');
    row.className = 'ck-category-grid';
    items.forEach(function (category) {
      var tile = document.createElement('a');
      tile.className = 'ck-category-tile';
      tile.setAttribute('href', '/products.html?category=' + encodeURIComponent(category.name));
      var icon = document.createElement('span');
      icon.className = 'ck-category-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = categoryIcon(category.name); // static SVG strings from this file only, never server text
      var label = document.createElement('span');
      label.textContent = category.name;
      tile.appendChild(icon);
      tile.appendChild(label);
      row.appendChild(tile);
    });
    categoryTarget.appendChild(row);
  }

  async function loadCategories() {
    if (categoriesLoading) return;
    categoriesLoading = true;
    window.showLoading(categoryTarget, 'Loading categories...');
    try {
      var data = await window.api('/categories');
      var items = data && Array.isArray(data.items) ? data.items : null;
      if (!items) {
        showError(categoryTarget, null, 'We could not load the categories. Please try again.', loadCategories);
        return;
      }
      // Only entries that really have a text name become tiles.
      var valid = items.filter(function (item) {
        return item && typeof item.name === 'string' && item.name.trim() !== '';
      });
      if (valid.length === 0) {
        window.showEmpty(categoryTarget, 'No categories are available yet.');
        return;
      }
      renderCategories(valid);
    } catch (err) {
      showError(categoryTarget, err, 'We could not load the categories. Please try again.', loadCategories);
    } finally {
      categoriesLoading = false;
    }
  }

  // ---- latest products --------------------------------------------------------------------
  var latestTarget = byId('latest-products');
  var latestLoading = false;

  function renderLatest(items) {
    clear(latestTarget);
    var grid = document.createElement('div');
    grid.className = 'product-grid';
    // productCardHtml() escapes every value it puts into the HTML (ui.js).
    grid.innerHTML = items.map(window.productCardHtml).join('');
    latestTarget.appendChild(grid);
  }

  async function loadLatest() {
    if (latestLoading) return;
    latestLoading = true;
    window.showLoading(latestTarget, 'Loading latest products...');
    try {
      var data = await window.api('/products?sort=latest&limit=8');
      var items = data && Array.isArray(data.items) ? data.items : null;
      if (!items) {
        showError(latestTarget, null, 'We could not load the latest products. Please try again.', loadLatest);
        return;
      }
      if (items.length === 0) {
        window.showEmpty(latestTarget, 'No products have been listed yet. Check back soon!');
        return;
      }
      renderLatest(items);
    } catch (err) {
      showError(latestTarget, err, 'We could not load the latest products. Please try again.', loadLatest);
    } finally {
      latestLoading = false;
    }
  }

  // Both sections start at the same time; neither waits for its neighbour.
  loadCategories();
  loadLatest();
})();
