/* product.js - the product detail page (task 5.3, design 6.3, requirements 4.1 to 4.5 and 5.2).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see product.html).
 *   - The product id comes from the address (?id=...). It must be 24 hex characters; if it is not, no request is made.
 *   - GET /api/products/:id fills the page: image, title, price, condition, category, description, posted date, and
 *     the seller's name and department. The API never returns the seller's e-mail or phone, and this page never
 *     asks for or shows them.
 *   - A missing, malformed, unknown or blocked-seller product all show the SAME friendly "not found" message
 *     (with links to Products and Home), so the reason is not revealed. Network, rate-limit and server problems
 *     show a message with a Retry button.
 *   - Buttons (requirements 4.3, 4.4, 5.2; design 5.2 and 6.3):
 *       the owner      : Edit (even when sold), no Add to Cart
 *       an admin       : nothing (no Add to Cart, no Edit)
 *       sold product   : a disabled Add to Cart, plus the Sold badge
 *       already in cart: a disabled "In Your Cart"
 *       everyone else  : Add to Cart. A visitor is sent to login and brought back here (addToCart() in cart.js does
 *                        that); a buyer gets a toast and the navbar badge is refreshed.
 *   - Everything from the server is shown with textContent / setAttribute. The image path is checked here before it
 *     is used (the same rule as ui.js, whose check is private).
 */
