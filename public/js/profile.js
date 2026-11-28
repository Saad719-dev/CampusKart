/* profile.js - the profile page (task 4.6, design 6.3, requirement 1.8).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see profile.html).
 *   - Any logged-in account may open it (requireLogin()); a visitor is sent to the login page and the work stops.
 *   - GET /api/auth/me fills the details (name, email, phone, department, role, member since) and the form.
 *   - Only name, phone and department can be edited. The email, role and member-since date are read-only.
 *   - Saving sends PUT /api/auth/me with exactly { name, phone, department }. Nothing else is ever sent.
 *     When nothing changed, no request is made.
 *   - After a successful save the details and the form are refreshed from the server's answer, and the stored
 *     session ({ id, name, role }) is updated through setSession() so the saved name stays in step.
 *   - Expired and blocked sessions are handled by api.js (redirect to login); the cart is never touched.
 */
(function () {
  'use strict';

  if (!window.requireLogin()) return; // a visitor is on the way to the login page

  var GENERIC_LOAD_ERROR = 'We could not load your profile. Please try again.';
  var GENERIC_ERROR = 'Something went wrong. Please try again.';
  // api.js messages for these statuses are written for users (network problem or rate limit), so they are shown.
  var SHOW_SERVER_MESSAGE = [0, 400, 429];
  var FIELDS = ['name', 'phone', 'department'];
  // The same rules and messages as signup (routes/auth.js).
  var PHONE_PATTERN = /^\d{7,15}$/;
  var MAX_NAME_LENGTH = 60;
  var MAX_DEPARTMENT_LENGTH = 60;
  var TOKEN_KEY = 'campuskart_token';

  function byId(id) {
    return document.getElementById(id);
  }

  var loadingBox = byId('profile-loading');
  var loadError = byId('load-error');
  var loadErrorMessage = byId('load-error-message');
  var retryButton = byId('retry-button');
  var content = byId('profile-content');
  var form = byId('profile-form');
  var submitButton = byId('submit-button');
  var generalError = byId('form-error');

  var current = null; // the profile as the server last returned it
  var loadingNow = false;
  var busy = false;

  function show(element) {
    element.classList.remove('d-none');
  }

  function hide(element) {
    element.classList.add('d-none');
  }

  function text(value) {
    return value === undefined || value === null ? '' : String(value);
  }

  // ---- showing the profile ----------------------------------------------------------------
  function render(user) {
    current = { name: text(user.name), phone: text(user.phone), department: text(user.department) };
    byId('detail-name').textContent = text(user.name);
    byId('detail-email').textContent = text(user.email);
    byId('detail-phone').textContent = text(user.phone);
    byId('detail-department').textContent = text(user.department);
    byId('detail-role').textContent = user.role === 'admin' ? 'Admin' : 'User';
    byId('detail-since').textContent = window.formatDate(user.createdAt);
    FIELDS.forEach(function (field) {
      byId(field).value = current[field];
    });
  }

  // ---- loading ----------------------------------------------------------------------------
  function showLoadError(err) {
    hide(loadingBox);
    hide(content);
    var status = err instanceof window.ApiError ? err.status : -1;
    var message = SHOW_SERVER_MESSAGE.indexOf(status) !== -1 && err.message ? err.message : GENERIC_LOAD_ERROR;
    loadErrorMessage.textContent = message;
    show(loadError);
    // 401 and 403: api.js has ended the session and is sending the user to the login page, so retrying is pointless.
    if (status === 401 || status === 403) hide(retryButton);
    else show(retryButton);
  }

  async function load() {
    if (loadingNow) return;
    loadingNow = true;
    hide(content);
    hide(loadError);
    window.showLoading(loadingBox, 'Loading your profile...');
    show(loadingBox);
    try {
      var data = await window.api('/auth/me');
      if (!data || !data.user || typeof data.user !== 'object') {
        showLoadError(null);
        return;
      }
      hide(loadingBox);
      render(data.user);
      show(content);
    } catch (err) {
      showLoadError(err);
    } finally {
      loadingNow = false;
    }
  }

  // ---- messages ---------------------------------------------------------------------------
  function showGeneral(message) {
    generalError.textContent = message;
    show(generalError);
  }

  function showFieldError(field, message) {
    var input = byId(field);
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', field + '-error');
    byId(field + '-error').textContent = message;
  }

  function clearErrors() {
    generalError.textContent = '';
    hide(generalError);
    FIELDS.forEach(function (field) {
      var input = byId(field);
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      byId(field + '-error').textContent = '';
    });
  }

  function focusFirstInvalid(errors) {
    for (var i = 0; i < FIELDS.length; i++) {
      if (errors[FIELDS[i]]) {
        byId(FIELDS[i]).focus();
        return;
      }
    }
  }

  // ---- validation (same rules and messages as signup) -------------------------------------
  function validate(values) {
    var errors = {};
    var name = values.name.trim();
    if (name === '') errors.name = 'Name is required';
    else if (name.length > MAX_NAME_LENGTH) errors.name = 'Name must be 60 characters or fewer';

    // The phone number is checked exactly as typed (no trimming, no stripping of spaces or "+").
    if (values.phone === '') errors.phone = 'Phone is required';
    else if (!PHONE_PATTERN.test(values.phone)) errors.phone = 'Phone must be 7 to 15 digits';

    var department = values.department.trim();
    if (department === '') errors.department = 'Department is required';
    else if (department.length > MAX_DEPARTMENT_LENGTH) errors.department = 'Department must be 60 characters or fewer';
    return errors;
  }

  function readValues() {
    return { name: byId('name').value, phone: byId('phone').value, department: byId('department').value };
  }

  // The server trims the name and the department, so a difference in surrounding spaces alone is not a change.
  function hasChanged(values) {
    return values.name.trim() !== current.name || values.phone !== current.phone || values.department.trim() !== current.department;
  }

  // ---- saving -----------------------------------------------------------------------------
  function showApiError(err) {
    if (!(err instanceof window.ApiError)) {
      showGeneral(GENERIC_ERROR);
      return;
    }
    if (err.status === 400 && err.data && err.data.errors && typeof err.data.errors === 'object') {
      var shown = {};
      FIELDS.forEach(function (field) {
        if (typeof err.data.errors[field] === 'string') {
          showFieldError(field, err.data.errors[field]);
          shown[field] = true;
        }
      });
      if (Object.keys(shown).length > 0) {
        focusFirstInvalid(shown);
        return;
      }
    }
    showGeneral(SHOW_SERVER_MESSAGE.indexOf(err.status) !== -1 && err.message ? err.message : GENERIC_ERROR);
  }

  // Keeps the stored { id, name, role } in step with the saved profile. Uses the existing token as it is.
  function syncSession(user) {
    var token = null;
    try {
      token = window.localStorage.getItem(TOKEN_KEY);
    } catch (err) {
      token = null;
    }
    if (token) window.setSession(token, user);
  }

  function setBusy(isBusy) {
    busy = isBusy;
    submitButton.disabled = isBusy;
    if (isBusy) submitButton.setAttribute('aria-busy', 'true');
    else submitButton.removeAttribute('aria-busy');
  }

  async function onSubmit(event) {
    event.preventDefault(); // no page reload
    if (busy || !current) return; // a request is already running, or the profile is not loaded
    clearErrors();
    var values = readValues();
    var errors = validate(values);
    if (Object.keys(errors).length > 0) {
      FIELDS.forEach(function (field) {
        if (errors[field]) showFieldError(field, errors[field]);
      });
      focusFirstInvalid(errors);
      return;
    }
    if (!hasChanged(values)) {
      window.toast('No changes to save', 'info');
      return;
    }

    setBusy(true);
    try {
      // Exactly these three fields; the email, role and everything else are never sent.
      var data = await window.api('/auth/me', { method: 'PUT', body: { name: values.name, phone: values.phone, department: values.department } });
      if (!data || !data.user || typeof data.user !== 'object') {
        showGeneral(GENERIC_ERROR);
        return;
      }
      render(data.user);
      syncSession(data.user);
      window.toast('Profile updated', 'success');
    } catch (err) {
      showApiError(err);
    } finally {
      setBusy(false);
    }
  }

  form.addEventListener('submit', onSubmit);
  retryButton.addEventListener('click', load);
  load();
})();
