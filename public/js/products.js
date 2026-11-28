/* products.js - the products listing page (task 5.2, design 6.2 and 6.3, requirements 3.2 to 3.5 and 3.7).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see products.html). The mobile filter
 * panel uses Bootstrap's own offcanvas (the Bootstrap script loaded on this page only); nothing here opens it.
 *
 *   - The address is the single source of truth for the active filters: q, category, condition, minPrice,
 *     maxPrice, sort and page. They are read with URLSearchParams and the controls are filled from them.
 *     "limit" in the address is ignored: the page always uses the API's page size (12).
 *   - Apply (and the sort control) open /products.html with the new encoded parameters: a normal page
 *     navigation, no history tricks. Changing a filter starts again at page 1; the sort and filters are kept.
 *   - GET /api/categories fills the category list. No category name is written in this file or in
 *     products.html. A category in the address that the API does not list is kept as an extra selected option,
 *     so an active filter is never dropped silently.
 *   - GET /api/products is called with the active parameters. Cards come from productCardHtml() (ui.js).
 *   - The two requests are independent: each has its own loading, error and Retry state. An answer that arrives
 *     after a newer request was started is ignored.
 *   - Prices are checked before anything is sent (finite numbers of 0 or more, minimum not above maximum).
 *   - Values from the address or the server are shown with textContent / option values, never as HTML text.
 */
