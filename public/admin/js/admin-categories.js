/* admin-categories.js - the admin categories page (task 7.7, design 4.3 and 6.3, requirements 12.4, 12.5 and 12.6).
 *
 * Loaded as /admin/js/admin-categories.js after /js/api.js, /js/auth.js, /js/ui.js and /js/layout.js (design 2).
 *   - requireAdmin(): a visitor is sent to login (and comes back here), a normal user is sent to the home page. Nothing is
 *     requested or drawn before that check passes. (The page file is public; the API is what refuses non-admins.)
 *   - GET /api/admin/categories -> { items: [{ _id, name, productCount }] } (all of them, no paging) is shown as a table
 *     of name, number of products and actions.
 *   - Add: the form sends POST /api/admin/categories with { name } (trimmed). A validation answer (400 with errors.name)
 *     or a duplicate (409) is shown in red under the form; on success the form is cleared and the list is loaded again.
 *   - Rename: an inline input with Save and Cancel in the row (never window.prompt). Save sends PUT
 *     /api/admin/categories/:id with { name } (trimmed). Errors (400 errors.name, 409 duplicate, 409 "used by N
 *     product(s)") are shown under the input and the row stays in edit mode; on success the list is loaded again.
 *   - Delete: confirmAction() first (cancel sends nothing), then DELETE /api/admin/categories/:id. A category in use
 *     gets a 409 whose message (with the product count) is shown.
 *   - Rename and Delete are offered for every category, also those in use, so the server's 409 message can be shown
 *     (the server is what protects a category that products use).
 *   - A row's buttons are locked while its request runs (and stay locked across reloads); the add button likewise.
 *     The server's own message is shown for every API error; these answers never log the admin out.
 *   - Loading, empty, error (with Retry) states. Stale answers are ignored. Nothing here writes a category name: the
 *     public pages (home, filters, add-product form) read the same list from the database, so a change shows up there at once.
 *   - Server values are written with textContent / attributes, never as raw HTML.
 */