(function () {
  'use strict';

  var PLACEHOLDER = '/img/placeholder.png';
  var GENERIC_ERROR = 'We could not load this product. Please try again.';
  // api.js messages for these statuses are written for users (network problem, rate limit), so they are shown.
  var SHOW_API_MESSAGE = [0, 429];
  var NOT_FOUND_TITLE = 'Product not found';
  var NOT_FOUND_TEXT = 'This product does not exist or is no longer available.';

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

  function show(element) {
    element.classList.remove('d-none');
  }

  function hide(element) {
    element.classList.add('d-none');
  }

  var loadingBox = byId('product-loading');
  var stateBox = byId('product-state');
  var detail = byId('product-detail');
  var actions = byId('product-actions');
  var requestCounter = 0;
  var currentProduct = null;

  // ---- the id -----------------------------------------------------------------------------
  function readId() {
    var value = new URLSearchParams(window.location.search).get('id');
    return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value.trim()) ? value.trim().toLowerCase() : null;
  }

  // ---- image safety (the same rule as ui.js) ----------------------------------------------
  function safeImage(image) {
    if (typeof image !== 'string') return PLACEHOLDER;
    if (image === PLACEHOLDER) return image;
    if (/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    // An image uploaded in Cloudinary mode (task 11.4): only this exact https shape (project folder, random name).
    if (/^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]{1,64}\/image\/upload\/(?:v\d{1,15}\/)?campuskart\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    if (/^\/demo\/[A-Za-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$/.test(image)) return image;
    return PLACEHOLDER;
  }

  // ---- states -----------------------------------------------------------------------------
  function showOnly(which) {
    hide(loadingBox);
    hide(stateBox);
    hide(detail);
    if (which) show(which);
  }

  function showNotFound() {
    document.title = NOT_FOUND_TITLE + ' - CampusKart';
    clear(stateBox);
    var box = make('div', 'text-center py-5');
    box.appendChild(make('h1', 'h4 mb-3', NOT_FOUND_TITLE));
    box.appendChild(make('p', 'text-muted mb-4', NOT_FOUND_TEXT));
    var products = make('a', 'btn btn-primary me-2', 'Browse products');
    products.setAttribute('href', '/products.html');
    var home = make('a', 'btn btn-outline-primary', 'Go to the homepage');
    home.setAttribute('href', '/');
    box.appendChild(products);
    box.appendChild(home);
    stateBox.appendChild(box);
    showOnly(stateBox);
  }

  function showError(err) {
    clear(stateBox);
    var box = make('div', 'text-center py-5');
    var alert = make('div', 'alert alert-danger d-inline-block');
    alert.setAttribute('role', 'alert');
    var known = err instanceof window.ApiError && SHOW_API_MESSAGE.indexOf(err.status) !== -1 && err.message;
    alert.textContent = known ? err.message : GENERIC_ERROR;
    var retry = make('button', 'btn btn-outline-primary d-block mx-auto', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', load);
    box.appendChild(alert);
    box.appendChild(retry);
    stateBox.appendChild(box);
    showOnly(stateBox);
  }

  // ---- rendering --------------------------------------------------------------------------
  function renderDescription(text) {
    var target = byId('product-description');
    clear(target);
    var value = typeof text === 'string' ? text : '';
    var lines = value.split(/\r?\n/).filter(function (line) {
      return line.trim() !== '';
    });
    if (lines.length === 0) {
      target.appendChild(make('p', 'text-muted mb-0', 'No description provided.'));
      return;
    }
    // One paragraph per line, so the seller's line breaks are kept (text only, never HTML).
    lines.forEach(function (line) {
      target.appendChild(make('p', 'mb-2', line));
    });
  }

  function inCart(id) {
    return window.getCart().indexOf(id) !== -1;
  }

  function refreshBadge() {
    if (window.CampusKartLayout && typeof window.CampusKartLayout.refreshCartBadge === 'function') window.CampusKartLayout.refreshCartBadge();
  }

  function setInCartButton(button) {
    button.textContent = 'In Your Cart';
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
  }

  // Feedback for every way addToCart() can answer (cart.js).
  function onAddToCart(button) {
    var result = window.addToCart(currentProduct._id);
    if (result.ok) {
      window.toast('Added to your cart', 'success');
      refreshBadge();
      setInCartButton(button);
      return;
    }
    switch (result.reason) {
      case 'anonymous':
        return; // cart.js is already sending the visitor to the login page, with this page as "next"
      case 'duplicate':
        window.toast('This item is already in your cart.', 'info');
        setInCartButton(button);
        return;
      case 'full':
        window.toast('Your cart is full (20 items at most). Remove an item first.', 'warning');
        return;
      case 'storage':
        window.toast('We could not save your cart. Please check your browser settings and try again.', 'danger');
        return;
      case 'admin':
        window.toast('Admin accounts cannot add items to the cart.', 'warning');
        return;
      default:
        window.toast('This product could not be added to your cart.', 'danger');
    }
  }

  function renderActions(product) {
    clear(actions);
    var user = window.getUser();
    var isAdmin = !!user && user.role === 'admin';
    var isOwner = !!user && !!product.seller && typeof product.seller._id === 'string' && user.id.toLowerCase() === product.seller._id.toLowerCase();

    if (isAdmin) return; // admins have no cart and no Edit button here (design 5.2 and 6.3)

    if (isOwner) {
      // The owner never sees Add to Cart. Edit is shown even for a sold product (the edit page explains).
      var edit = make('a', 'btn btn-outline-primary btn-lg', 'Edit');
      edit.setAttribute('href', '/add-product.html?id=' + encodeURIComponent(product._id));
      actions.appendChild(edit);
      return;
    }

    var button = make('button', 'btn btn-primary btn-lg', 'Add to Cart');
    button.type = 'button';
    if (product.status === 'sold') {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
    } else if (inCart(product._id)) {
      setInCartButton(button);
    } else {
      button.addEventListener('click', function () {
        onAddToCart(button);
      });
    }
    actions.appendChild(button);
  }

  function render(product) {
    currentProduct = product;
    document.title = product.title + ' - CampusKart';

    var image = byId('product-image');
    image.setAttribute('src', safeImage(product.image));
    image.setAttribute('alt', product.title);

    byId('product-title').textContent = product.title;
    byId('product-price').textContent = window.formatPrice(product.price);
    var posted = window.formatDate(product.createdAt);
    byId('product-posted').textContent = posted ? 'Posted ' + posted : '';

    var condition = byId('product-condition');
    condition.textContent = typeof product.condition === 'string' ? product.condition : '';
    if (condition.textContent === '') hide(condition);
    else show(condition);
    byId('product-category').textContent = typeof product.category === 'string' ? product.category : '';

    var sold = byId('product-sold');
    if (product.status === 'sold') show(sold);
    else hide(sold);

    renderDescription(product.description);
    byId('seller-name').textContent = typeof product.seller.name === 'string' ? product.seller.name : '';
    byId('seller-department').textContent = typeof product.seller.department === 'string' ? product.seller.department : '';

    renderActions(product);
    showOnly(detail);
  }

  // ---- loading ----------------------------------------------------------------------------
  async function load() {
    var id = readId();
    if (!id) {
      showNotFound(); // a missing or malformed id: no request is made
      return;
    }
    var mine = ++requestCounter;
    window.showLoading(loadingBox, 'Loading product...');
    showOnly(loadingBox);
    try {
      var data = await window.api('/products/' + id);
      if (mine !== requestCounter) return; // a newer request was started
      var product = data && data.product;
      var valid = product && typeof product === 'object' && typeof product._id === 'string' && typeof product.title === 'string' && typeof product.price === 'number' && product.seller && typeof product.seller === 'object';
      if (!valid) {
        showError(null);
        return;
      }
      render(product);
    } catch (err) {
      if (mine !== requestCounter) return;
      if (err instanceof window.ApiError && err.status === 404) showNotFound();
      else showError(err);
    }
  }

  load();
})();
