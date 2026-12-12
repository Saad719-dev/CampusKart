/* chatbot.js - the AI shopping assistant chat widget (task 9.2, design 6.1, 6.2, 6.3; requirements 9.1, 9.5, 9.7).
 *
 * Plain script, no modules. It is NOT named in any HTML page: layout.js adds <script src="/js/chatbot.js"> at
 * runtime and calls window.CampusKartChatbot.init() once the file has loaded (design 6.1). So the widget appears on
 * every page that loads layout.js (all public, user and admin pages, and 404.html), for visitors and logged-in users.
 *
 *   - A floating button (bottom right) opens and closes a chat panel. Escape and the panel's close button close it;
 *     opening focuses the message box and closing returns focus to the button. On phones the panel is full-width.
 *   - The message (1-300 characters) is sent with a direct fetch to POST /api/ai/assistant as JSON { message }.
 *     api.js is not used, because 404.html does not load it and the endpoint is public (no token is needed).
 *   - While waiting, a typing indicator is shown and the box, Send and the example button are disabled, so only one
 *     request runs at a time. They are enabled again after every outcome.
 *   - The answer's `reply` is shown, then up to 8 products as cards built by ui.js productCardHtml() (it escapes every
 *     value and links each card to its product page). No products: the reply plus a "Browse categories" link.
 *   - 400 and 429 show the server's message; a network failure or an unexpected reply shows a friendly message.
 *   - The conversation is kept in memory only (a new page starts a new conversation).
 *   - User and assistant text is set with textContent, never as HTML; there are no inline event handlers (CSP).
 */
