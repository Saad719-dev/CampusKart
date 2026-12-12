/* category-icons.js - the ONE place that decides which icon a category gets (CampusKart).
 *
 * Plain script, no modules, no network, no dependencies. It works in the browser (window.CategoryIcons) and in Node
 * (module.exports), so the matching rules can be tested without a browser.
 *
 *   CategoryIcons.resolve(name)         -> icon key, e.g. "laptop" ("tag" when nothing fits)
 *   CategoryIcons.html(name, options)   -> ready <svg> markup for that category name ({ size: 22 })
 *   CategoryIcons.svg(key, options)     -> <svg> markup for an icon key
 *   CategoryIcons.label(key)            -> readable icon name, e.g. "Laptop"
 *   CategoryIcons.explain(name)         -> { key, label, term, tier, score } (used by the tests and the admin hint)
 *   CategoryIcons.keys()                -> every icon key
 *
 * Nothing is stored: the icon is calculated from the category name each time, so a new category or a renamed one
 * gets its icon automatically and the same name gives the same icon on every page.
 *
 * Safety: the returned markup comes only from the icon registry below. The category name is never put into it.
 * Icons are hand-drawn outline icons in the Lucide style (24x24, 1.8 stroke), the same style as the rest of the site.
 *
 * How a name is matched (details next to the code):
 *   1. The name is normalised: lower case, accents and punctuation removed, "&", "and", "or", "," and "/" split it into
 *      clauses, plurals are reduced to the singular ("Bags" -> bag, "Accessories" -> accessory).
 *   2. Every rule term (a word or a phrase) is searched for in the name. A phrase beats a single word ("table tennis"
 *      beats "table"), the main word of a clause (its last word) beats a modifier ("Sports Shoes" is a shoe), the first
 *      clause beats later ones ("Books & Notes" is a book), and general words (accessories, equipment, supplies) lose
 *      against any specific word ("Phone Accessories" is a phone).
 *   3. Typos are tolerated (one wrong or swapped letter in a word of 6+ letters: "Stationary", "Electornics").
 *   4. Last resort: part of a word ("Bookstore", "Laptopbags") or a word still being typed ("Mobi"), then the tag icon.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CategoryIcons = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var ICONS = {};
  function I(key, label, markup) {
    ICONS[key] = { label: label, markup: markup };
  }
  // ---- icon registry: shopping and fashion ----------------------------------------------------------------------
  I('bag', 'Shopping bag', '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>');
  I('cart', 'Shopping cart', '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>');
  I('backpack', 'Backpack', '<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5"/><path d="M8 10h8"/>');
  I('shirt', 'Clothing', '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>');
  I('shoe', 'Shoes', '<path d="M2 17.5V13l3.5-1.2c1.4-.5 2.4-1.7 2.8-3.2l.4-1.6 2.6 1.3c1.2.6 2.6 1 4 1.1 2.3.2 4.7 1.7 4.7 4.5v2.6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/><path d="M2 15h19"/>');
  I('glasses', 'Glasses', '<circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-4 0"/><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2"/>');
  I('gem', 'Jewellery', '<path d="M6 3h12l4 6-10 13L2 9z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>');
  I('wallet', 'Wallet', '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>');
  I('umbrella', 'Umbrella', '<path d="M22 12a10.06 10.06 1 0 0-20 0z"/><path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M12 2v1"/>');
  I('hat', 'Cap', '<path d="M5 15a7 7 0 0 1 14 0z"/><path d="M19 15h2.5a1 1 0 0 1 0 2H8"/><path d="M12 8V6"/>');
  I('crown', 'Premium', '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>');
  I('watch', 'Watch', '<circle cx="12" cy="12" r="6"/><path d="M12 10v2l1 1"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/>');
  I('luggage', 'Luggage', '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>');
  // ---- icon registry: books, study and office -------------------------------------------------------------------
  I('bookOpen', 'Books', '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>');
  I('book', 'Book', '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>');
  I('notebook', 'Notebook', '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M16 2v20"/>');
  I('fileText', 'Notes', '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>');
  I('graduation', 'Education', '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>');
  I('library', 'Library', '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>');
  I('pencil', 'Stationery', '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/><path d="m15 5 4 4"/>');
  I('pen', 'Pen', '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>');
  I('ruler', 'Ruler', '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>');
  I('compass', 'Drawing', '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>');
  I('calculator', 'Calculator', '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8"/><path d="M16 14v4"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>');
  I('flask', 'Laboratory', '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>');
  I('microscope', 'Biology', '<path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/>');
  I('atom', 'Physics', '<circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5z"/>');
  I('globe', 'World', '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>');
  I('code', 'Programming', '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>');
  I('cpu', 'Computer parts', '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>');
  I('palette', 'Art', '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>');
  I('brush', 'Painting', '<path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/><path d="M14.5 17.5 4.5 15"/>');
  I('scissors', 'Scissors', '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>');
  I('paperclip', 'Office supplies', '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>');
  I('highlighter', 'Markers', '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>');
  I('stickyNote', 'Sticky notes', '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/>');
  I('newspaper', 'Magazines', '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8z"/>');
  I('briefcase', 'Work', '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>');
  I('folder', 'Files', '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>');
  I('idCard', 'ID and passes', '<path d="M16 10h2"/><path d="M16 14h2"/><path d="M6.17 15a3 3 0 0 1 5.66 0"/><circle cx="9" cy="11" r="2"/><rect x="2" y="5" width="20" height="14" rx="2"/>');
  I('pencilRuler', 'Engineering', '<path d="M13 7 8.7 2.7a2.41 2.41 0 0 0-3.4 0L2.7 5.3a2.41 2.41 0 0 0 0 3.4L7 13"/><path d="m8 6 2-2"/><path d="m18 16 2-2"/><path d="m17 11 4.3 4.3c.94.94.94 2.46 0 3.4l-2.6 2.6c-.94.94-2.46.94-3.4 0L11 17"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>');
  // ---- icon registry: electronics -------------------------------------------------------------------------------
  I('laptop', 'Laptop', '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>');
  I('smartphone', 'Phone', '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>');
  I('tablet', 'Tablet', '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>');
  I('monitor', 'Monitor', '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>');
  I('keyboard', 'Keyboard', '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>');
  I('mouse', 'Mouse', '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>');
  I('headphones', 'Headphones', '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>');
  I('speaker', 'Speaker', '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle cx="12" cy="14" r="4"/><path d="M12 14h.01"/>');
  I('camera', 'Camera', '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>');
  I('tv', 'Television', '<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><path d="m17 2-5 5-5-5"/>');
  I('gamepad', 'Gaming', '<path d="M6 12h4"/><path d="M8 10v4"/><path d="M15 13h.01"/><path d="M18 11h.01"/><rect width="20" height="12" x="2" y="6" rx="2"/>');
  I('plug', 'Cables and chargers', '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>');
  I('battery', 'Batteries', '<rect width="16" height="10" x="2" y="7" rx="2" ry="2"/><path d="M22 11v2"/><path d="M6 11v2"/><path d="M10 11v2"/>');
  I('hardDrive', 'Storage drives', '<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01"/><path d="M10 16h.01"/>');
  I('printer', 'Printing', '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>');
  I('wifi', 'Networking', '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>');
  I('mic', 'Microphone', '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>');
  I('video', 'Video', '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>');
  I('lightbulb', 'Lighting', '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>');
  I('zap', 'Power', '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>');
  // ---- icon registry: furniture and home ------------------------------------------------------------------------
  I('sofa', 'Furniture', '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/>');
  I('armchair', 'Armchair', '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2"/><path d="M19 18v2"/>');
  I('chair', 'Chairs', '<path d="M7 3h10l1 10H6z"/><path d="M5 13h14v3H5z"/><path d="M7 16v5"/><path d="M17 16v5"/>');
  I('desk', 'Tables and desks', '<rect x="2" y="6" width="20" height="3" rx="1"/><path d="M5 9v11"/><path d="M19 9v11"/><path d="M5 14h14"/>');
  I('bed', 'Bedding', '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>');
  I('lamp', 'Lamps', '<path d="M8 2h8l4 10H4z"/><path d="M12 12v6"/><path d="M8 22v-2c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v2z"/>');
  I('bookshelf', 'Shelves and storage', '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M8 3v6"/><path d="M14 9v6"/><path d="M8 15v6"/>');
  I('wardrobe', 'Wardrobes and cabinets', '<rect x="4" y="2" width="16" height="19" rx="2"/><path d="M12 2v19"/><path d="M9 11v2"/><path d="M15 11v2"/><path d="M6 21v1"/><path d="M18 21v1"/>');
  I('fan', 'Fans and coolers', '<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412z"/><path d="M12 12v.01"/>');
  I('snowflake', 'Cooling', '<path d="M2 12h20"/><path d="M12 2v20"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>');
  I('flame', 'Heating', '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>');
  I('home', 'Home', '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>');
  I('building', 'Hostel and buildings', '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>');
  I('bucket', 'Cleaning', '<path d="M5 9h14l-1.7 11a1 1 0 0 1-1 1H7.7a1 1 0 0 1-1-1z"/><path d="M3 9h18"/><path d="M8 9a4 4 0 0 1 8 0"/>');
  I('key', 'Keys and locks', '<path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>');
  // ---- icon registry: kitchen and food --------------------------------------------------------------------------
  I('utensils', 'Kitchen and food', '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>');
  I('cookingPot', 'Cookware', '<path d="M2 12h20"/><path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="m4 8 16-4"/><path d="m8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8"/>');
  I('coffee', 'Tea and coffee', '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>');
  I('cupSoda', 'Drinks', '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>');
  I('refrigerator', 'Refrigerators', '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14"/><path d="M9 6v1"/><path d="M9 13v3"/>');
  I('microwave', 'Kitchen appliances', '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18 9h.01"/><path d="M18 12h.01"/><path d="M18 15h.01"/>');
  I('washingMachine', 'Home appliances', '<rect x="3" y="2" width="18" height="20" rx="2"/><circle cx="12" cy="14" r="5"/><path d="M7 6h.01"/><path d="M11 6h.01"/>');
  I('cake', 'Bakery and sweets', '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3"/><path d="M12 8v3"/><path d="M17 8v3"/><path d="M7 4h.01"/><path d="M12 4h.01"/><path d="M17 4h.01"/>');
  I('apple', 'Fruit and fresh food', '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06z"/><path d="M10 2c1 .5 2 2 2 5"/>');
  I('pizza', 'Snacks and fast food', '<path d="M15 11h.01"/><path d="M11 15h.01"/><path d="M16 16h.01"/><path d="m2 16 20 6-6-20A20 20 0 0 0 2 16"/><path d="M5.71 17.11a17.04 17.04 0 0 1 11.4-11.4"/>');
  // ---- icon registry: sports and transport ------------------------------------------------------------------------
  I('dumbbell', 'Sports and fitness', '<path d="M14.4 14.4 9.6 9.6"/><path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/>');
  I('trophy', 'Competitions', '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0z"/>');
  I('medal', 'Awards', '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/>');
  I('bike', 'Bicycles', '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>');
  I('motorbike', 'Motorbikes', '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M5.5 17 9 9h6l3.5 8"/><path d="m15 9-1.5-3H11"/><path d="m9 9 3 8"/>');
  I('car', 'Cars', '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>');
  I('bus', 'Transport', '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>');
  I('helmet', 'Helmets and safety gear', '<path d="M4 15a8 8 0 0 1 16 0v1a2 2 0 0 1-2 2H7a3 3 0 0 1-3-3z"/><path d="M10 10h10"/><path d="M12 18v2"/>');
  I('truck', 'Delivery', '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>');
  I('plane', 'Flights', '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>');
  I('tent', 'Camping', '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>');
  I('mountain', 'Hiking', '<path d="m8 3 4 8 5-5 5 15H2z"/>');
  I('waves', 'Swimming', '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>');
  I('target', 'Archery and darts', '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>');
  I('tableTennis', 'Table tennis', '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/><circle cx="19" cy="5" r="1.4"/>');
  I('tennis', 'Tennis', '<circle cx="12" cy="12" r="10"/><path d="M5.2 4.6c3.2 3.4 3.2 11.4 0 14.8"/><path d="M18.8 4.6c-3.2 3.4-3.2 11.4 0 14.8"/>');
  I('racket', 'Badminton', '<ellipse cx="8.5" cy="8.5" rx="6.5" ry="5" transform="rotate(-45 8.5 8.5)"/><path d="m13.2 13.2 7.8 7.8"/><path d="M5.5 11.5 11.5 5.5"/>');
  I('cricket', 'Cricket', '<path d="M16.5 3.5l4 4-10.2 10.2a2.4 2.4 0 0 1-3.4 0l-.6-.6a2.4 2.4 0 0 1 0-3.4z"/><path d="m6.3 17.7-3.3 3.3"/><circle cx="19" cy="18" r="2.4"/>');
  I('soccer', 'Football and ball games', '<circle cx="12" cy="12" r="10"/><path d="m12 7.5 3.8 2.8-1.4 4.4H9.6l-1.4-4.4z"/><path d="M12 2.5v5"/><path d="m15.8 10.3 5.4-1.7"/><path d="m14.4 14.7 3.3 4.5"/><path d="m9.6 14.7-3.3 4.5"/><path d="M8.2 10.3 2.8 8.6"/>');
  I('basketball', 'Basketball', '<circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="M4.9 4.9c3.6 3.6 3.6 10.6 0 14.2"/><path d="M19.1 4.9c-3.6 3.6-3.6 10.6 0 14.2"/>');
  // ---- icon registry: music, entertainment and hobbies ------------------------------------------------------------
  I('music', 'Music', '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>');
  I('guitar', 'Guitars', '<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z"/>');
  I('piano', 'Piano', '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M7 5v7" stroke-width="3"/><path d="M12 5v7" stroke-width="3"/><path d="M17 5v7" stroke-width="3"/><path d="M9.5 12v7"/><path d="M14.5 12v7"/>');
  I('drum', 'Drums', '<ellipse cx="12" cy="8" rx="9" ry="3.5"/><path d="M3 8v8c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5V8"/><path d="m7 11.5 3 7"/><path d="m17 11.5-3 7"/>');
  I('film', 'Movies', '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>');
  I('ticket', 'Events and tickets', '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>');
  I('blocks', 'Toys', '<rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><rect x="8" y="3" width="8" height="8" rx="1"/>');
  I('dice', 'Board games', '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><path d="M16 8h.01"/><path d="M8 8h.01"/><path d="M8 16h.01"/><path d="M16 16h.01"/><path d="M12 12h.01"/>');
  // ---- icon registry: health and beauty ---------------------------------------------------------------------------
  I('heart', 'Favourites and giving', '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/>');
  I('heartPulse', 'Health and wellness', '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>');
  I('pill', 'Medicine', '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>');
  I('stethoscope', 'Medical', '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>');
  I('thermometer', 'Thermometer', '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0z"/>');
  I('sparkles', 'Beauty and new', '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>');
  I('lipstick', 'Makeup', '<rect x="8" y="15" width="8" height="7" rx="1"/><rect x="9" y="10" width="6" height="5"/><path d="M9.5 10V7l3-4 2.5 3v4"/>');
  I('spray', 'Perfume', '<rect x="5" y="10" width="11" height="11" rx="2"/><path d="M8.5 10V7h4v3"/><path d="M12.5 4.5H17"/><path d="M19 4h.01"/><path d="M21 7h.01"/><path d="M19 10h.01"/>');
  I('droplet', 'Personal care', '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>');
  I('shield', 'Safety and security', '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>');
  // ---- icon registry: general purpose and services ------------------------------------------------------------------
  I('gift', 'Gifts', '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>');
  I('package', 'Boxes and bundles', '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>');
  I('tag', 'Category', '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>');
  I('grid', 'Other', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>');
  I('percent', 'Deals and offers', '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>');
  I('coins', 'Money', '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>');
  I('wrench', 'Tools and repair', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>');
  I('hammer', 'Hammer and law', '<path d="m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>');
  I('leaf', 'Plants and eco', '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>');
  I('flower', 'Flowers', '<circle cx="12" cy="12" r="3"/><path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5"/><path d="M12 7.5V9"/><path d="M7.5 12H9"/><path d="M16.5 12H15"/><path d="M12 16.5V15"/>');
  I('paw', 'Pets', '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10z"/>');
  I('baby', 'Baby and kids', '<path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>');
  I('megaphone', 'Announcements', '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>');
  I('calendar', 'Schedules', '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>');
  I('clock', 'Time', '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>');
  I('mapPin', 'Places', '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>');
  I('star', 'Top picks', '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>');
  I('recycle', 'Second-hand and swaps', '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M8 16H3v5"/>');
  // ---- how the registry is drawn ------------------------------------------------------------------------------------
  var FALLBACK = 'tag';
  var DEFAULT_SIZE = 22;
  function svg(key, options) {
    var icon = ICONS[key] || ICONS[FALLBACK];
    var size = options && Number(options.size) > 0 ? Math.round(Number(options.size)) : DEFAULT_SIZE;
    var used = ICONS[key] ? key : FALLBACK;
    return '<svg class="ck-cat-icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" data-icon="' + used + '">' + icon.markup + '</svg>';
  }
  function label(key) {
    return (ICONS[key] || ICONS[FALLBACK]).label;
  }
  // ---- the matching rules --------------------------------------------------------------------------------------------
  // R(icon, "term, term, ...") - one rule per icon. A term is a word or a phrase (written in any form: plurals are
  // reduced for you). "stationer*" matches every word that starts with "stationer". "accessory~" marks a GENERAL word:
  // it only decides when no specific word is present ("Accessories" is a bag, "Phone Accessories" is a phone).
  // Rules are listed from the most to the least important: when two rules match equally well, the earlier one wins.
  var RULES = [];
  function R(key, terms) {
    RULES.push({ key: key, terms: terms.split(',') });
  }
  // sport and fitness phrases first: they must win over their single words ("table tennis" over "table")
  R('tableTennis', 'table tennis, tennis table, ping pong, pingpong, tt bat, tt racket, tt table, paddle, table tennis racket');
  R('tennis', 'tennis, lawn tennis, squash, tennis ball, tennis racket');
  R('racket', 'badminton, racket, racquet, shuttle, shuttlecock');
  R('cricket', 'cricket, criket, cricet, cricket bat, cricket kit, bat, wicket, stump, baseball, softball');
  R('basketball', 'basketball, basket ball, netball');
  R('soccer', 'football, soccer, futsal, ball, volleyball, handball, rugby, hockey, polo, dodgeball, goalkeeper, football kit');
  R('trophy', 'trophy, award, winner, champion, championship, tournament, competition, contest, league, prize, world cup, cup final');
  R('medal', 'medal, achievement, honor, honour, certificate, ranking');
  R('target', 'archery, shooting, dart, target, bullseye, marksman, air gun, airgun, paintball, goal setting');
  R('waves', 'swimming, swim, swimwear, swimsuit, wetsuit, pool, diving, scuba, snorkel, surfing, kayak, kayaking, boating, boat, water sport, beach, ocean, sea');
  R('tent', 'tent, camping, camp, hiking, trekking, trek, outdoor, adventure, picnic, sleeping bag, campfire, backpacking, survival, fishing');
  R('mountain', 'mountain, mountaineering, climbing, rock climbing, hill, trail, nature walk, scenery');
  R('helmet', 'helmet, safety gear, protective gear, riding gear, knee pad, elbow pad, shin guard, headgear');
  R('motorbike', 'motorbike, motorcycle, motor bike, motor cycle, scooter, scooty, moped, two wheeler, rickshaw, honda 70, cd 70');
  R('bike', 'bike, bicycle, cycle, cycling, mountain bike, mtb, e bike, electric bike, electric bicycle, tricycle, bmx, pedal, bike accessory, cycle accessory');
  R('dumbbell', 'sport, fitness, gym, gymnasium, workout, exercise, weight, weights, weight lifting, weightlifting, bodybuilding, crossfit, barbell, dumbbell, kettlebell, treadmill, cardio, athletic, athletics, athlete, boxing, martial art, karate, taekwondo, judo, wrestling, mma, protein, whey, sports equipment, sports gear, sports goods, sports kit, sport accessory, gym equipment, training equipment, skating, skateboard, roller skates');
  R('car', 'car, vehicle, automobile, automotive, auto, auto part, car part, car accessory, car care, sedan, suv, van, taxi, cab, ride, carpool, car pool, ride sharing, driving, driver, parking, tyre, tire, engine, spare part, wheel, number plate');
  R('bus', 'bus, transport, transportation, commute, commuting, pick and drop, pick drop, van pool, transit, metro, train, railway, rail, point bus, university bus');
  R('truck', 'truck, delivery, shipping, shipment, courier, cargo, logistics, movers, packers, relocation, pickup truck, shifting, freight, dispatch, home delivery');
  R('plane', 'plane, airplane, aeroplane, flight, airline, air ticket, aviation, airport, pilot, drone, aircraft, aeromodelling, abroad travel, visa, immigration');
  R('luggage', 'luggage, suitcase, baggage, trolley bag, trolly bag, travel bag, travel, trip, tour, tours, tourism, vacation, holiday');
  // education and study
  R('bookOpen', 'book, books and notes, notes and books, book note, textbook, text book, reading, ebook, e book, comic, manga, storybook, course book, coursebook, guide, guidebook, study material, study guide, revision, mcq, question bank, dictionary, encyclopedia, quran, bible, syllabus, curriculum, reference book, medical book, law book');
  R('book', 'novel, fiction, non fiction, story, biography, poetry, poem, literature, bestselling book, paperback, hardcover');
  R('newspaper', 'newspaper, magazine, news, periodical, article, blog, media, press, digest, publication, booklet, pamphlet, brochure, leaflet, flyer, poster');
  R('notebook', 'notebook, note book, diary, journal, planner, register, copybook, copy book, exercise book, sketchbook, sketch book, spiral, notepad, note pad, binder, flashcard, copy, copies, organizer, organiser');
  R('fileText', 'note, handwritten, lecture, slides, assignment, report, thesis, paper, past paper, document, pdf, printout, worksheet, summary, cheat sheet, exam, quiz, test, resume, cv, template, study note, lecture note, class note, homework, project');
  R('library', 'library, reference, bookshop, bookstore, book store, book shop, archive, collection~');
  R('graduation', 'education, educational, academic, university, college, school, campus, student, study, learning, course, class, tutor, tutoring, tutorial, lesson, training, degree, scholarship, coaching, academy, semester, graduation, test prep, exam prep, admission');
  R('pencilRuler', 'engineering, engineer, technical, drafting tool, design tool, civil, mechanical engineering, electrical engineering');
  R('compass', 'drawing, draft, drafting, engineering drawing, technical drawing, compass, architecture, blueprint, drawing set, drawing instrument, drawing board, survey, geometry set');
  R('ruler', 'ruler, scale, geometry, geometry box, measuring, measure, set square, protractor, tape measure');
  R('calculator', 'calculator, calculation, math, maths, mathematics, scientific calculator, algebra, calculus, statistics, arithmetic');
  R('pencil', 'stationer*, stationary, pencil, writing, office supply, school supply, college supply, pencil case, eraser, sharpener, crayon, pencil box');
  R('pen', 'pen, ballpoint, ball point, gel pen, fountain pen, ink, pen set, refill');
  R('highlighter', 'highlighter, marker, whiteboard, white board, board marker, permanent marker, felt tip, sketch pen');
  R('stickyNote', 'sticky note, post it, memo, memo pad, label, sticker');
  R('paperclip', 'paperclip, paper clip, clip, stapler, staple, binder clip, office accessory, desk accessory, push pin');
  R('scissors', 'scissor, cutter, craft knife, cutting, salon, barber, haircut, hair cut, tailor, tailoring, stitching, sewing');
  R('palette', 'art, craft, painting, paint, colour, color, art supply, craft supply, canvas, sketch, creative, graphic design, design, hobby, diy, handmade, calligraphy, artwork, origami, paper craft, art print, wall art, poster print');
  R('brush', 'brush, paintbrush, paint brush, painting tool');
  R('flask', 'lab, laboratory, chemistry, chemical, science, scientific, lab equipment, lab coat, test tube, experiment, beaker, reagent, lab supply');
  R('microscope', 'microscope, biology, specimen, anatomy, dissection, pathology, zoology, botany');
  R('atom', 'physics, atom, atomic, nuclear, quantum');
  R('globe', 'globe, world, international, geography, atlas, language, foreign, earth, global, abroad, study abroad');
  R('code', 'code, coding, programming, software, developer, development, computer science, web development, app development, data science, algorithm, hacker, cybersecurity');
  R('briefcase', 'briefcase, office, business, professional, corporate, career, job, internship, work~, workplace, formal, portfolio, executive, interview, entrepreneur, startup, freelance');
  R('folder', 'folder, file folder, document holder, desk organizer, files');
  R('idCard', 'id, identity, id card, card, badge, lanyard, student card, membership, pass, bus pass, visa card');
  // electronics
  R('laptop', 'electronic, electronic*, electro*, labtop, laptop, notebook computer, notebook pc, macbook, chromebook, ultrabook, gadget, device, digital, computer laptop, computers and laptops, laptop accessory, computing');
  R('smartphone', 'phone, mobile, smartphone, cellphone, cell phone, iphone, android, samsung, mobile phone, telephone, handset, sim, phone accessory, mobile accessory, phone case, phone cover, mobile cover, mobile case, phone holder, screen protector, tempered glass');
  R('tablet', 'tablet, tab, ipad, e reader, ereader, kindle, drawing tablet, graphics tablet, tablet accessory');
  R('monitor', 'monitor, display, screen, lcd, projector, projection, lcd monitor, led monitor');
  R('keyboard', 'keyboard, keypad, typing, mechanical keyboard, key board');
  R('mouse', 'mouse, mice, trackpad, touchpad, gaming mouse, mousepad, mouse pad, computer accessory, pc accessory');
  R('headphones', 'headphone, headset, earphone, earbud, airpod, earpod, handsfree, hands free, audio, sound, neckband, bluetooth headset, gaming headset');
  R('speaker', 'speaker, soundbar, sound bar, boombox, subwoofer, woofer, amplifier, bluetooth speaker, home theater, home theatre, stereo, radio');
  R('camera', 'camera, dslr, photography, photo, photographer, lens, camera lens, tripod, gopro, action camera, camcorder, polaroid, instant camera, selfie stick, camera accessory, telescope, binocular, optics, optical');
  R('tv', 'tv, television, smart tv, led tv, lcd tv, set top box, dish, antenna, cable tv, streaming device, roku, chromecast');
  R('gamepad', 'game, gaming, gamer, console, playstation, ps4, ps5, xbox, nintendo switch, joystick, controller, gamepad, video game, esports, e sports, arcade, gaming accessory');
  R('plug', 'charger, cable, adapter, adaptor, plug, socket, extension, extension cord, power strip, usb, usb cable, wire, wiring, cord, converter, electrical, electrician, appliance~, switch, electronic accessory, fast charger');
  R('battery', 'battery, power bank, powerbank, cell battery, rechargeable, ups, inverter, solar, solar panel, power supply, psu');
  R('zap', 'zap, power, electricity, electric, energy, voltage, generator, lightning');
  R('hardDrive', 'hard drive, harddrive, hdd, ssd, external drive, external hard drive, pen drive, pendrive, flash drive, usb drive, memory card, sd card, memory, disk, data storage, digital storage, backup, nas');
  R('printer', 'printer, printing, print, scanner, photocopier, photocopy, xerox, copier, toner, cartridge, ink cartridge, 3d printer, printing service, binding, lamination, laminating, spiral binding');
  R('wifi', 'wifi, wi fi, router, modem, network, networking, internet, broadband, wireless, bluetooth, hotspot, lan, ethernet, access point, repeater, extender');
  R('mic', 'mic, microphone, karaoke, recording, podcast, podcasting, studio, voice, vocal, streaming mic');
  R('video', 'webcam, web cam, video, cctv, surveillance, security camera, dash cam, dashcam, vlog, vlogging, youtube, youtuber, live stream');
  R('lightbulb', 'bulb, light, lighting, led, led light, led strip, idea, innovation, smart home, night light, tube light, tubelight, torch, flashlight, flash light, emergency light, fairy light, string light');
  R('cpu', 'computer, pc, desktop, processor, cpu, motherboard, ram, gpu, graphics card, hardware component, computer part, pc part, computer hardware, tech, technology, it equipment, server, circuit, arduino, raspberry pi, electronic component, microcontroller, embedded, robotics, robot, iot, ai hardware');
  // furniture and home
  R('sofa', 'chair table, chair and table, furniture, furnishing, sofa, couch, settee, sectional, divan, lounge, living room, drawing room');
  R('armchair', 'armchair, arm chair, recliner, rocking chair, lounge chair, bean bag, beanbag, pouf, ottoman');
  R('desk', 'study table, study desk, computer table, dining table, coffee table, side table, center table, folding table, writing table, working table, workstation, work station, dressing table, laptop table, laptop desk, laptop stand, tabletop, table top, table, desk, counter');
  R('chair', 'chair, seat, seating, stool, office chair, gaming chair, study chair, bench, folding chair, plastic chair, revolving chair, swivel chair');
  R('bed', 'bed, bedding, mattress, pillow, bedsheet, bed sheet, blanket, quilt, duvet, comforter, cushion, bunk, bedroom, sleeping, sleep, razai, rilli');
  R('lamp', 'lamp, desk lamp, study lamp, table lamp, reading lamp, bedside lamp, night lamp, floor lamp, lampshade, chandelier, lantern');
  R('bookshelf', 'bookshelf, book shelf, bookcase, book case, shelf, shelving, rack, storage, storage unit, storage rack, shoe rack, wall shelf');
  R('wardrobe', 'wardrobe, closet, cupboard, cabinet, almirah, almari, locker, drawer, chest of drawers, dresser, shoe cabinet, tv unit, tv cabinet, sideboard, trunk');
  R('fan', 'fan, cooler, air cooler, ventilation, exhaust, pedestal fan, table fan, ceiling fan, blower, air circulator');
  R('snowflake', 'ac, air conditioner, air conditioning, airconditioner, split ac, cooling, winter, snow, ice, freezer');
  R('flame', 'heater, heating, geyser, water heater, room heater, blower heater, fire, fireplace, stove, gas stove, burner, bonfire, candle');
  R('building', 'hostel, dorm, dormitory, hotel, building, residence hall, boarding, pg, commercial, city, town, construction, apartment building');
  R('home', 'home, house, household, housing, apartment, flat, rent~, rental~, real estate, property, accommodation, residence, living, interior, decor, decoration, home decor, domestic, homeware, curtain, carpet, rug, mirror, wallpaper, door mat, hostel essential, room, roommate, roommates');
  R('bucket', 'bucket, cleaning, cleaner, clean, detergent, mop, broom, dustbin, trash, bin, housekeeping, vacuum cleaner, cleaning supply, plasticware, plastic');
  R('key', 'key, lock, padlock, keychain, key chain, lost key');
  R('washingMachine', 'washing machine, washer, dryer, laundry, laundry machine, home appliance, iron, steam iron, ironing');
  R('microwave', 'microwave, oven, toaster, air fryer, airfryer, grill, griddle, sandwich maker, kitchen appliance, induction, induction cooker, electric stove, food processor, mixer, grinder, chopper');
  R('refrigerator', 'fridge, refrigerator, mini fridge, deep freezer, cold storage, chiller');
  R('cookingPot', 'cookware, pot, pan, cooker, pressure cooker, rice cooker, frying pan, wok, casserole, saucepan, kadhai, cooking, cook, chef, recipe, baking, bakeware');
  R('coffee', 'coffee, tea, chai, cafe, espresso, latte, kettle, electric kettle, mug, cup, thermos, coffee maker, coffee machine, tea maker, teapot, tea pot');
  R('cupSoda', 'drink, beverage, juice, soda, soft drink, cold drink, smoothie, shake, milkshake, lemonade, bottle, water bottle, water, mineral water, sipper, tumbler, blender, juicer, bubble tea, boba');
  R('cake', 'cake, bakery, dessert, sweet, pastry, cupcake, cookie, biscuit, chocolate, candy, ice cream, icecream, donut, birthday, party, celebration, event cake, baked good, baked');
  R('pizza', 'pizza, burger, sandwich, fries, shawarma, biryani, takeaway, take away, street food, fast food, fastfood, snack');
  R('apple', 'fruit, vegetable, veggie, organic, fresh, produce, farm, farmer, harvest, diet, nutrition, healthy food, salad, apple, health food');
  R('utensils', 'kitchen, kitchenware, kitchen ware, utensil, cutlery, crockery, tableware, dinnerware, dinner set, plate, spoon, fork, knife, bowl, tiffin, lunch box, lunchbox, food, meal, restaurant, dining, eating, canteen, cafeteria, mess, catering, tiffin service, home cooked, homemade food, kitchen accessory, kitchen supply');
  // fashion and accessories
  R('backpack', 'backpack, bagpack, bag pack, back pack, rucksack, school bag, schoolbag, laptop bag, gear~');
  R('shoe', 'shoe, footwear, sneaker, slipper, sandal, boot, heel, flip flop, chappal, khussa, loafer, crocs, trainer, sport shoe, running shoe');
  R('glasses', 'glasses, eyeglasses, sunglasses, spectacle, eyewear, contact lens, goggle, reading glasses');
  R('gem', 'jewelry, jewellery, jewel, ring, necklace, bracelet, earring, gem, diamond, gold, silver, pendant, bangle, fashion accessory, fashion jewelry, jewellery box, jewelry box');
  R('wallet', 'wallet, purse, card holder, money clip');
  R('umbrella', 'umbrella, raincoat, rain, monsoon');
  R('hat', 'hat, cap, beanie, headwear');
  R('watch', 'watch, smartwatch, smart watch, wristwatch, wrist watch, timepiece, fitness band, smart band');
  R('crown', 'luxury, premium, vip, royal, crown, chess champion, bridal, pageant');
  R('shirt', 'shirt, t shirt, tshirt, tee, cloth, clothe, clothing, apparel, garment, fashion, wear, hoodie, sweater, jacket, coat, jeans, pant, trouser, kurta, shalwar, kameez, uniform, dress, skirt, sock, suit, blazer, tracksuit, sweatshirt, cardigan, jersey, scarf, shawl, dupatta, hijab, abaya, gown, saree, sari, lehenga, outfit, menswear, womenswear, sportswear, formal wear, kids wear, winter wear, western wear, ethnic wear, stitched, unstitched, fabric, textile, belt, tie, necktie, bow tie, cufflink');
  R('bag', 'accessory~, bag, handbag, tote, tote bag, shopping bag, sack, pouch, clutch, canvas bag');
  R('cart', 'shopping, cart, trolley, store, shop, market, marketplace, mart, retail, supermarket, grocery, buy, buying, purchase, order, orders, wholesale');
  // music, entertainment, hobbies
  R('guitar', 'guitar, bass guitar, acoustic guitar, electric guitar, ukulele, banjo, mandolin, string instrument');
  R('piano', 'piano, synthesizer, synth, digital piano, musical keyboard, electronic keyboard, organ');
  R('drum', 'drum, drum kit, drumstick, percussion, cajon, dhol, bongo, tambourine, cymbal, dholak, tabla');
  R('music', 'music, musical, song, album, vinyl, record, musician, band, concert, dj, singing, singer, lyrics, sheet music, melody, instrument, musical instrument, flute, violin, harmonium, sitar, saxophone, trumpet, harmonica, xylophone, speaker box');
  R('film', 'film, movie, cinema, cinematography, theatre, theater, drama, acting, actor, anime, tv series, tv show, netflix, video editing, filmmaking, film making, entertainment, showbiz');
  R('ticket', 'ticket, event, coupon, voucher, entry, admission fee, seminar, workshop, conference, festival, fest, expo, exhibition, fair, show, booking, reservation, raffle, lottery, party ticket');
  R('dice', 'board game, dice, ludo, monopoly, carrom, card game, playing card, chess, chess set, scrabble, uno, poker, casino, puzzle game, tabletop game, jenga, backgammon, snooker, pool table, billiard, foosball');
  R('blocks', 'toy, lego, block, building block, puzzle, jigsaw, kids toy, playset, play set, doll, action figure, figurine, collectible, stuffed toy, plush, teddy, teddy bear, remote control car, rc car, playground');
  // health, beauty, personal care
  R('stethoscope', 'stethoscope, doctor, nurse, nursing, mbbs, medical, medical student, medical equipment, surgical, surgery, dental, dentist, clinic, hospital');
  R('pill', 'pill, medicine, drug, pharmacy, pharmaceutical, supplement, vitamin, capsule, prescription, syrup, antibiotic, painkiller');
  R('heartPulse', 'health, healthcare, health care, wellness, first aid, firstaid, physiotherapy, physio, therapy, yoga, pilates, meditation, mindfulness, blood pressure, glucometer, pulse, mental health, counseling, counselling');
  R('thermometer', 'thermometer, temperature, fever, weather, climate, thermostat, thermal');
  R('lipstick', 'lipstick, lip gloss, lipgloss, nail polish, nailpolish, eyeliner, mascara, foundation, blush, compact powder, eyeshadow, makeup, make up, makeup kit, makeup product, beauty product, vanity, nail art');
  R('spray', 'perfume, fragrance, cologne, deodorant, attar, body spray, spray, air freshener, freshener, mist, scent');
  R('droplet', 'soap, shampoo, lotion, bath, shower, toiletry, toiletries, body wash, facewash, face wash, hand wash, handwash, hygiene, sanitizer, sanitiser, liquid, oil, moisturizer, moisturiser, toothpaste, toothbrush');
  R('sparkles', 'beauty, cosmetic, skincare, skin care, grooming, personal care, body care, haircare, hair care, facial, glow, glitter, sparkle, new arrival, arrival, trending, featured, special, ai, artificial intelligence');
  R('shield', 'safety, security, protection, protective, insurance, antivirus, vpn, privacy, warranty, secure, verified, trusted, authentic, genuine, safe, self defense, self defence');
  R('heart', 'heart, love, charity, donation, donate, free, giveaway, freebie, give away, volunteer, volunteering, ngo, welfare, social, community, wishlist, favourite, favorite, dating, romance, valentine, couple');
  R('baby', 'baby, infant, newborn, toddler, kid, child, childcare, child care, maternity, diaper, stroller, pram, baby care, baby product');
  R('paw', 'pet, pet food, pet supply, pet care, dog, puppy, cat, kitten, animal, bird, fish, aquarium, cage, vet, veterinary, livestock, horse, rabbit, hamster, parrot');
  R('leaf', 'plant, garden, gardening, garden tool, nursery, seed, pot plant, indoor plant, houseplant, green, eco, ecofriendly, eco friendly, environment, environmental, sustainable, sustainability, recycled, recycling, herb, compost, agriculture, agricultural, farming, bonsai, cactus, succulent');
  R('flower', 'flower, floral, florist, bouquet, rose, bloom, blossom, artificial flower, garland');
  R('gift', 'gift, gifting, present, hamper, souvenir, surprise, birthday gift, gift card, gift voucher, wrap, wrapping, greeting, greeting card, gift box');
  // services, money, general
  R('percent', 'deal, offer, sale, discount, clearance, bargain, promo, promotion, cheap, budget, affordable, special offer, flash sale, clearance sale, hot deal, mega sale, big sale');
  R('coins', 'money, cash, finance, financial, payment, bank, banking, loan, saving, invest, investment, investing, stock, crypto, bitcoin, currency, coin, wealth, salary, income, fee, tuition, earn, earning, cashback, cash back');
  R('hammer', 'hammer, construction tool, carpenter, carpentry, woodwork, woodworking, wood work, sledgehammer, mallet, law, legal, lawyer, attorney, court, justice, gavel, auction, bid');
  R('wrench', 'tool, toolkit, tool kit, repair, repairing, maintenance, mechanic, mechanical, spanner, wrench, screwdriver, drill, plumbing, plumber, service~, handyman, fixing, fix, hardware, workshop tool, workshop equipment, home improvement, equipment~');
  R('megaphone', 'announcement, advertising, advertisement, ads, ad, marketing, campaign, notice, notice board, noticeboard, broadcast, society, club, committee, student society, rally, protest, speech, debate, public speaking, mun');
  R('calendar', 'calendar, schedule, timetable, agenda, appointment, deadline, roster, academic calendar');
  R('clock', 'clock, alarm, alarm clock, time, timer, stopwatch, wall clock, hourglass, timing');
  R('mapPin', 'location, place, nearby, near me, local, area, address, direction, navigation, gps, tracker, lost and found, lost found, campus map, meeting point, pickup point, venue, spot, map, lost');
  R('star', 'star, top rated, best seller, bestseller, popular, top pick, pick, recommended, recommendation, highlight, review, rating, must have');
  R('recycle', 'recycle, second hand, secondhand, used, preloved, pre loved, pre owned, thrift, refurbished, vintage, antique, retro, exchange, swap, barter, trade, trading');
  R('package', 'box~, package, packaging, parcel, carton, crate, storage box, packing, bundle, combo, kit~, pack, essential~, supply~, material~, starter kit, starter pack, mystery box');
  R('grid', 'other, misc, miscellaneous, general, various, assorted, mixed, everything, all, more, random, uncategorized, uncategorised, item~, stuff~, thing~, good~, product~, general merchandise, assorted item');
  R('tag', 'tag, price tag, label tag');
  // ---- normalising names and terms ------------------------------------------------------------------------------------
  var STOP = { the: 1, of: 1, for: 1, in: 1, with: 1, a: 1, an: 1, to: 1, on: 1, at: 1, by: 1, from: 1, your: 1, my: 1, our: 1 };
  var EXTRA = { clothing: 'cloth', clothes: 'cloth', mice: 'mouse', men: 'man', women: 'woman', children: 'child', feet: 'foot', maths: 'math', kids: 'kid' };
  // The forms a word can have once plural endings are taken off: "accessories" -> accessory, "boxes" -> box.
  function forms(w) {
    var f = [w];
    var n = w.length;
    if (EXTRA[w]) f.push(EXTRA[w]);
    if (n > 3 && /ies$/.test(w)) {
      f.push(w.slice(0, -3) + 'y');
      f.push(w.slice(0, -1));
    } else if (n > 4 && /(sses|shes|ches|xes|zes)$/.test(w)) {
      f.push(w.slice(0, -2));
    } else if (n > 4 && /ses$/.test(w)) {
      f.push(w.slice(0, -2));
      f.push(w.slice(0, -1));
    } else if (n > 4 && /ves$/.test(w)) {
      f.push(w.slice(0, -3) + 'f');
      f.push(w.slice(0, -3) + 'fe');
      f.push(w.slice(0, -1));
    } else if (n > 3 && w.charAt(n - 1) === 's' && !/(ss|us|is)$/.test(w)) {
      f.push(w.slice(0, -1));
    }
    return f;
  }
  // Splits a name into words. Each word remembers its clause: "Books & Notes" has two clauses. "&", "and", "or", ",",
  // "/" and brackets start a new clause; a hyphen inside a word ("t-shirt") does not.
  function tokenize(name) {
    var s = String(name === undefined || name === null ? '' : name).slice(0, 200);
    try {
      s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch (e) {
      /* very old browsers: keep the text as it is */
    }
    s = s.toLowerCase().replace(/['\u2019]/g, '');
    s = s.replace(/&|\+|[,;:\/\\|()\[\]]|\sand\s|\sor\s|\s-\s/g, ' | ');
    s = s.replace(/[^a-z0-9|]+/g, ' ');
    var tokens = [];
    var clause = 0;
    s.split('|').forEach(function (part) {
      var words = part.split(' ').filter(function (w) {
        return w !== '' && !STOP[w];
      });
      words.forEach(function (w, i) {
        if (tokens.length < 24) tokens.push({ w: w, forms: forms(w), clause: clause, head: i === words.length - 1 });
      });
      if (words.length > 0) clause += 1;
    });
    return tokens;
  }
  // ---- compiling the rules into an index ---------------------------------------------------------------------------
  var BY_FORM = {}; // first-word form -> terms that start with it
  var PREFIXES = []; // terms written like "electro*"
  var SINGLES = []; // one-word terms, used by the last-resort search
  var TERM_COUNT = 0;
  RULES.forEach(function (rule, rank) {
    rule.terms.forEach(function (raw) {
      var text = raw.trim();
      if (text === '') return;
      var weak = /~$/.test(text);
      if (weak) text = text.slice(0, -1);
      var prefix = /\*$/.test(text);
      if (prefix) text = text.slice(0, -1);
      var parsed = tokenize(text);
      var words = parsed.map(function (t) {
        return t.forms;
      });
      if (words.length === 0) return;
      var clauses = parsed.map(function (t) {
        return t.clause;
      });
      var term = { key: rule.key, rank: rank, text: raw.trim(), words: words, clauses: clauses, n: words.length, weak: weak, prefix: prefix };
      TERM_COUNT += 1;
      if (prefix) {
        PREFIXES.push(term);
      } else {
        words[0].forEach(function (f) {
          (BY_FORM[f] = BY_FORM[f] || []).push(term);
        });
      }
      if (words.length === 1 && !prefix) SINGLES.push({ term: term, w: words[0][0] });
    });
  });
  function overlaps(a, b) {
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) !== -1) return true;
    return false;
  }
  // Damerau-Levenshtein distance (a swapped pair of letters counts as one mistake), stops early above 1.
  function oneOff(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i++;
    if (i === a.length && i === b.length) return true;
    var restA = a.slice(i + 1);
    var restB = b.slice(i + 1);
    if (a.length === b.length) {
      if (restA === restB) return true; // one letter different
      return a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i) && a.slice(i + 2) === b.slice(i + 2); // swapped
    }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1); // one letter missing or extra
  }
  // ---- scoring -----------------------------------------------------------------------------------------------------
  // A match scores: how exact it is (whole word 3000, prefix "electro*" 2800, one typo 1500), plus 300 per word of the
  // phrase (so "table tennis" beats "table"), plus 40 when it ends the clause (the main word: "Sports Shoes" is a shoe),
  // minus 6 per word it starts later (the first clause wins: "Books & Notes" is a book). General words (the "~" terms)
  // lose 5000, so any specific word beats them. The rule order only breaks exact ties.
  var TIER = { exact: 3000, prefix: 2800, fuzzy: 1500 };
  function find(tokens) {
    var best = null;
    var matched = []; // words an exact rule already explained: the typo and part-word searches leave them alone
    function offer(term, start, tier) {
      if (tier !== 'fuzzy' && tier !== 'partial') for (var m = 0; m < term.n; m++) matched[start + m] = true;
      var last = tokens[start + term.n - 1];
      var score = TIER[tier] + term.n * 300 + (last.head ? 40 : 0) - start * 6 - term.rank * 0.01 - (term.weak ? 5000 : 0);
      if (!best || score > best.score) best = { key: term.key, term: term.text, tier: tier, score: score, weak: term.weak };
    }
    tokens.forEach(function (token, i) {
      var seen = {};
      token.forms.forEach(function (f) {
        (BY_FORM[f] || []).forEach(function (term) {
          var id = term.rank + ':' + term.text;
          if (seen[id] || i + term.n > tokens.length) return;
          seen[id] = true;
          // a phrase spans a clause break ("Books & Notes") only when the rule was written with one ("books and notes")
          for (var k = 1; k < term.n; k++) {
            if (!overlaps(tokens[i + k].forms, term.words[k])) return;
            if ((tokens[i + k].clause === tokens[i + k - 1].clause) !== (term.clauses[k] === term.clauses[k - 1])) return;
          }
          offer(term, i, 'exact');
        });
      });
      PREFIXES.forEach(function (term) {
        var p = term.words[0][0];
        if (token.forms.some(function (f) { return f.indexOf(p) === 0; })) offer(term, i, 'prefix');
      });
    });
    if (best && !best.weak) return best;
    // one typo in a word of 6+ letters ("Stationary", "Electornics"), then parts of words ("Bookstore") and words that
    // are still being typed ("Mobi")
    tokens.forEach(function (token, i) {
      if (matched[i]) return;
      SINGLES.forEach(function (single) {
        var term = single.term;
        token.forms.forEach(function (f) {
          // typos almost never change the first letter, which keeps real words from turning into other words
          if (f.length < 6 || single.w.length < 6 || f === single.w || f.charAt(0) !== single.w.charAt(0)) return;
          // a missing or extra letter is only trusted in longer words ("cartoon" is not a typo of "carton")
          if (f.length !== single.w.length && Math.max(f.length, single.w.length) < 8) return;
          if (oneOff(f, single.w)) offer(term, i, 'fuzzy');
        });
      });
    });
    if (best && !best.weak) return best;
    tokens.forEach(function (token, ti) {
      if (matched[ti]) return;
      SINGLES.forEach(function (single) {
        if (single.term.weak) return;
        var u = single.w;
        token.forms.forEach(function (f) {
          var score = 0;
          if (u.length >= 5 && f.length > u.length && f.indexOf(u) === 0) score = 700 + u.length; // "Bookstore", "Laptopbags"
          else if (u.length >= 6 && f.indexOf(u) > 0) score = 600 + u.length;
          // a last word that is nearly finished ("Mobil", "Lapto"): lets the admin preview follow the typing
          else if (ti === tokens.length - 1 && f.length >= 5 && u.length > f.length && u.length - f.length <= 3 && u.indexOf(f) === 0) score = 400 + f.length;
          score -= single.term.rank * 0.01;
          if (score > 0 && (!best || best.weak || score > best.score)) best = { key: single.term.key, term: single.term.text, tier: 'partial', score: score, weak: false };
        });
      });
    });
    return best || { key: FALLBACK, term: '', tier: 'fallback', score: 0, weak: false };
  }
  // ---- public API --------------------------------------------------------------------------------------------------
  var cache = Object.create(null);
  var cacheSize = 0;
  function explain(name) {
    var id = String(name === undefined || name === null ? '' : name).slice(0, 200).trim().toLowerCase();
    if (cache[id]) return cache[id];
    var best = find(tokenize(id));
    var result = { key: best.key, label: label(best.key), term: best.term, tier: best.tier, score: Math.round(best.score * 100) / 100 };
    if (cacheSize > 800) {
      cache = Object.create(null);
      cacheSize = 0;
    }
    cache[id] = result;
    cacheSize += 1;
    return result;
  }
  return {
    resolve: function (name) {
      return explain(name).key;
    },
    explain: explain,
    html: function (name, options) {
      return svg(explain(name).key, options);
    },
    svg: svg,
    label: label,
    keys: function () {
      return Object.keys(ICONS);
    },
    stats: function () {
      return { icons: Object.keys(ICONS).length, rules: RULES.length, terms: TERM_COUNT };
    },
    // copies of the rule list and the icon registry, for the regression tests
    rules: function () {
      return RULES.map(function (r) {
        return { key: r.key, terms: r.terms.slice() };
      });
    },
    markup: function (key) {
      return ICONS[key] ? ICONS[key].markup : null;
    },
    FALLBACK: FALLBACK,
  };
});