(function () {
  'use strict';

  var PAGE_PATH = '/products.html';
  var CONDITIONS = ['New', 'Like New', 'Used'];
  var SORTS = ['latest', 'price_asc', 'price_desc'];
  var DEFAULT_SORT = 'latest';
  var PAGE_WINDOW = 2; // page numbers shown on each side of the current page
  var GENERIC_PRODUCTS_ERROR = 'We could not load the products. Please try again.';
  var GENERIC_CATEGORIES_ERROR = 'Could not load the categories.';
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

  var form = byId('filter-form');
  var searchInput = byId('q');
  var categorySelect = byId('category');
  var categoryStatus = byId('category-status');
  var conditionSelect = byId('condition');
  var minInput = byId('minPrice');
  var maxInput = byId('maxPrice');
  var sortSelect = byId('sort-select');
  var resultCount = byId('result-count');
  var resultsTarget = byId('products-results');
  var paginationTarget = byId('pagination');

  // ---- the address (active filters) -------------------------------------------------------
  function readState() {
    var params = new URLSearchParams(window.location.search);
    function text(name) {
      var value = params.get(name); // the first value only
      return typeof value === 'string' ? value.trim() : '';
    }
    var condition = text('condition');
    if (CONDITIONS.indexOf(condition) === -1) condition = '';
    var sort = text('sort');
    if (SORTS.indexOf(sort) === -1) sort = DEFAULT_SORT;
    var pageText = text('page');
    var page = /^\d+$/.test(pageText) && Number.isSafeInteger(Number(pageText)) && Number(pageText) >= 1 ? Number(pageText) : 1;
    return { q: text('q'), category: text('category'), condition: condition, minPrice: text('minPrice'), maxPrice: text('maxPrice'), sort: sort, page: page };
  }

  var state = readState();

  // "a=1&b=two%20words" from a list of [name, value]; empty values are left out.
  function buildQuery(pairs) {
    return pairs
      .filter(function (pair) {
        return pair[1] !== '' && pair[1] !== null && pair[1] !== undefined;
      })
      .map(function (pair) {
        return encodeURIComponent(pair[0]) + '=' + encodeURIComponent(pair[1]);
      })
      .join('&');
  }

  function filterPairs(s) {
    return [['q', s.q], ['category', s.category], ['condition', s.condition], ['minPrice', s.minPrice], ['maxPrice', s.maxPrice]];
  }

  // The page address for a state: only parameters that differ from the defaults are written.
  function pageUrl(s) {
    var pairs = filterPairs(s);
    pairs.push(['sort', s.sort === DEFAULT_SORT ? '' : s.sort]);
    pairs.push(['page', s.page > 1 ? String(s.page) : '']);
    var query = buildQuery(pairs);
    return query === '' ? PAGE_PATH : PAGE_PATH + '?' + query;
  }

  // The API request for a state (no "limit": the API's default page size of 12 is used).
  function apiPath(s) {
    var pairs = filterPairs(s);
    pairs.push(['sort', s.sort === DEFAULT_SORT ? '' : s.sort]);
    pairs.push(['page', s.page > 1 ? String(s.page) : '']);
    var query = buildQuery(pairs);
    return query === '' ? '/products' : '/products?' + query;
  }

  function withState(changes) {
    var next = {};
    Object.keys(state).forEach(function (key) {
      next[key] = state[key];
    });
    Object.keys(changes).forEach(function (key) {
      next[key] = changes[key];
    });
    return next;
  }

  function hasActiveFilters() {
    return state.q !== '' || state.category !== '' || state.condition !== '' || state.minPrice !== '' || state.maxPrice !== '';
  }

  // ---- price validation (the same rules as the API) ---------------------------------------
  function parsePrice(text) {
    var number = Number(text);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function validatePrices(min, max) {
    var errors = {};
    var minNumber = null;
    var maxNumber = null;
    if (min !== '') {
      minNumber = parsePrice(min);
      if (minNumber === null) errors.minPrice = 'Minimum price must be a number of 0 or more.';
    }
    if (max !== '') {
      maxNumber = parsePrice(max);
      if (maxNumber === null) errors.maxPrice = 'Maximum price must be a number of 0 or more.';
    }
    if (!errors.minPrice && !errors.maxPrice && minNumber !== null && maxNumber !== null && minNumber > maxNumber) {
      errors.maxPrice = 'Maximum price must not be less than the minimum price.';
    }
    return errors;
  }

  function showPriceErrors(errors) {
    ['minPrice', 'maxPrice'].forEach(function (field) {
      var input = byId(field);
      if (errors[field]) {
        input.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', field + '-error');
        byId(field + '-error').textContent = errors[field];
      }
    });
  }

  function clearPriceErrors() {
    ['minPrice', 'maxPrice'].forEach(function (field) {
      var input = byId(field);
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      byId(field + '-error').textContent = '';
    });
  }

  // ---- the controls -----------------------------------------------------------------------
  function option(value, label) {
    var element = document.createElement('option');
    element.value = value;
    element.textContent = label;
    return element;
  }

  // Rebuilds the category list: "All categories", the API names, and the selected value even when the API
  // does not list it (an unknown category from the address stays visible and can be changed or cleared).
  function setCategoryOptions(names, selected) {
    clear(categorySelect);
    categorySelect.appendChild(option('', 'All categories'));
    var found = false;
    names.forEach(function (name) {
      if (name === selected) found = true;
      categorySelect.appendChild(option(name, name));
    });
    if (selected !== '' && !found) categorySelect.appendChild(option(selected, selected));
    categorySelect.value = selected;
  }

  function fillControls() {
    searchInput.value = state.q;
    conditionSelect.value = state.condition;
    minInput.value = state.minPrice;
    maxInput.value = state.maxPrice;
    sortSelect.value = state.sort;
    setCategoryOptions([], state.category);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearPriceErrors();
    var next = {
      q: searchInput.value.trim(),
      category: categorySelect.value,
      condition: conditionSelect.value,
      minPrice: minInput.value.trim(),
      maxPrice: maxInput.value.trim(),
      sort: state.sort, // the sort stays as it is
      page: 1, // new filters start again at the first page
    };
    var errors = validatePrices(next.minPrice, next.maxPrice);
    if (Object.keys(errors).length > 0) {
      showPriceErrors(errors);
      (errors.minPrice ? minInput : maxInput).focus();
      return;
    }
    window.location.assign(pageUrl(next));
  });

  sortSelect.addEventListener('change', function () {
    var sort = SORTS.indexOf(sortSelect.value) === -1 ? DEFAULT_SORT : sortSelect.value;
    // The ACTIVE filters (from the address) are kept, not unapplied edits in the form.
    window.location.assign(pageUrl(withState({ sort: sort, page: 1 })));
  });

  // ---- categories -------------------------------------------------------------------------
  var categoryRequest = 0;

  function showCategoryError(err) {
    categoryStatus.textContent = '';
    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    categoryStatus.appendChild(make('span', 'text-danger', known ? err.message : GENERIC_CATEGORIES_ERROR));
    var retry = make('button', 'btn btn-link btn-sm p-0 ms-2 align-baseline', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', loadCategories);
    categoryStatus.appendChild(retry);
  }

  async function loadCategories() {
    var id = ++categoryRequest;
    categoryStatus.textContent = 'Loading categories...';
    try {
      var data = await window.api('/categories');
      if (id !== categoryRequest) return; // a newer request is running
      var items = data && Array.isArray(data.items) ? data.items : null;
      if (!items) {
        showCategoryError(null);
        return;
      }
      var names = [];
      items.forEach(function (item) {
        if (item && typeof item.name === 'string' && item.name.trim() !== '' && names.indexOf(item.name) === -1) names.push(item.name);
      });
      // Keep what is selected right now (the address value, or a change the user already made).
      setCategoryOptions(names, categorySelect.value);
      categoryStatus.textContent = '';
    } catch (err) {
      if (id !== categoryRequest) return;
      showCategoryError(err);
    }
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
      link.setAttribute('href', pageUrl(withState({ page: targetPage })));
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

  // ---- products ---------------------------------------------------------------------------
  var productsRequest = 0;

  function setCount(total) {
    resultCount.textContent = total === null ? '' : total === 1 ? '1 product found' : total + ' products found';
  }

  function showProductsError(err) {
    clear(resultsTarget);
    clear(paginationTarget);
    setCount(null);
    var box = make('div', 'text-center py-4');
    var alert = make('div', 'alert alert-danger d-inline-block');
    alert.setAttribute('role', 'alert');

    // The API refused the prices (a hand-edited address): show its messages on the fields. Retrying would give
    // the same answer, so offer to clear the filters instead.
    var apiErrors = err instanceof window.ApiError && err.status === 400 && err.data && err.data.errors && typeof err.data.errors === 'object' ? err.data.errors : null;
    if (apiErrors && (typeof apiErrors.minPrice === 'string' || typeof apiErrors.maxPrice === 'string')) {
      var shown = {};
      if (typeof apiErrors.minPrice === 'string') shown.minPrice = apiErrors.minPrice;
      if (typeof apiErrors.maxPrice === 'string') shown.maxPrice = apiErrors.maxPrice;
      clearPriceErrors();
      showPriceErrors(shown);
      alert.textContent = 'Please correct the price filter.';
      box.appendChild(alert);
      var clearLink = make('a', 'btn btn-outline-primary btn-sm d-block mx-auto', 'Clear filters');
      clearLink.setAttribute('href', PAGE_PATH);
      box.appendChild(clearLink);
      resultsTarget.appendChild(box);
      return;
    }

    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    alert.textContent = known ? err.message : GENERIC_PRODUCTS_ERROR;
    var retry = make('button', 'btn btn-outline-primary btn-sm d-block mx-auto', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', loadProducts);
    box.appendChild(alert);
    box.appendChild(retry);
    resultsTarget.appendChild(box);
  }

  function showBeyondLastPage(total, totalPages) {
    clear(resultsTarget);
    var box = make('div', 'text-center py-4');
    var info = make('div', 'alert alert-info d-inline-block');
    info.textContent = 'Page ' + state.page + ' does not exist. These results have ' + totalPages + (totalPages === 1 ? ' page.' : ' pages.');
    var link = make('a', 'btn btn-primary btn-sm d-block mx-auto', 'Go to the last page');
    link.setAttribute('href', pageUrl(withState({ page: totalPages })));
    box.appendChild(info);
    box.appendChild(link);
    resultsTarget.appendChild(box);
  }

  function renderResults(data) {
    var total = data.total;
    var totalPages = data.totalPages;
    setCount(total);
    if (total === 0) {
      clear(paginationTarget);
      if (hasActiveFilters()) window.showEmpty(resultsTarget, 'No products match your filters.', { text: 'Clear filters', href: PAGE_PATH });
      else window.showEmpty(resultsTarget, 'No products have been listed yet. Check back soon!');
      return;
    }
    if (data.items.length === 0) {
      // Matching products exist, but not on this page number.
      clear(paginationTarget);
      showBeyondLastPage(total, totalPages);
      return;
    }
    clear(resultsTarget);
    var grid = make('div', 'product-grid');
    // productCardHtml() escapes every value it puts into the HTML (ui.js).
    grid.innerHTML = data.items.map(window.productCardHtml).join('');
    resultsTarget.appendChild(grid);
    renderPagination(state.page, totalPages);
  }

  async function loadProducts() {
    var id = ++productsRequest;
    clear(paginationTarget);
    setCount(null);
    window.showLoading(resultsTarget, 'Loading products...');
    try {
      var data = await window.api(apiPath(state));
      if (id !== productsRequest) return; // a newer request was started: this answer is out of date
      var valid = data && Array.isArray(data.items) && typeof data.total === 'number' && typeof data.totalPages === 'number';
      if (!valid) {
        showProductsError(null);
        return;
      }
      renderResults(data);
    } catch (err) {
      if (id !== productsRequest) return;
      showProductsError(err);
    }
  }

  // ---- start ------------------------------------------------------------------------------
  fillControls();
  var priceErrors = validatePrices(state.minPrice, state.maxPrice);
  if (Object.keys(priceErrors).length > 0) {
    // A hand-edited address: say what is wrong and do not ask the API for products.
    showPriceErrors(priceErrors);
    setCount(null);
    window.showEmpty(resultsTarget, 'Please correct the price filter to see products.', { text: 'Clear filters', href: PAGE_PATH });
  } else {
    loadProducts();
  }
  loadCategories();
})();
