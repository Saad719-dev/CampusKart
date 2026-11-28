/* add-product.js - the "Sell an item" / "Edit your product" page (task 5.4, design 6.3, requirements 2.1 to 2.4, 12.6).
 *
 * Needs ui.js, auth.js, cart.js, layout.js and api.js loaded before it (see add-product.html).
 *   - requireUser(): a visitor is sent to login (and comes back here); an admin is sent to the home page.
 *   - No "id" in the address = ADD mode. An id that is 24 hex characters = EDIT mode. An id that is present but not
 *     valid shows the friendly not-found message and makes no request.
 *   - Add:  POST /api/products with FormData (title, description, price, category, condition, optional image) and then
 *           the new product's page is opened.
 *   - Edit: GET /api/products/:id fills the form (only the owner may edit, and only an available product). Saving sends
 *           ALL the fields with PUT /api/products/:id (the image only when a new one was chosen: the old image stays
 *           when none is chosen). When nothing changed no request is sent. The server stays the final authority.
 *   - The categories come from GET /api/categories; no category name is written in this file or in the HTML. In edit
 *     mode a category that is no longer listed is kept as an extra selected option.
 *   - The image is checked before upload (extension AND type must match, JPG/PNG/WEBP, 2 MB at most) and previewed
 *     with FileReader (the Content-Security-Policy does not allow blob: images).
 *   - Everything from the server is shown with textContent / values / setAttribute, never as HTML.
 *   - "Generate description" (task 8.3, requirements 8.1 to 8.4) sends the title and any filled-in category, condition
 *     and price to POST /api/ai/description and puts the answer in the description box, where it stays editable. Text
 *     already in the box is only replaced after a confirm. Generating and saving share one busy lock, so they never
 *     run at the same time. When the AI fails, a toast shows the server's friendly message and the description can
 *     still be written by hand; saving never depends on the AI.
 *   - There is no way to remove an image.
 */
