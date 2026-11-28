/* login.js - the log in page (task 4.5, design 6.3).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see login.html).
 *   - ?blocked=1 shows "Your account has been blocked." above the form.
 *   - The form is checked on the client with the same rules as the server, then sent to POST /api/auth/login.
 *   - Success: the session is stored (token and { id, name, role } only) and the page goes to the safe "next"
 *     destination, or to the home page. A wrong password shows the server's generic message in the form, with no
 *     redirect and no reload.
 *   - The cart is never read, changed or cleared here.
 */
(function () {
  'use strict';

  var GENERIC_ERROR = 'Something went wrong. Please try again.';
  // Messages from these statuses are written for users by the server (or by api.js for status 0), so they are shown.
  var SHOW_SERVER_MESSAGE = [0, 400, 401, 403, 429];
  var FIELDS = ['email', 'password'];

  var form = document.getElementById('login-form');
  var submitButton = document.getElementById('submit-button');
  var generalError = document.getElementById('form-error');
  var blockedAlert = document.getElementById('blocked-alert');
  var busy = false;

  function byId(id) {
    return document.getElementById(id);
  }

  // ---- messages ---------------------------------------------------------------------------
  function showGeneral(message) {
    generalError.textContent = message;
    generalError.classList.remove('d-none');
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
    generalError.classList.add('d-none');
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

  // ---- where to go after login ------------------------------------------------------------
  // The "next" value from the address, kept on this site by getSafeNext(). The login and signup pages themselves
  // are never a destination (that would show the form again), so they become the home page.
  function nextTarget() {
    var raw = new URLSearchParams(window.location.search).get('next');
    var safe = window.getSafeNext(raw);
    var path = safe.split(/[?#]/)[0];
    try {
      path = decodeURIComponent(path);
    } catch (err) {
      return '/';
    }
    path = path.toLowerCase();
    if (path === '/login.html' || path === '/signup.html') return '/';
    return safe;
  }

  // ---- validation (same rules as the server: routes/auth.js, "login") ----------------------
  // The server only needs both values to be present; it does not check the e-mail format or the password length.
  function validate(values) {
    var errors = {};
    if (values.email.trim() === '') errors.email = 'Email is required';
    if (values.password === '') errors.password = 'Password is required';
    return errors;
  }

  function readValues() {
    return { email: byId('email').value, password: byId('password').value };
  }

  // ---- server errors ----------------------------------------------------------------------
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

  function setBusy(isBusy) {
    busy = isBusy;
    submitButton.disabled = isBusy;
    if (isBusy) submitButton.setAttribute('aria-busy', 'true');
    else submitButton.removeAttribute('aria-busy');
  }

  async function onSubmit(event) {
    event.preventDefault(); // no page reload
    if (busy) return; // a request is already running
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

    setBusy(true);
    var navigating = false;
    try {
      var data = await window.api('/auth/login', { method: 'POST', body: { email: values.email, password: values.password } });
      if (!data || !window.setSession(data.token, data.user)) {
        showGeneral(GENERIC_ERROR);
        return;
      }
      navigating = true; // the page is leaving: the button stays disabled
      window.location.replace(nextTarget());
    } catch (err) {
      showApiError(err);
    } finally {
      if (!navigating) setBusy(false);
    }
  }

  if (new URLSearchParams(window.location.search).get('blocked') === '1') {
    blockedAlert.textContent = 'Your account has been blocked.';
    blockedAlert.classList.remove('d-none');
  }
  form.addEventListener('submit', onSubmit);
})();
