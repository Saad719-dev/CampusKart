/* layout.js - the navbar, footer and chat widget for every page (task 4.4, design 6.1 and 6.4).
 *
 * Plain script, no modules. Load it AFTER ui.js, auth.js and cart.js (it uses getUser(), logout() and
 * cartCount()), normally as the last script of a page. It needs Bootstrap's CSS only: the mobile menu button is
 * handled here, so Bootstrap's JavaScript is not required.
 *
 * What it does when the page is ready:
 *   - inserts a "Skip to main content" link as the FIRST child of <body>, then the navbar right after it, and the
 *     footer as the LAST child (each once; a second run does not add a second copy). The skip link (task 10.3) is
 *     hidden until it gets keyboard focus; it moves focus to the page's <main> (given id "ck-main" if it has no id).
 *     A page without <main> gets no skip link;
 *   - builds the navbar for the current state:
 *       visitor : Home, Products, Login, Signup
 *       user    : Home, Products, Sell, My Listings, Incoming Orders, My Orders, Cart (badge), Profile, Logout
 *       admin   : Home, Products, Admin Panel, Profile, Logout   (no Sell, My Listings, Incoming Orders, My Orders, Cart)
 *   - loads the chat widget at runtime (see below).
 *
 * Global added to `window`:
 *   CampusKartLayout.refreshCartBadge()   re-reads the cart count into the navbar badge. Call it after the cart
 *                                          changes on the SAME page (the browser's "storage" event only reaches
 *                                          OTHER tabs, and cart.js does not send events).
 *
 * Other tabs: a "storage" event for the cart key refreshes the badge; one for campuskart_token or campuskart_user
 * (login, logout or another account in another tab) rebuilds the navbar.
 *
 * Chat widget: layout.js never names chatbot.js in a page's HTML. It adds <script src="/js/chatbot.js"> at runtime
 * and starts the widget only if the file registered window.CampusKartChatbot with an init() function. If the file
 * is missing, fails to load, registers nothing or init() throws, the widget is skipped silently and the navbar and
 * footer are not affected.
 *
 * Everything dynamic is set with textContent / setAttribute (nothing is built from HTML text) and there are no
 * inline event handlers (the CSP does not allow them). layout.js never writes to the cart and never calls the API.
 */