(function () {
  'use strict';

  if (window.CampusKartChatbot) return; // loaded twice: keep the first copy only

  var ENDPOINT = '/api/ai/assistant';
  var MAX_LENGTH = 300;
  var MAX_PRODUCTS = 8;
  var REQUEST_TIMEOUT_MS = 30000; // the server answers within about 10 s even when Gemini is slow
  var BROWSE_HREF = '/products.html';

  var WELCOME = 'Hi! Tell me what you are looking for, in English or Roman Urdu, and I will look for matching listings.';
  var EXAMPLE = 'calculator under 1500';
  var EMPTY_MESSAGE = 'Please type what you are looking for.';
  var TOO_LONG_MESSAGE = 'Please keep your message to ' + MAX_LENGTH + ' characters or fewer.';
  var NETWORK_MESSAGE = 'I could not reach the server. Please check your connection and try again.';
  var UNEXPECTED_MESSAGE = 'Sorry, something went wrong. Please try again in a moment.';
  var TIMEOUT_MESSAGE = 'That took too long. Please try again.';

  var started = false;
  var busy = false;
  // Outline icons (Lucide style, drawn inline so no icon library is needed). Static strings only.
  var ICON_OPEN = '<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
  var ICON_PATHS = {
    bot: '<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M2 14h2M20 14h2M9 13v2M15 13v2"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    minimize: '<path d="m6 9 6 6 6-6"/>',
  };
  function iconHtml(name, size) {
    return ICON_OPEN.split('{s}').join(String(size)) + ICON_PATHS[name] + '</svg>';
  }
  function iconSpan(name, size, className) {
    var span = make('span', className || 'ck-chat-icon');
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = iconHtml(name, size); // fixed markup from this file, never server or user text
    return span;
  }
  var closing = false;
  var CLOSE_MS = 170;
  var root, toggle, panel, closeButton, messages, form, input, sendButton, counter, exampleButton;

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function isOpen() {
    return !panel.hidden && !closing;
  }

  function scrollToEnd() {
    messages.scrollTop = messages.scrollHeight;
  }

  // ---- messages ---------------------------------------------------------------------------
  function addMessage(kind, text) {
    var bubble = make('div', 'ck-chat-msg ' + (kind === 'user' ? 'ck-chat-msg-user' : 'ck-chat-msg-bot'));
    if (kind === 'error') bubble.className += ' ck-chat-msg-error';
    var label = make('span', 'visually-hidden', kind === 'user' ? 'You: ' : 'Assistant: ');
    bubble.appendChild(label);
    bubble.appendChild(document.createTextNode(String(text)));
    messages.appendChild(bubble);
    scrollToEnd();
    return bubble;
  }

  function isProduct(product) {
    return product && typeof product === 'object' && typeof product._id === 'string' && /^[a-f0-9]{24}$/i.test(product._id);
  }

  // Cards come only from ui.js productCardHtml(), which escapes every value and allows only safe image paths.
  function addProducts(products) {
    var list = make('div', 'ck-chat-results');
    list.setAttribute('aria-label', 'Matching listings');
    if (typeof window.productCardHtml === 'function') {
      list.innerHTML = products.map(window.productCardHtml).join('');
    } else {
      products.forEach(function (product) {
        var link = make('a', 'product-card p-2', typeof product.title === 'string' ? product.title : 'View product');
        link.setAttribute('href', '/product.html?id=' + encodeURIComponent(product._id));
        list.appendChild(link);
      });
    }
    messages.appendChild(list);
  }

  function addBrowseLink() {
    var link = make('a', 'btn btn-outline-primary btn-sm ck-chat-browse', 'Browse categories');
    link.setAttribute('href', BROWSE_HREF);
    messages.appendChild(link);
  }

  function showAnswer(data) {
    addMessage('bot', data.reply);
    var products = data.products.filter(isProduct).slice(0, MAX_PRODUCTS);
    if (products.length > 0) addProducts(products);
    else addBrowseLink();
    scrollToEnd();
  }

  // ---- typing indicator and busy state ----------------------------------------------------
  var typing = null;

  function showTyping() {
    typing = make('div', 'ck-chat-msg ck-chat-msg-bot');
    typing.setAttribute('role', 'status');
    var dots = make('span', 'ck-chat-typing');
    dots.setAttribute('aria-hidden', 'true');
    dots.appendChild(make('span'));
    dots.appendChild(make('span'));
    dots.appendChild(make('span'));
    typing.appendChild(dots);
    typing.appendChild(make('span', 'visually-hidden', 'The assistant is typing...'));
    messages.appendChild(typing);
    scrollToEnd();
  }

  function hideTyping() {
    if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
    typing = null;
  }

  function setBusy(isBusy) {
    busy = isBusy;
    input.disabled = isBusy;
    sendButton.disabled = isBusy;
    exampleButton.disabled = isBusy;
    if (isBusy) messages.setAttribute('aria-busy', 'true');
    else messages.removeAttribute('aria-busy');
  }

  function updateCounter() {
    counter.textContent = input.value.length + '/' + MAX_LENGTH;
  }

  // ---- talking to the server --------------------------------------------------------------
  // Resolves to { ok, status, data } where data is the parsed JSON body or null.
  async function post(message) {
    var controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS) : null;
    try {
      var init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ message: message }),
      };
      if (controller) init.signal = controller.signal;
      var response = await window.fetch(ENDPOINT, init);
      var data = null;
      try {
        var text = await response.text();
        data = text ? JSON.parse(text) : null;
      } catch (err) {
        data = null;
      }
      return { ok: response.ok, status: response.status, data: data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function isAnswer(data) {
    return data && typeof data === 'object' && typeof data.reply === 'string' && data.reply.trim() !== '' && Array.isArray(data.products);
  }

  // 400: the field message (errors.message) or the general message. 429: the server's message.
  function serverMessage(data) {
    if (!data || typeof data !== 'object') return '';
    if (data.errors && typeof data.errors === 'object' && typeof data.errors.message === 'string' && data.errors.message) return data.errors.message;
    return typeof data.message === 'string' ? data.message : '';
  }

  async function send(message) {
    if (busy) return; // one request at a time
    var text = typeof message === 'string' ? message.trim() : '';
    if (text === '') {
      addMessage('error', EMPTY_MESSAGE);
      input.focus();
      return;
    }
    if (text.length > MAX_LENGTH) {
      addMessage('error', TOO_LONG_MESSAGE);
      input.focus();
      return;
    }

    addMessage('user', text);
    input.value = '';
    updateCounter();
    setBusy(true);
    showTyping();
    try {
      var result = await post(text);
      hideTyping();
      if (result.ok && isAnswer(result.data)) {
        showAnswer(result.data);
      } else if ((result.status === 400 || result.status === 429) && serverMessage(result.data)) {
        addMessage('error', serverMessage(result.data));
      } else {
        addMessage('error', UNEXPECTED_MESSAGE);
      }
    } catch (err) {
      hideTyping();
      addMessage('error', err && err.name === 'AbortError' ? TIMEOUT_MESSAGE : NETWORK_MESSAGE);
    } finally {
      hideTyping();
      setBusy(false); // the box, Send and the example are enabled again after every outcome
      if (isOpen()) input.focus();
    }
  }

  // ---- open / close -----------------------------------------------------------------------
  function finishClose() {
    panel.hidden = true;
    panel.classList.remove('is-closing');
    closing = false;
  }
  function open() {
    if (closing) finishClose();
    panel.hidden = false;
    root.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    scrollToEnd();
    if (!input.disabled) input.focus();
  }

  function close() {
    if (panel.hidden || closing) return;
    root.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      finishClose();
      return;
    }
    closing = true;
    panel.classList.add('is-closing');
    setTimeout(finishClose, CLOSE_MS);
  }

  // ---- building the widget ----------------------------------------------------------------
  function build() {
    root = make('div', 'ck-chat');
    root.id = 'ck-chat';

    toggle = make('button', 'ck-chat-toggle');
    toggle.type = 'button';
    toggle.id = 'ck-chat-toggle';
    toggle.setAttribute('aria-controls', 'ck-chat-panel');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.appendChild(iconSpan('bot', 28, 'ck-chat-toggle-icon'));
    toggle.appendChild(make('span', 'visually-hidden', 'Ask CampusKart AI'));
    // Small visible label above the button (the button itself keeps its accessible name).
    var tip = make('span', 'ck-chat-tip', 'Ask AI Assistant');
    tip.setAttribute('aria-hidden', 'true');

    panel = make('section', 'ck-chat-panel');
    panel.id = 'ck-chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'ck-chat-title');
    panel.hidden = true;

    var header = make('div', 'ck-chat-header');
    var title = make('h2', 'ck-chat-title', 'CampusKart Assistant');
    title.id = 'ck-chat-title';
    var heading = make('div', 'ck-chat-heading');
    heading.appendChild(iconSpan('bot', 22, 'ck-chat-avatar'));
    var headingText = make('div', 'ck-chat-heading-text');
    headingText.appendChild(title);
    headingText.appendChild(make('span', 'ck-chat-subtitle', 'Finds listings for you'));
    heading.appendChild(headingText);
    closeButton = make('button', 'ck-chat-close');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Close chat');
    closeButton.appendChild(iconSpan('minimize', 20));
    header.appendChild(heading);
    header.appendChild(closeButton);

    messages = make('div', 'ck-chat-messages');
    messages.id = 'ck-chat-messages';
    messages.setAttribute('role', 'log');
    messages.setAttribute('aria-live', 'polite');
    messages.setAttribute('aria-label', 'Chat messages');
    messages.setAttribute('tabindex', '0'); // the scrollable area can be scrolled with the keyboard

    var welcome = addMessageTo(messages, WELCOME);
    welcome.appendChild(document.createElement('br'));
    exampleButton = make('button', 'ck-chat-example', 'Try: ' + EXAMPLE);
    exampleButton.type = 'button';
    exampleButton.setAttribute('aria-label', 'Use the example: ' + EXAMPLE);
    welcome.appendChild(exampleButton);

    form = make('form', 'ck-chat-form');
    form.setAttribute('novalidate', '');
    var label = make('label', 'visually-hidden', 'Your message');
    label.setAttribute('for', 'ck-chat-input');
    var group = make('div', 'ck-chat-inputbar');
    input = make('input', 'ck-chat-input');
    input.type = 'text';
    input.id = 'ck-chat-input';
    input.name = 'message';
    input.setAttribute('maxlength', String(MAX_LENGTH));
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('placeholder', 'e.g. ' + EXAMPLE);
    input.setAttribute('aria-describedby', 'ck-chat-counter');
    sendButton = make('button', 'ck-chat-send');
    sendButton.type = 'submit';
    sendButton.setAttribute('aria-label', 'Send');
    sendButton.appendChild(iconSpan('send', 18));
    group.appendChild(input);
    group.appendChild(sendButton);
    counter = make('div', 'ck-chat-counter', '0/' + MAX_LENGTH);
    counter.id = 'ck-chat-counter';
    form.appendChild(label);
    form.appendChild(group);
    form.appendChild(counter);

    panel.appendChild(header);
    panel.appendChild(messages);
    panel.appendChild(form);
    root.appendChild(panel);
    root.appendChild(tip);
    root.appendChild(toggle);

    // ---- events (no inline handlers) ----
    toggle.addEventListener('click', function () {
      if (isOpen()) close();
      else open();
    });
    closeButton.addEventListener('click', close);
    root.addEventListener('keydown', function (event) {
      if ((event.key === 'Escape' || event.key === 'Esc') && isOpen()) {
        event.preventDefault();
        close();
      }
    });
    input.addEventListener('input', updateCounter);
    exampleButton.addEventListener('click', function () {
      if (busy) return;
      input.value = EXAMPLE;
      updateCounter();
      input.focus();
    });
    form.addEventListener('submit', function (event) {
      event.preventDefault(); // Enter or Send: no page reload
      send(input.value);
    });

    // Before the footer, so layout.js's footer stays the last element of <body>.
    var footer = document.getElementById('ck-footer');
    if (footer && footer.parentNode === document.body) document.body.insertBefore(root, footer);
    else document.body.appendChild(root);
  }

  function addMessageTo(container, text) {
    var bubble = make('div', 'ck-chat-msg ck-chat-msg-bot');
    bubble.appendChild(make('span', 'visually-hidden', 'Assistant: '));
    bubble.appendChild(document.createTextNode(text));
    container.appendChild(bubble);
    return bubble;
  }

  // Safe to call more than once: only the first call builds the widget.
  function init() {
    if (started || !document.body) return;
    started = true;
    build();
  }

  window.CampusKartChatbot = { init: init };
})();