(function () {
  'use strict';

  if (!window.requireUser()) return; // a visitor or an admin is on the way somewhere else

  var PLACEHOLDER = '/img/placeholder.png';
  var MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  var MIME_BY_EXTENSION = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
  var IMAGE_TYPE_ERROR = 'Only JPG, PNG or WEBP images are allowed.';
  var IMAGE_SIZE_ERROR = 'Image is too large. The maximum size is 2 MB.';
  var IMAGE_READ_ERROR = 'The image could not be read. Please choose it again.';
  var IMAGE_SERVER_MESSAGES = [IMAGE_TYPE_ERROR, IMAGE_SIZE_ERROR, 'Unexpected file field', 'The upload could not be read. Please send the form again.'];
  var CONDITIONS = ['New', 'Like New', 'Used'];
  var FIELDS = ['title', 'price', 'category', 'condition', 'description', 'image'];
  var GENERIC_ERROR = 'Something went wrong. Please try again.';
  var LOAD_ERROR = 'We could not load this product. Please try again.';
  // Messages for these statuses are written for users (by the server or by api.js for status 0), so they are shown.
  var SHOW_MESSAGE = [0, 400, 403, 409, 429];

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

  var user = window.getUser();
  var heading = byId('page-heading');
  var loadingBox = byId('page-loading');
  var stateBox = byId('page-state');
  var formCard = byId('form-card');
  var form = byId('product-form');
  var generalError = byId('form-error');
  var submitButton = byId('submit-button');
  var cancelLink = byId('cancel-link');
  var titleInput = byId('title');
  var priceInput = byId('price');
  var categorySelect = byId('category');
  var categoryStatus = byId('category-status');
  var conditionSelect = byId('condition');
  var descriptionInput = byId('description');
  var imageInput = byId('image');
  var imagePreview = byId('image-preview');
  var generateButton = byId('generate-button');
  var GENERATE_LABEL = 'Generate description';

  // ---- mode -------------------------------------------------------------------------------
  var params = new URLSearchParams(window.location.search);
  var hasId = params.has('id');
  var rawId = params.get('id');
  var productId = hasId && typeof rawId === 'string' && /^[a-f0-9]{24}$/i.test(rawId.trim()) ? rawId.trim().toLowerCase() : null;
  var editing = hasId;

  var original = null; // the product as loaded, in edit mode
  var currentImage = PLACEHOLDER; // what the preview shows when no new file is chosen
  var busy = false; // one lock for saving AND generating: only one of them runs at a time
  var formReady = false;

  // ---- image path safety (the same rule as ui.js) -----------------------------------------
  function safeImage(image) {
    if (typeof image !== 'string') return PLACEHOLDER;
    if (image === PLACEHOLDER) return image;
    if (/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    // An image uploaded in Cloudinary mode (task 11.4): only this exact https shape (project folder, random name).
    if (/^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]{1,64}\/image\/upload\/(?:v\d{1,15}\/)?campuskart\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(image)) return image;
    if (/^\/demo\/[A-Za-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$/.test(image)) return image;
    return PLACEHOLDER;
  }

  // ---- page states ------------------------------------------------------------------------
  function showOnly(which) {
    hide(loadingBox);
    hide(stateBox);
    hide(formCard);
    if (which) show(which);
  }

  function showState(title, message, links) {
    clear(stateBox);
    var box = make('div', 'text-center py-4');
    box.appendChild(make('h2', 'h5 mb-3', title));
    box.appendChild(make('p', 'text-muted mb-4', message));
    links.forEach(function (link, index) {
      var anchor = make('a', index === 0 ? 'btn btn-primary me-2' : 'btn btn-outline-primary', link.text);
      anchor.setAttribute('href', link.href);
      box.appendChild(anchor);
    });
    stateBox.appendChild(box);
    showOnly(stateBox);
  }

  function showNotFound() {
    document.title = 'Product not found - CampusKart';
    showState('Product not found', 'This product does not exist or is no longer available.', [
      { text: 'Browse products', href: '/products.html' },
      { text: 'Go to the homepage', href: '/' },
    ]);
  }

  function productLink() {
    return '/product.html?id=' + encodeURIComponent(productId);
  }

  function showDenied() {
    showState('You cannot edit this product', 'You can only edit products that you listed yourself.', [
      { text: 'Back to the product', href: productLink() },
      { text: 'Browse products', href: '/products.html' },
    ]);
  }

  function showSold() {
    showState('This product has been sold', 'A sold product cannot be edited.', [
      { text: 'Back to the product', href: productLink() },
      { text: 'Browse products', href: '/products.html' },
    ]);
  }

  function showLoadError(err) {
    clear(stateBox);
    var box = make('div', 'text-center py-4');
    var alert = make('div', 'alert alert-danger d-inline-block');
    alert.setAttribute('role', 'alert');
    var known = err instanceof window.ApiError && (err.status === 0 || err.status === 429) && err.message;
    alert.textContent = known ? err.message : LOAD_ERROR;
    var retry = make('button', 'btn btn-outline-primary d-block mx-auto', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', loadProduct);
    box.appendChild(alert);
    box.appendChild(retry);
    stateBox.appendChild(box);
    showOnly(stateBox);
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

  function clearFieldError(field) {
    var input = byId(field);
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    byId(field + '-error').textContent = '';
  }

  function clearErrors() {
    generalError.textContent = '';
    hide(generalError);
    FIELDS.forEach(clearFieldError);
  }

  function focusFirstInvalid(errors) {
    for (var i = 0; i < FIELDS.length; i++) {
      if (errors[FIELDS[i]]) {
        byId(FIELDS[i]).focus();
        return;
      }
    }
  }

  // ---- the submit button ------------------------------------------------------------------
  // It stays disabled while a request runs (saving or generating) and until a category is chosen.
  // The Generate button is disabled while a request runs and until the form is ready.
  function updateSubmitState() {
    submitButton.disabled = busy || !formReady || categorySelect.value === '';
    generateButton.disabled = busy || !formReady;
  }

  function setBusy(isBusy) {
    busy = isBusy;
    if (isBusy) submitButton.setAttribute('aria-busy', 'true');
    else submitButton.removeAttribute('aria-busy');
    updateSubmitState();
  }

  // ---- categories -------------------------------------------------------------------------
  var categoryNames = [];
  var selectedCategory = '';
  var categoryRequest = 0;

  function option(value, label) {
    var element = document.createElement('option');
    element.value = value;
    element.textContent = label;
    return element;
  }

  // "Choose a category", every name from the API, and the selected one even when the API does not list it.
  function rebuildCategoryOptions() {
    clear(categorySelect);
    categorySelect.appendChild(option('', 'Choose a category'));
    categoryNames.forEach(function (name) {
      categorySelect.appendChild(option(name, name));
    });
    if (selectedCategory !== '' && categoryNames.indexOf(selectedCategory) === -1) categorySelect.appendChild(option(selectedCategory, selectedCategory));
    categorySelect.value = selectedCategory;
    updateSubmitState();
  }

  categorySelect.addEventListener('change', function () {
    selectedCategory = categorySelect.value;
    updateSubmitState();
  });

  function showCategoryError(err) {
    categoryStatus.textContent = '';
    var known = err instanceof window.ApiError && (err.status === 0 || err.status === 429) && err.message;
    categoryStatus.appendChild(make('span', 'text-danger', known ? err.message : 'Could not load the categories.'));
    var retry = make('button', 'btn btn-link btn-sm p-0 ms-2 align-baseline', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', loadCategories);
    categoryStatus.appendChild(retry);
  }

  async function loadCategories() {
    var mine = ++categoryRequest;
    categoryStatus.textContent = 'Loading categories...';
    try {
      var data = await window.api('/categories');
      if (mine !== categoryRequest) return; // a newer request is running
      var items = data && Array.isArray(data.items) ? data.items : null;
      if (!items) {
        showCategoryError(null);
        return;
      }
      categoryNames = [];
      items.forEach(function (item) {
        if (item && typeof item.name === 'string' && item.name.trim() !== '' && categoryNames.indexOf(item.name) === -1) categoryNames.push(item.name);
      });
      selectedCategory = categorySelect.value;
      rebuildCategoryOptions();
      categoryStatus.textContent = '';
    } catch (err) {
      if (mine !== categoryRequest) return;
      showCategoryError(err);
    }
  }

  // ---- image: check and preview -----------------------------------------------------------
  var previewCounter = 0;

  function selectedFile() {
    return imageInput.files && imageInput.files[0] ? imageInput.files[0] : null;
  }

  // The extension AND the type must belong together (like the server), and the size must fit.
  function checkFile(file) {
    var name = typeof file.name === 'string' ? file.name : '';
    var dot = name.lastIndexOf('.');
    var extension = dot <= 0 ? '' : name.slice(dot).toLowerCase(); // like the server: a name such as ".png" has no extension
    if (!Object.prototype.hasOwnProperty.call(MIME_BY_EXTENSION, extension) || MIME_BY_EXTENSION[extension] !== file.type) return IMAGE_TYPE_ERROR;
    if (typeof file.size !== 'number' || !(file.size >= 0 && file.size <= MAX_IMAGE_BYTES)) return IMAGE_SIZE_ERROR;
    return '';
  }

  function resetPreview() {
    previewCounter++; // a read that is still running must not change the preview any more
    imagePreview.setAttribute('src', currentImage);
    imagePreview.setAttribute('alt', editing ? 'Current image' : 'Image preview');
  }

  function previewFile(file) {
    var mine = ++previewCounter;
    var reader = new window.FileReader();
    reader.addEventListener('load', function () {
      if (mine !== previewCounter) return;
      var result = reader.result;
      // Only a data URL of an image type is ever used as the preview source.
      if (typeof result === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(result)) {
        imagePreview.setAttribute('src', result);
        imagePreview.setAttribute('alt', 'Preview of the new image');
      } else {
        resetPreview();
        showFieldError('image', IMAGE_READ_ERROR);
      }
    });
    reader.addEventListener('error', function () {
      if (mine !== previewCounter) return;
      resetPreview();
      showFieldError('image', IMAGE_READ_ERROR);
    });
    reader.readAsDataURL(file);
  }

  imageInput.addEventListener('change', function () {
    clearFieldError('image');
    var file = selectedFile();
    if (!file) {
      resetPreview();
      return;
    }
    var problem = checkFile(file);
    if (problem) {
      showFieldError('image', problem);
      imageInput.value = ''; // the refused file is not kept in the form
      resetPreview();
      return;
    }
    previewFile(file);
  });

  // ---- validation (the same rules and messages as the server) -----------------------------
  function parsePrice(text) {
    var number = Number(text);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function readValues() {
    return { title: titleInput.value, price: priceInput.value, category: categorySelect.value, condition: conditionSelect.value, description: descriptionInput.value };
  }

  function validate(values, file) {
    var errors = {};
    var title = values.title.trim();
    if (title === '') errors.title = 'Title is required';
    else if (title.length > 100) errors.title = 'Title must be 100 characters or fewer';

    var price = values.price.trim();
    if (price === '') errors.price = 'Price is required';
    else if (parsePrice(price) === null) errors.price = 'Price must be a number greater than 0';

    if (values.category === '') errors.category = 'Category is required';

    if (values.condition === '') errors.condition = 'Condition is required';
    else if (CONDITIONS.indexOf(values.condition) === -1) errors.condition = 'Condition must be New, Like New or Used';

    if (values.description.trim().length > 1000) errors.description = 'Description must be 1000 characters or fewer';

    if (file) {
      var problem = checkFile(file);
      if (problem) errors.image = problem;
    }
    return errors;
  }

  // Edit mode: has anything the user can change really changed?
  function hasChanges(values, file) {
    if (file) return true;
    return (
      values.title.trim() !== original.title ||
      parsePrice(values.price.trim()) !== original.price ||
      values.category !== original.category ||
      values.condition !== original.condition ||
      values.description.trim() !== original.description
    );
  }

  // ---- saving -----------------------------------------------------------------------------
  function showApiError(err) {
    if (!(err instanceof window.ApiError)) {
      showGeneral(GENERIC_ERROR);
      return;
    }
    if (err.status === 404 && editing) {
      showNotFound(); // the product was deleted while the form was open
      return;
    }
    if (err.status === 409 && editing) {
      showSold(); // the product was sold while the form was open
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
    if (err.status === 400 && IMAGE_SERVER_MESSAGES.indexOf(err.message) !== -1) {
      showFieldError('image', err.message);
      imageInput.focus();
      return;
    }
    showGeneral(SHOW_MESSAGE.indexOf(err.status) !== -1 && err.message ? err.message : GENERIC_ERROR);
  }

  async function onSubmit(event) {
    event.preventDefault(); // no page reload
    if (busy || !formReady) return; // a request is already running, or the form is not ready
    clearErrors();
    var values = readValues();
    var file = selectedFile();
    var errors = validate(values, file);
    if (Object.keys(errors).length > 0) {
      FIELDS.forEach(function (field) {
        if (errors[field]) showFieldError(field, errors[field]);
      });
      focusFirstInvalid(errors);
      return;
    }
    if (editing && !hasChanges(values, file)) {
      window.toast('No changes to save', 'info');
      return;
    }

    var body = new window.FormData();
    body.append('title', values.title);
    body.append('description', values.description);
    body.append('price', values.price);
    body.append('category', values.category);
    body.append('condition', values.condition);
    if (file) body.append('image', file); // without a file the server keeps the current image

    setBusy(true);
    var navigating = false;
    try {
      var data = await window.api(editing ? '/products/' + productId : '/products', { method: editing ? 'PUT' : 'POST', body: body });
      var saved = data && data.product;
      if (!saved || typeof saved._id !== 'string' || !/^[a-f0-9]{24}$/i.test(saved._id)) {
        showGeneral(GENERIC_ERROR);
        return;
      }
      navigating = true; // the page is leaving: the button stays disabled
      window.location.assign('/product.html?id=' + encodeURIComponent(saved._id));
    } catch (err) {
      showApiError(err);
    } finally {
      if (!navigating) setBusy(false);
    }
  }

  form.addEventListener('submit', onSubmit);

  // ---- AI: generate a description (task 8.3) ----------------------------------------------
  var GENERATE_FIELDS = ['title', 'price', 'category', 'condition', 'description'];
  var GENERATE_ERROR_FIELDS = ['title', 'price', 'category', 'condition']; // what POST /ai/description can report
  var GENERATE_SUCCESS = 'Description generated. You can edit it before publishing.';
  var REPLACE_QUESTION = 'Replace the current description with a generated one?';

  // Shows "Generating..." with a small spinner, or the normal label. Built with the DOM, never as HTML.
  function setGenerating(isGenerating) {
    busy = isGenerating; // the shared lock: Publish waits too
    clear(generateButton);
    if (isGenerating) {
      var spinner = make('span', 'spinner-border spinner-border-sm me-1');
      spinner.setAttribute('aria-hidden', 'true');
      generateButton.appendChild(spinner);
      generateButton.appendChild(document.createTextNode('Generating\u2026'));
      generateButton.setAttribute('aria-busy', 'true');
    } else {
      generateButton.textContent = GENERATE_LABEL;
      generateButton.removeAttribute('aria-busy');
    }
    descriptionInput.readOnly = isGenerating; // typing cannot be overwritten by the answer
    updateSubmitState();
  }

  // The same rules and messages as the server (routes/ai.js) for the fields that are sent.
  // Returns { errors, body }: body holds the trimmed title and only the optional values that are filled in.
  function readGenerateInput() {
    var values = readValues();
    var errors = {};
    var body = {};
    var title = values.title.trim();
    if (title === '') errors.title = 'Title is required';
    else if (title.length > 100) errors.title = 'Title must be 100 characters or fewer';
    else body.title = title;

    var priceText = values.price.trim();
    if (priceText !== '') {
      var price = parsePrice(priceText);
      if (price === null) errors.price = 'Price must be a number greater than 0';
      else body.price = price;
    }
    if (values.category !== '') body.category = values.category;
    if (values.condition !== '' && CONDITIONS.indexOf(values.condition) !== -1) body.condition = values.condition;
    return { errors: errors, body: body };
  }

  function showGenerateError(err) {
    if (!(err instanceof window.ApiError)) {
      window.toast(GENERIC_ERROR, 'danger');
      return;
    }
    if (err.status === 401) return; // api.js already sends the user to the login page
    if (err.status === 400 && err.data && err.data.errors && typeof err.data.errors === 'object') {
      var shown = {};
      GENERATE_ERROR_FIELDS.forEach(function (field) {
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
    // 0 (network), 400, 403, 429 and 502 carry messages written for users, e.g. "AI is unavailable, please write it yourself".
    var known = (SHOW_MESSAGE.indexOf(err.status) !== -1 || err.status === 502) && err.message;
    window.toast(known ? err.message : GENERIC_ERROR, 'danger');
  }

  async function onGenerate() {
    if (busy || !formReady) return; // saving or generating is already running
    GENERATE_FIELDS.forEach(clearFieldError);
    var input = readGenerateInput();
    if (Object.keys(input.errors).length > 0) {
      GENERATE_FIELDS.forEach(function (field) {
        if (input.errors[field]) showFieldError(field, input.errors[field]);
      });
      focusFirstInvalid(input.errors);
      return;
    }
    // Text the seller already wrote is never replaced without asking.
    if (descriptionInput.value.trim() !== '' && !window.confirmAction(REPLACE_QUESTION)) return;

    var generated = false;
    setGenerating(true);
    try {
      var data = await window.api('/ai/description', { method: 'POST', body: input.body });
      var description = data && typeof data.description === 'string' ? data.description.trim() : '';
      if (description === '') {
        window.toast(GENERIC_ERROR, 'danger');
      } else {
        descriptionInput.value = description; // a value, never HTML; hasChanges() sees it in edit mode
        generated = true;
      }
    } catch (err) {
      showGenerateError(err);
    } finally {
      setGenerating(false); // the button, the description box and Publish are restored after every outcome
    }
    if (generated) {
      descriptionInput.focus();
      window.toast(GENERATE_SUCCESS, 'success');
    }
  }

  generateButton.addEventListener('click', onGenerate);

  // ---- edit mode: load the product --------------------------------------------------------
  var productRequest = 0;

  function fillForm(product) {
    original = {
      title: product.title,
      price: product.price,
      category: typeof product.category === 'string' ? product.category : '',
      condition: product.condition,
      description: typeof product.description === 'string' ? product.description.trim() : '',
    };
    titleInput.value = product.title;
    priceInput.value = String(product.price);
    conditionSelect.value = CONDITIONS.indexOf(product.condition) === -1 ? '' : product.condition;
    descriptionInput.value = typeof product.description === 'string' ? product.description : '';
    selectedCategory = original.category;
    rebuildCategoryOptions(); // keeps the product's category even when the list does not contain it
    currentImage = safeImage(product.image);
    resetPreview();
  }

  async function loadProduct() {
    var mine = ++productRequest;
    window.showLoading(loadingBox, 'Loading product...');
    showOnly(loadingBox);
    try {
      var data = await window.api('/products/' + productId);
      if (mine !== productRequest) return;
      var product = data && data.product;
      var valid = product && typeof product === 'object' && typeof product._id === 'string' && typeof product.title === 'string' && typeof product.price === 'number' && product.seller && typeof product.seller === 'object' && typeof product.seller._id === 'string';
      if (!valid) {
        showLoadError(null);
        return;
      }
      if (product.seller._id.toLowerCase() !== user.id.toLowerCase()) {
        showDenied(); // the server would refuse too (403); this saves the user a pointless form
        return;
      }
      if (product.status === 'sold') {
        showSold();
        return;
      }
      fillForm(product);
      formReady = true;
      updateSubmitState();
      showOnly(formCard);
    } catch (err) {
      if (mine !== productRequest) return;
      if (err instanceof window.ApiError && err.status === 404) showNotFound();
      else showLoadError(err);
    }
  }

  // ---- start ------------------------------------------------------------------------------
  if (editing) {
    heading.textContent = 'Edit your product';
    document.title = 'Edit your product - CampusKart';
    submitButton.textContent = 'Save changes';
    if (productId) cancelLink.setAttribute('href', productLink());
  } else {
    heading.textContent = 'Sell an item';
    document.title = 'Sell an item - CampusKart';
  }

  if (editing && !productId) {
    showNotFound(); // an id that is present but not valid: no request at all
  } else {
    loadCategories();
    if (editing) {
      loadProduct();
    } else {
      formReady = true;
      updateSubmitState();
      showOnly(formCard);
    }
  }
})();