(function () {
  'use strict';

  if (window.CampusKartLayout) return; // loaded twice: keep the first copy only

  var NAVBAR_ID = 'ck-navbar';
  var MENU_ID = 'ck-nav-menu';
  var BADGE_ID = 'ck-cart-badge';
  var FOOTER_ID = 'ck-footer';
  var SKIP_ID = 'ck-skip-link';
  var MAIN_ID = 'ck-main';
  var CHATBOT_SCRIPT_ID = 'ck-chatbot-script';
  var CHATBOT_SRC = '/js/chatbot.js';
  var ACCOUNT_KEYS = ['campuskart_token', 'campuskart_user'];
  var CART_KEY_PREFIX = 'campuskart_cart_';

  var started = false;
  var chatbotStarted = false;

  function create(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function currentUser() {
    return typeof window.getUser === 'function' ? window.getUser() : null;
  }

  // The links of each state. All paths are absolute so they work from /admin/ pages too.
  function linksFor(user) {
    var home = { label: 'Home', href: '/' };
    var products = { label: 'Products', href: '/products.html' };
    var profile = { label: 'Profile', href: '/profile.html' };
    if (!user) {
      return [home, products, { label: 'Login', href: '/login.html' }, { label: 'Signup', href: '/signup.html' }];
    }
    if (user.role === 'admin') {
      return [home, products, { label: 'Admin Panel', href: '/admin/dashboard.html', section: '/admin/' }, profile, { logout: true }];
    }
    return [
      home,
      products,
      { label: 'Sell', href: '/add-product.html' },
      { label: 'My Listings', href: '/my-listings.html' },
      { label: 'Incoming Orders', href: '/incoming-orders.html' },
      { label: 'My Orders', href: '/my-orders.html' },
      { label: 'Cart', href: '/cart.html', badge: true },
      profile,
      { logout: true },
    ];
  }

  // Is this link the page that is open now? Home is "/" or "/index.html"; Admin Panel covers every /admin/ page.
  function isCurrent(link) {
    var path = window.location.pathname;
    if (link.href === '/') return path === '/' || path === '/index.html';
    if (link.section) return path.indexOf(link.section) === 0;
    return path === link.href;
  }

  function buildNavbar() {
    var user = currentUser();

    var nav = create('nav', 'navbar navbar-expand-lg bg-white border-bottom shadow-sm');
    nav.id = NAVBAR_ID;
    nav.setAttribute('aria-label', 'Main navigation');
    var container = create('div', 'container');

    var brand = create('a', 'navbar-brand fw-bold', 'CampusKart');
    brand.setAttribute('href', '/');

    // Mobile menu button: works without Bootstrap's JavaScript.
    var toggler = create('button', 'navbar-toggler');
    toggler.setAttribute('type', 'button');
    toggler.setAttribute('aria-controls', MENU_ID);
    toggler.setAttribute('aria-expanded', 'false');
    toggler.setAttribute('aria-label', 'Toggle navigation');
    toggler.appendChild(create('span', 'navbar-toggler-icon'));

    var menu = create('div', 'collapse navbar-collapse');
    menu.id = MENU_ID;
    var list = create('ul', 'navbar-nav ms-auto mb-2 mb-lg-0');

    toggler.addEventListener('click', function () {
      var open = menu.className.split(' ').indexOf('show') !== -1;
      if (open) {
        menu.className = menu.className
          .split(' ')
          .filter(function (c) {
            return c !== 'show';
          })
          .join(' ');
      } else {
        menu.className = menu.className + ' show';
      }
      toggler.setAttribute('aria-expanded', open ? 'false' : 'true');
    });

    linksFor(user).forEach(function (link) {
      var item = create('li', 'nav-item');
      if (link.logout) {
        var button = create('button', 'nav-link btn btn-link', 'Logout');
        button.setAttribute('type', 'button');
        button.addEventListener('click', function () {
          if (typeof window.logout === 'function') window.logout();
        });
        item.appendChild(button);
      } else {
        var anchor = create('a', 'nav-link');
        anchor.setAttribute('href', link.href);
        anchor.appendChild(create('span', '', link.label));
        if (link.badge) {
          var badge = create('span', 'badge rounded-pill text-bg-primary ms-1', String(safeCount()));
          badge.id = BADGE_ID;
          anchor.appendChild(badge);
        }
        if (isCurrent(link)) {
          anchor.className = 'nav-link active';
          anchor.setAttribute('aria-current', 'page');
        }
        item.appendChild(anchor);
      }
      list.appendChild(item);
    });

    menu.appendChild(list);
    container.appendChild(brand);
    container.appendChild(toggler);
    container.appendChild(menu);
    nav.appendChild(container);
    return nav;
  }

  function safeCount() {
    try {
      return typeof window.cartCount === 'function' ? window.cartCount() : 0;
    } catch (err) {
      return 0;
    }
  }

  // Puts a fresh navbar in place of the old one, or first in <body> when there is none yet.
  function mountNavbar() {
    var body = document.body;
    var fresh = buildNavbar();
    var old = document.getElementById(NAVBAR_ID);
    if (old && old.parentNode) old.parentNode.replaceChild(fresh, old);
    else body.insertBefore(fresh, body.firstChild);
  }

  function mountFooter() {
    if (document.getElementById(FOOTER_ID)) return;
    var footer = create('footer', 'border-top bg-white mt-5 py-4 text-center text-muted');
    footer.id = FOOTER_ID;
    var container = create('div', 'container');
    container.appendChild(create('small', '', 'CampusKart \u00A9 ' + new Date().getFullYear()));
    footer.appendChild(container);
    document.body.appendChild(footer);
  }

  // ---- skip link (task 10.3) ------------------------------------------------------------
  // First in <body>, before the navbar, so it is the first thing Tab reaches. Activating it (Enter or a click) moves
  // focus to <main>; the next Tab then goes to the first control of the page content. The navbar is later replaced
  // in place (mountNavbar), so the link stays first.
  function mountSkipLink() {
    if (document.getElementById(SKIP_ID)) return;
    var main = document.querySelector('main');
    if (!main) return;
    if (!main.id) main.id = MAIN_ID;
    main.setAttribute('data-ck-skip-target', '');

    var link = create('a', 'ck-skip-link', 'Skip to main content');
    link.id = SKIP_ID;
    link.setAttribute('href', '#' + main.id);
    link.addEventListener('click', function (event) {
      event.preventDefault(); // no change to the address bar
      main.setAttribute('tabindex', '-1'); // a container can receive focus from code only
      main.focus();
    });
    document.body.insertBefore(link, document.body.firstChild);
  }

  function refreshCartBadge() {
    var badge = document.getElementById(BADGE_ID);
    if (badge) badge.textContent = String(safeCount());
  }

  // ---- chat widget ------------------------------------------------------------------------
  function startChatbot() {
    if (chatbotStarted) return;
    try {
      var chatbot = window.CampusKartChatbot;
      if (chatbot && typeof chatbot.init === 'function') {
        chatbotStarted = true;
        chatbot.init();
      }
    } catch (err) {
      /* the widget is optional: skip it silently */
    }
  }

  function loadChatbot() {
    try {
      if (document.getElementById(CHATBOT_SCRIPT_ID)) return;
      var script = document.createElement('script');
      script.id = CHATBOT_SCRIPT_ID;
      script.src = CHATBOT_SRC;
      script.async = true;
      script.addEventListener('load', startChatbot);
      script.addEventListener('error', function () {
        /* missing or blocked: skip silently */
      });
      // In <head>, so the footer stays the last child of <body>.
      (document.head || document.body).appendChild(script);
    } catch (err) {
      /* skip silently */
    }
  }

  // ---- start ------------------------------------------------------------------------------
  function start() {
    if (started || !document.body) return;
    started = true;
    mountNavbar();
    mountSkipLink(); // inserted before the navbar
    mountFooter();
    loadChatbot();
  }

  // "storage" only fires for changes made in OTHER tabs.
  window.addEventListener('storage', function (event) {
    if (!started) return;
    var key = event ? event.key : null;
    if (key === null || ACCOUNT_KEYS.indexOf(key) !== -1) {
      mountNavbar(); // another account, login or logout: different links and a different cart
    } else if (typeof key === 'string' && key.indexOf(CART_KEY_PREFIX) === 0) {
      refreshCartBadge();
    }
  });

  window.CampusKartLayout = { refreshCartBadge: refreshCartBadge };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