(function () {
  'use strict';

  var me = window.requireAdmin();
  if (!me) return; // a visitor or a normal user is on the way somewhere else

  var LOAD_ERROR = 'We could not load the categories. Please try again.';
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

  var resultsTarget = byId('categories-results');
  var countTarget = byId('category-count');
  var addForm = byId('add-form');
  var addInput = byId('add-name');
  var addButton = byId('add-button');
  var addError = byId('add-error');

  var items = []; // the categories as last loaded
  var editingId = null; // the category being renamed
  var editError = ''; // the message shown under the rename input
  var editTyped = null; // what the admin typed in the rename input (kept when a save fails), or null for the stored name
  var busyIds = {}; // category ids with a request in flight: their buttons stay disabled, even after a reload
  var rowButtons = {}; // category id -> its buttons on the page now (rebuilt with every render)
  var adding = false;

  // The message to show for an error: the field message for a validation answer, else the server's own text.
  function errorText(err) {
    if (!(err instanceof window.ApiError)) return ACTION_ERROR;
    var field = err.data && err.data.errors && typeof err.data.errors.name === 'string' ? err.data.errors.name : '';
    if (field) return field;
    if (typeof err.message === 'string' && err.message.trim() !== '') return err.message;
    return ACTION_ERROR;
  }

  function toastType(err) {
    return err instanceof window.ApiError && err.status === 409 ? 'warning' : err instanceof window.ApiError && err.status === 404 ? 'info' : 'danger';
  }

  // ---- rendering --------------------------------------------------------------------------
  function trackButton(id, button) {
    (rowButtons[id] = rowButtons[id] || []).push(button);
    if (busyIds[id]) button.disabled = true;
    return button;
  }

  function buildRow(category) {
    var id = category._id;
    var row = make('tr');
    row.setAttribute('data-id', id);
    var editing = editingId === id;

    var nameCell = make('td');
    nameCell.setAttribute('data-role', 'name');
    if (editing) {
      var input = make('input', 'form-control form-control-sm');
      input.type = 'text';
      input.setAttribute('maxlength', '40');
      input.value = editTyped !== null ? editTyped : category.name;
      input.setAttribute('aria-label', 'New name for ' + category.name);
      input.setAttribute('data-role', 'edit-input');
      // live preview while the admin types the new name
      var renamePreview = make('span', 'ck-cat-preview-wrap');
      renamePreview.setAttribute('aria-hidden', 'true');
      var renameGroup = make('div', 'ck-cat-rename-group d-flex align-items-center gap-2');
      renameGroup.appendChild(renamePreview);
      renameGroup.appendChild(input);
      nameCell.appendChild(renameGroup);
      function updateRenamePreview() { renamePreview.innerHTML = typeof window.CategoryIcons !== 'undefined' ? window.CategoryIcons.html(input.value.trim() || category.name, { size: 20 }) : ''; }
      input.addEventListener('input', updateRenamePreview);
      updateRenamePreview();
      input.addEventListener('keydown', function (event) {
        if (event && event.key === 'Enter') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          onSave(category, input);
        }
      });
      var error = make('div', 'text-danger small mt-1', editError);
      error.setAttribute('data-role', 'edit-error');
      error.setAttribute('role', 'alert');
      nameCell.appendChild(error);
      row.appendChild(nameCell);
      row.appendChild(make('td', '', String(category.productCount)));
      var editActions = make('td', 'text-nowrap');
      var group = make('div', 'd-flex flex-wrap gap-2');
      var save = trackButton(id, make('button', 'btn btn-primary btn-sm', 'Save'));
      save.type = 'button';
      save.setAttribute('data-action', 'save');
      save.addEventListener('click', function () {
        onSave(category, input);
      });
      var cancel = trackButton(id, make('button', 'btn btn-outline-secondary btn-sm', 'Cancel'));
      cancel.type = 'button';
      cancel.setAttribute('data-action', 'cancel');
      cancel.addEventListener('click', function () {
        if (busyIds[id]) return;
        editingId = null;
        editError = '';
        editTyped = null;
        render();
      });
      group.appendChild(save);
      group.appendChild(cancel);
      editActions.appendChild(group);
      row.appendChild(editActions);
      return row;
    }

    var iconWrap = make('span', 'ck-cat-preview-wrap');
    iconWrap.setAttribute('aria-hidden', 'true');
    if (typeof window.CategoryIcons !== 'undefined') iconWrap.innerHTML = window.CategoryIcons.html(category.name, { size: 18 });
    nameCell.appendChild(iconWrap);
    nameCell.appendChild(document.createTextNode('\u00A0' + category.name));
    row.appendChild(nameCell);
    var count = make('td', '', String(category.productCount));
    count.setAttribute('data-role', 'count');
    row.appendChild(count);
    var actions = make('td', 'text-nowrap');
    var buttons = make('div', 'd-flex flex-wrap gap-2');
    var rename = trackButton(id, make('button', 'btn btn-outline-primary btn-sm', 'Rename'));
    rename.type = 'button';
    rename.setAttribute('data-action', 'rename');
    rename.addEventListener('click', function () {
      if (busyIds[id]) return;
      editingId = id;
      editError = '';
      editTyped = null;
      render();
    });
    var remove = trackButton(id, make('button', 'btn btn-outline-danger btn-sm', 'Delete'));
    remove.type = 'button';
    remove.setAttribute('data-action', 'delete');
    remove.addEventListener('click', function () {
      onDelete(category);
    });
    buttons.appendChild(rename);
    buttons.appendChild(remove);
    actions.appendChild(buttons);
    row.appendChild(actions);
    return row;
  }

  function render() {
    clear(resultsTarget);
    rowButtons = {};
    countTarget.textContent = items.length === 1 ? '1 category' : items.length + ' categories';
    if (items.length === 0) {
      window.showEmpty(resultsTarget, 'There are no categories yet. Add the first one above.');
      return;
    }
    var wrapper = make('div', 'table-responsive');
    var table = make('table', 'table table-hover align-middle');
    var head = make('thead');
    var headRow = make('tr');
    ['Name', 'Products', 'Actions'].forEach(function (label) {
      var cell = make('th', '', label);
      cell.setAttribute('scope', 'col');
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = make('tbody');
    items.forEach(function (category) {
      body.appendChild(buildRow(category));
    });
    table.appendChild(body);
    wrapper.appendChild(table);
    resultsTarget.appendChild(wrapper);
  }

  function showError(err) {
    clear(resultsTarget);
    countTarget.textContent = '';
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
    resultsTarget.appendChild(box);
  }

  // ---- loading ----------------------------------------------------------------------------
  var request = 0;

  async function load() {
    var mine = ++request;
    window.showLoading(resultsTarget, 'Loading categories...');
    countTarget.textContent = '';
    try {
      var data = await window.api('/admin/categories');
      if (mine !== request) return; // a newer request was started: this answer is out of date
      var valid = data && Array.isArray(data.items);
      if (!valid) {
        showError(null);
        return;
      }
      items = data.items.filter(function (category) {
        return category && typeof category === 'object' && validId(category._id) && typeof category.name === 'string' && typeof category.productCount === 'number';
      });
      if (editingId && !items.some(function (category) { return category._id === editingId; })) {
        editingId = null; // the category being renamed is gone
        editError = '';
        editTyped = null;
      }
      render();
    } catch (err) {
      if (mine !== request) return;
      showError(err);
    }
  }

  // ---- add --------------------------------------------------------------------------------
  // ---- live icon preview next to the add input -----------------------------------------------------------------------
  // The span is inserted into the DOM once and updated whenever the text changes.
  var addPreview = make('span', 'ck-cat-preview-wrap');
  addPreview.setAttribute('aria-hidden', 'true');
  addButton.parentNode.insertBefore(addPreview, addButton);
  function updateAddPreview() {
    if (typeof window.CategoryIcons === 'undefined') { addPreview.innerHTML = ''; return; }
    var v = addInput.value.trim();
    addPreview.innerHTML = v === '' ? '' : window.CategoryIcons.html(v, { size: 20 });
  }
  addInput.addEventListener('input', updateAddPreview);
  updateAddPreview();
  addForm.addEventListener('submit', async function (event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    if (adding) return; // a request is already running
    var name = addInput.value.trim();
    if (name === '') {
      addError.textContent = 'Category name is required';
      addInput.focus();
      return;
    }
    if (name.length > 40) {
      addError.textContent = 'Category name must be 40 characters or fewer';
      addInput.focus();
      return;
    }
    adding = true; // set at once, so a second submit cannot start another request
    addButton.disabled = true;
    addError.textContent = '';
    try {
      await window.api('/admin/categories', { method: 'POST', body: { name: name } });
      addInput.value = '';
      updateAddPreview();
      window.toast('Category added', 'success');
      adding = false;
      addButton.disabled = false;
      await load();
    } catch (err) {
      addError.textContent = errorText(err);
      adding = false;
      addButton.disabled = false;
    }
  });

  // ---- rename -----------------------------------------------------------------------------
  function setRowBusy(id, busy) {
    var buttons = rowButtons[id] || [];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
  }

  async function onSave(category, input) {
    var id = category._id;
    if (busyIds[id]) return; // a request for this category is already running
    var name = typeof input.value === 'string' ? input.value.trim() : '';
    if (name === '') {
      editError = 'Category name is required';
      editTyped = name;
      render();
      return;
    }
    if (name.length > 40) {
      editError = 'Category name must be 40 characters or fewer';
      editTyped = name;
      render();
      return;
    }
    busyIds[id] = true; // set at once, so a second click cannot start another request
    setRowBusy(id, true);
    var reload = false;
    try {
      await window.api('/admin/categories/' + encodeURIComponent(id), { method: 'PUT', body: { name: name } });
      window.toast('Category saved', 'success');
      editingId = null;
      editError = '';
      editTyped = null;
      reload = true;
    } catch (err) {
      editError = errorText(err);
      editTyped = name; // keep what was typed
      window.toast(editError, toastType(err));
      // The row stays in edit mode with the message under the input. A category that is gone is reloaded away.
      if (err instanceof window.ApiError && err.status === 404) reload = true;
    }
    delete busyIds[id];
    if (reload) {
      await load();
    } else {
      render(); // shows the message under the input, with the typed text kept
    }
  }

  // ---- delete -----------------------------------------------------------------------------
  async function onDelete(category) {
    var id = category._id;
    if (busyIds[id]) return; // a request for this category is already running: no second question either
    var message = 'Delete the category "' + category.name + '"?\n\nA category that products use cannot be deleted. This cannot be undone.';
    if (!window.confirmAction(message)) return;
    busyIds[id] = true;
    setRowBusy(id, true);
    var reload = false;
    try {
      await window.api('/admin/categories/' + encodeURIComponent(id), { method: 'DELETE' });
      window.toast('Category deleted', 'success');
      reload = true;
    } catch (err) {
      window.toast(errorText(err), toastType(err));
      if (err instanceof window.ApiError && (err.status === 404 || err.status === 409)) reload = true; // the data changed: show it
    }
    delete busyIds[id];
    if (reload) await load();
    else setRowBusy(id, false);
  }

  load();
})();
