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

  // Outline icons (Lucide style, drawn inline, so no icon library is needed). Fixed strings, never user data.
  var NAV_ICONS = {
    Home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    Products: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    Login: '<circle cx="16" cy="8" r="3.2"/><path d="M10.5 20.5v-1a4.5 4.5 0 0 1 4.5-4.5h2a4.5 4.5 0 0 1 4.5 4.5v1"/><path d="M2 12h7"/><path d="m6 8 4 4-4 4"/>',
    Signup: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    Sell: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    'My Listings': '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
    'Incoming Orders': '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
    'My Orders': '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    Cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.5L23 7H6"/>',
    Profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    'Admin Panel': '<path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/>',
    Logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  };
  function navIcon(label) {
    var span = create('span', 'ck-nav-icon');
    span.setAttribute('aria-hidden', 'true');
    var paths = NAV_ICONS[label];
    if (paths) {
      span.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
        paths +
        '</svg>';
    }
    return span;
  }
  function buildNavbar() {
    var user = currentUser();

    var nav = create('nav', 'navbar navbar-expand-lg bg-white ck-navbar');
    nav.id = NAVBAR_ID;
    nav.setAttribute('aria-label', 'Main navigation');
    var container = create('div', 'container');

    var brand = create('a', 'navbar-brand ck-brand');
    brand.setAttribute('href', '/');
    var logo = create('span', 'ck-brand-logo');
    logo.setAttribute('aria-hidden', 'true');
    // Static logo markup, no dynamic data.
    logo.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l1 12H4L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
    brand.appendChild(logo);
    brand.appendChild(create('span', '', 'CampusKart'));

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
        var button = create('button', 'nav-link btn btn-link');
        button.appendChild(navIcon('Logout'));
        button.appendChild(create('span', '', 'Logout'));
        button.setAttribute('type', 'button');
        button.addEventListener('click', function () {
          if (typeof window.logout === 'function') window.logout();
        });
        item.appendChild(button);
      } else {
        var anchor = create('a', 'nav-link');
        anchor.setAttribute('href', link.href);
        anchor.appendChild(navIcon(link.label));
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
    var footer = create('footer', 'ck-footer mt-5 py-4 text-center text-muted');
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
