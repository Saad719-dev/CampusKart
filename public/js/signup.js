/* signup.js - the sign up page (task 4.5, design 6.3).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see signup.html).
 *   - The form is checked on the client with the same rules as the server, then sent to POST /api/auth/signup
 *     as { name, email, password, phone, department }. Values are sent as typed (the server trims name, e-mail
 *     and department); the phone number is never changed.
 *   - Success: the session is stored (token and { id, name, role } only; the e-mail and phone are NOT kept in the
 *     browser) and the page goes to the safe "next" destination, or to the home page.
 *   - 400 shows the server's field errors, 409 (e-mail already registered) shows under the e-mail field, 429 and
 *     other problems show in the general message area.
 *   - The cart is never read, changed or cleared here.
 */
(function () {
  'use strict';

  var GENERIC_ERROR = 'Something went wrong. Please try again.';
  var SHOW_SERVER_MESSAGE = [0, 400, 401, 403, 409, 429];
  var FIELDS = ['name', 'email', 'password', 'phone', 'department'];
  // The same rules as routes/auth.js and models/User.js.
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE_PATTERN = /^\d{7,15}$/;
  var MIN_PASSWORD_LENGTH = 8;
  var MAX_NAME_LENGTH = 60;
  var MAX_DEPARTMENT_LENGTH = 60;

  var form = document.getElementById('signup-form');
  var submitButton = document.getElementById('submit-button');
  var generalError = document.getElementById('form-error');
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

  // ---- where to go after signup -----------------------------------------------------------
  // Same rule as the login page: only a path on this site, and never the login or signup page itself.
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

  // ---- validation (same rules and messages as the server: routes/auth.js, "signup") -------
  function validate(values) {
    var errors = {};

    var name = values.name.trim();
    if (name === '') errors.name = 'Name is required';
    else if (name.length > MAX_NAME_LENGTH) errors.name = 'Name must be 60 characters or fewer';

    var email = values.email.trim().toLowerCase();
    if (email === '') errors.email = 'Email is required';
    else if (!EMAIL_PATTERN.test(email)) errors.email = 'Email format is invalid';

    // The password is never trimmed: spaces count, exactly as the server hashes it.
    if (values.password === '') errors.password = 'Password is required';
    else if (values.password.length < MIN_PASSWORD_LENGTH) errors.password = 'Password must be at least ' + MIN_PASSWORD_LENGTH + ' characters';

    // The phone number is checked exactly as typed (no trimming, no stripping of spaces or "+").
    if (values.phone === '') errors.phone = 'Phone is required';
    else if (!PHONE_PATTERN.test(values.phone)) errors.phone = 'Phone must be 7 to 15 digits';

    var department = values.department.trim();
    if (department === '') errors.department = 'Department is required';
    else if (department.length > MAX_DEPARTMENT_LENGTH) errors.department = 'Department must be 60 characters or fewer';

    return errors;
  }

  function readValues() {
    var values = {};
    FIELDS.forEach(function (field) {
      values[field] = byId(field).value;
    });
    return values;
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
    if (err.status === 409) {
      // "Email is already registered": belongs to the e-mail field.
      showFieldError('email', err.message || 'Email is already registered');
      byId('email').focus();
      return;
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
      var data = await window.api('/auth/signup', {
        method: 'POST',
        body: { name: values.name, email: values.email, password: values.password, phone: values.phone, department: values.department },
      });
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

  form.addEventListener('submit', onSubmit);
})();
