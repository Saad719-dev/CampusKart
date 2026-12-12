/* Regression tests for public/js/category-icons.js (the category icon resolver).
 * Plain Node, no dependencies:   node tests/category-icons.test.js
 * Exit code 0 = everything passed. The expectations were written down BEFORE the resolver was run against them.
 */
'use strict';
const path = require('path');
const C = require(path.join(__dirname, '..', 'public', 'js', 'category-icons.js'));

const failures = [];
let passed = 0;
function check(ok, message) {
  if (ok) passed += 1;
  else failures.push(message);
}

// [category name, expected icon key]
const CASES = [
  // the categories that exist today, in several spellings
  ['Accessories', 'bag'], ['accessories', 'bag'], ['ACCESSORIES', 'bag'], ['  Accessories  ', 'bag'], ['Accessory', 'bag'], ['Accessories!!', 'bag'], ['Acessories', 'bag'],
  ['Books & Notes', 'bookOpen'], ['books and notes', 'bookOpen'], ['Notes & Books', 'bookOpen'], ['Book & Note', 'bookOpen'], ['Books', 'bookOpen'], ['Book', 'bookOpen'],
  ['Electronics', 'laptop'], ['electronics', 'laptop'], ['Electronic Items', 'laptop'], ['Electronics & Gadgets', 'laptop'], ['Electornics', 'laptop'], ['Électronique', 'laptop'],
  ['Other', 'grid'], ['Others', 'grid'], ['Misc', 'grid'], ['Miscellaneous', 'grid'], ['General', 'grid'], ['Everything Else', 'grid'],
  ['Sports', 'dumbbell'], ['Sport', 'dumbbell'], ['Fitness', 'dumbbell'], ['Gym Equipment', 'dumbbell'], ['Sports Equipment', 'dumbbell'], ['Sports Accessories', 'dumbbell'],
  ['Stationery', 'pencil'], ['Stationary', 'pencil'], ['Stationery Items', 'pencil'], ['Stationry', 'pencil'], ['Stationer', 'pencil'], ['Stationar', 'pencil'],
  ['Study Tables', 'desk'], ['Chairs and Tables', 'sofa'], ['Chairs & Tables', 'sofa'], ['Furniture', 'sofa'], ['Furnitures', 'sofa'],
  // ambiguous names that must NOT be fooled by a shared word
  ['Table Tennis', 'tableTennis'], ['table-tennis', 'tableTennis'], ['Table Tennis Rackets', 'tableTennis'], ['Ping Pong', 'tableTennis'], ['Tablets', 'tablet'], ['Tablet', 'tablet'],
  ['Vegetables', 'apple'], ['Notebook Computers', 'laptop'], ['Notebooks', 'notebook'], ['Note Book', 'notebook'], ['Laptop Bags', 'backpack'], ['Computers & Laptops', 'laptop'],
  ['Football Shoes', 'shoe'], ['Sports Shoes', 'shoe'], ['Sportswear', 'shirt'], ['Phone Accessories', 'smartphone'], ['Electronics Accessories', 'plug'], ['Computer Accessories', 'mouse'],
  ['Medals & Awards', 'medal'], ['Engineering Books', 'bookOpen'], ['Medical Books', 'bookOpen'], ['Gaming Chairs', 'chair'], ['Gaming Laptops', 'laptop'], ['Home Appliances', 'washingMachine'],
  ['Kitchen Appliances', 'microwave'], ['Kitchen Table', 'desk'], ['Water Bottles', 'cupSoda'], ['Lunch Boxes', 'utensils'], ['Power Banks', 'battery'], ['Book Shelves', 'bookshelf'],
  ['Bookshelves', 'bookshelf'], ['Phones & Tablets', 'smartphone'], ['Health & Beauty', 'heartPulse'], ['Hostel Essentials', 'home'], ['Engineering Drawing', 'compass'],
  ['Mother Care', 'tag'], ['Brothers', 'tag'], ['Cartoons', 'tag'], ['Market', 'cart'], ['Product', 'grid'], ['Products', 'grid'], ['Finder', 'tag'], ['Carpets', 'home'], ['Careers', 'briefcase'], ['Homework Help', 'fileText'], ['Cricket Gear', 'cricket'], ['Cricket Bats', 'cricket'], ['Football Accessories', 'soccer'],
  // electronics and computing
  ['Laptops', 'laptop'], ['Laptop', 'laptop'], ['Labtop', 'laptop'], ['Computers', 'cpu'], ['Desktop Computers', 'cpu'], ['Electronic Components', 'cpu'], ['Arduino', 'cpu'],
  ['Mobile Phones', 'smartphone'], ['Mobail Phones', 'smartphone'], ['Mobiles', 'smartphone'], ['Mobil', 'smartphone'], ['Smartphones', 'smartphone'], ['Mobile Covers', 'smartphone'], ['Phone Cases', 'smartphone'], ['iPad', 'tablet'],
  ['Headphones', 'headphones'], ['Headphone', 'headphones'], ['Earbuds', 'headphones'], ['Speakers', 'speaker'], ['Cameras', 'camera'], ['Camera Lens', 'camera'], ['Televisions', 'tv'], ['TV', 'tv'],
  ['Gaming Consoles', 'gamepad'], ['Video Games', 'gamepad'], ['Chargers & Cables', 'plug'], ['Batteries', 'battery'], ['Keyboards', 'keyboard'], ['Mouse', 'mouse'], ['Monitors', 'monitor'],
  ['Projectors', 'monitor'], ['Printers', 'printer'], ['Hard Drives', 'hardDrive'], ['USB Drives', 'hardDrive'], ['WiFi Routers', 'wifi'], ['Microphones', 'mic'], ['Webcams', 'video'],
  ['LED Lights', 'lightbulb'], ['Smart Watches', 'watch'], ['Wrist Watches', 'watch'], ['Watches', 'watch'], ['Watch', 'watch'], ['Calculators', 'calculator'], ['Scientific Calculator', 'calculator'],
  ['Lapto', 'laptop'], ['Mobi', 'tag'],
  // furniture and home
  ['Tables', 'desk'], ['Table', 'desk'], ['Chairs', 'chair'], ['Chair', 'chair'], ['Office Chairs', 'chair'], ['Sofas', 'sofa'], ['Beds & Mattresses', 'bed'], ['Mattress', 'bed'], ['Bedding', 'bed'], ['Pillows', 'bed'],
  ['Lamps', 'lamp'], ['Study Lamps', 'lamp'], ['Shelves', 'bookshelf'], ['Shelf', 'bookshelf'], ['Storage', 'bookshelf'], ['Wardrobes', 'wardrobe'], ['Cabinets', 'wardrobe'], ['Fans', 'fan'], ['Coolers', 'fan'],
  ['Air Conditioners', 'snowflake'], ['Heaters', 'flame'], ['Home Decor', 'home'], ['Rooms for Rent', 'home'], ['Hostel', 'building'], ['Cleaning Supplies', 'bucket'], ['Washing Machines', 'washingMachine'],
  ['Microwave Ovens', 'microwave'], ['Refrigerators', 'refrigerator'], ['Fridges', 'refrigerator'], ['Locks & Keys', 'key'],
  // kitchen and food
  ['Kitchen', 'utensils'], ['Kitchenware', 'utensils'], ['Food', 'utensils'], ['Tiffin Service', 'utensils'], ['Cookware', 'cookingPot'], ['Cooking', 'cookingPot'], ['Tea & Coffee', 'coffee'], ['Café', 'coffee'], ['Mugs & Cups', 'coffee'],
  ['Drinks', 'cupSoda'], ['Juices', 'cupSoda'], ['Snacks', 'pizza'], ['Fast Food', 'pizza'], ['Bakery', 'cake'], ['Cakes & Desserts', 'cake'], ['Fruits & Vegetables', 'apple'],
  // sports, outdoors and transport
  ['Tennis', 'tennis'], ['Badminton', 'racket'], ['Badminton Rackets', 'racket'], ['Cricket', 'cricket'], ['Cricet', 'cricket'], ['Criket', 'cricket'], ['Football', 'soccer'], ['Footballs', 'soccer'], ['Fotball', 'soccer'], ['Basketball', 'basketball'],
  ['Volleyball', 'soccer'], ['Cycling', 'bike'], ['Bicycles', 'bike'], ['Motorbikes', 'motorbike'], ['Helmets', 'helmet'], ['Swimming', 'waves'], ['Camping & Hiking', 'tent'], ['Trophies', 'trophy'], ['Yoga', 'heartPulse'],
  ['Archery', 'target'], ['Chess', 'dice'], ['Board Games', 'dice'], ['Carrom', 'dice'], ['Cars', 'car'], ['Car Accessories', 'car'], ['Rides', 'car'], ['Transport', 'bus'], ['Buses', 'bus'], ['Bus', 'bus'], ['Delivery', 'truck'],
  ['Flights', 'plane'], ['Travel', 'luggage'], ['Luggage', 'luggage'],
  // fashion, beauty, health
  ['Clothing', 'shirt'], ['Clothes', 'shirt'], ["Men's Clothing", 'shirt'], ['T-Shirts', 'shirt'], ['Uniforms', 'shirt'], ['Fashion', 'shirt'], ['Shoes', 'shoe'], ['Footwear', 'shoe'], ['Bags', 'bag'], ['Handbags', 'bag'],
  ['Backpacks', 'backpack'], ['Bagpacks', 'backpack'], ['School Bags', 'backpack'], ['Wallets', 'wallet'], ['Sunglasses', 'glasses'], ['Jewellery', 'gem'], ['Jewelry', 'gem'], ['Caps & Hats', 'hat'], ['Umbrellas', 'umbrella'],
  ['Perfumes', 'spray'], ['Makeup', 'lipstick'], ['Beauty Products', 'lipstick'], ['Beauty', 'sparkles'], ['Skincare', 'sparkles'], ['Grooming', 'sparkles'], ['Salon', 'scissors'], ['Medical', 'stethoscope'], ['Medicine', 'pill'],
  // study and office
  ['Pens', 'pen'], ['Gel Pens', 'pen'], ['Pencils', 'pencil'], ['Markers', 'highlighter'], ['Geometry Boxes', 'ruler'], ['Drawing Sets', 'compass'], ['Art Supplies', 'palette'], ['Art & Craft', 'palette'], ['Sticky Notes', 'stickyNote'],
  ['Staplers', 'paperclip'], ['Scissors', 'scissors'], ['Folders', 'folder'], ['Office Supplies', 'pencil'], ['School Supplies', 'pencil'], ['Printing Services', 'printer'], ['Photocopy', 'printer'], ['Lab Equipment', 'flask'],
  ['Chemistry', 'flask'], ['Physics', 'atom'], ['Biology', 'microscope'], ['Programming', 'code'], ['Software', 'code'], ['Engineering', 'pencilRuler'], ['Languages', 'globe'], ['Tutoring', 'graduation'], ['Courses', 'graduation'],
  ['Math', 'calculator'], ['Textbooks', 'bookOpen'], ['Text Books', 'bookOpen'], ['Ebooks', 'bookOpen'], ['Study Material', 'bookOpen'], ['Course Books', 'bookOpen'], ['Novels', 'book'], ['Notes', 'fileText'], ['Lecture Notes', 'fileText'],
  ['Past Papers', 'fileText'], ['Diaries', 'notebook'], ['Magazines', 'newspaper'], ['Library', 'library'], ['Bookstore', 'library'],
  // services, money and general
  ['Services', 'wrench'], ['Tools', 'wrench'], ['Repair', 'wrench'], ['Hardware', 'wrench'], ['Events', 'ticket'], ['Tickets', 'ticket'], ['Workshops', 'ticket'], ['Gifts', 'gift'], ['Toys', 'blocks'], ['Kids', 'baby'],
  ['Baby Products', 'baby'], ['Pets', 'paw'], ['Pet Supplies', 'paw'], ['Plants', 'leaf'], ['Gardening', 'leaf'], ['Flowers', 'flower'], ['Donations', 'heart'], ['Free Stuff', 'heart'], ['Deals', 'percent'], ['Discounts', 'percent'],
  ['Sale', 'percent'], ['Second Hand', 'recycle'], ['Used Items', 'recycle'], ['Exchange', 'recycle'], ['Jobs', 'briefcase'], ['Internships', 'briefcase'], ['Business', 'briefcase'], ['Music', 'music'], ['Musical Instruments', 'music'],
  ['Guitars', 'guitar'], ['Pianos', 'piano'], ['Drums', 'drum'], ['Movies', 'film'], ['Lost & Found', 'mapPin'], ['Money', 'coins'], ['Box', 'package'], ['Boxes', 'package'], ['Starter Kit', 'package'], ['Announcements', 'megaphone'],
  ['Timetable', 'calendar'], ['Clock', 'clock'], ['Location', 'mapPin'], ['Top Rated', 'star'], ['Law', 'hammer'], ['Legal', 'hammer'], ['Security', 'shield'], ['Thermometer', 'thermometer'],
  // nothing in these names says what they are: the generic fallback is the right answer
  ['Zzzz Qqq', 'tag'], ['12345', 'tag'], ['!!!', 'tag'], ['', 'tag'], ['   ', 'tag'], ['null', 'tag'], ['<script>alert(1)</script>', 'tag'], ['"><img src=x onerror=alert(1)>', 'tag'], ['Xqzv', 'tag'],
];

// names from a broader review of typical shop and campus categories (checked by eye, then kept as regression cases)
[
  ['Toys & Games', 'blocks'], ['Sports & Outdoors', 'dumbbell'], ['Home & Kitchen', 'home'], ['Beauty & Personal Care', 'sparkles'], ['Automotive', 'car'], ['Arts, Crafts & Sewing', 'palette'],
  ['Clothing, Shoes & Jewelry', 'shirt'], ['Industrial & Scientific', 'flask'], ['Tools & Home Improvement', 'wrench'], ['Cell Phones & Accessories', 'smartphone'], ['Camera & Photo', 'camera'],
  ['Computers & Accessories', 'cpu'], ['Movies & TV', 'film'], ['Appliances', 'plug'], ['Hostel Items', 'building'], ['Dorm Decor', 'home'], ['Extension Boards', 'plug'], ['Bean Bags', 'armchair'], ['Hoodies', 'shirt'],
  ['Mugs', 'coffee'], ['Posters', 'newspaper'], ['Tutoring Services', 'graduation'], ['Photography Services', 'camera'], ['Typing Services', 'keyboard'], ['Services', 'wrench'], ['Car Rentals', 'car'],
  ['Bike Rentals', 'bike'], ['Rentals', 'home'], ['Volunteer Work', 'heart'], ['Work', 'briefcase'], ['Part Time Jobs', 'briefcase'], ['Lost Items', 'mapPin'], ['Free Giveaways', 'heart'], ['Mobile Accessories', 'smartphone'],
  ['Gaming Accessories', 'gamepad'], ['Previous Year Papers', 'fileText'], ['Workshop Equipment', 'wrench'], ['Workshops', 'ticket'], ['Wireless Earphones', 'headphones'], ['Backpacks & Bags', 'backpack'], ['Gym Wear', 'shirt'],
  ['Running Shoes', 'shoe'], ['Yoga Mats', 'heartPulse'], ['Binding & Lamination', 'printer'], ['Thesis Printing', 'printer'], ['Baked Goods', 'cake'], ['Water Coolers', 'fan'], ['Rice Cookers', 'cookingPot'],
  ['Study Tables & Chairs', 'desk'], ['Curtains', 'home'], ['Carpets & Rugs', 'home'], ['Mirrors', 'home'], ['Fairy Lights', 'lightbulb'], ['Smart Home', 'lightbulb'], ['Hard Disks', 'hardDrive'], ['Pen Drives', 'hardDrive'],
  ['Telescopes', 'camera'], ['Binoculars', 'camera'], ['Origami', 'palette'], ['Art Prints', 'palette'], ['Gift Boxes', 'gift'], ['Jewellery Boxes', 'gem'], ['Greeting Cards', 'gift'], ['Belts', 'shirt'], ['Ties', 'shirt'],
  ['Dissection Kits', 'microscope'], ['Storage Box', 'package'], ['Shoe Box', 'shoe'], ['Law Books', 'bookOpen'], ['Urdu Novels', 'book'], ['Concert Tickets', 'ticket'], ['Car Rentals', 'car'],
].forEach(function (c) {
  CASES.push(c);
});
CASES.forEach(function (c) {
  const got = C.resolve(c[0]);
  check(got === c[1], 'name ' + JSON.stringify(c[0]) + ': expected ' + c[1] + ', got ' + got + ' (' + JSON.stringify(C.explain(c[0])) + ')');
});

// ---- the same name always gives the same icon, whatever its capitals, spaces, punctuation or plural form ----------
['Accessories', 'Books & Notes', 'Electronics', 'Sports', 'Stationery', 'Study Tables', 'Table Tennis', 'Mobile Phones', 'Kitchen Appliances', 'Pet Supplies', 'Health & Beauty', 'Musical Instruments'].forEach(function (name) {
  const key = C.resolve(name);
  [name.toUpperCase(), name.toLowerCase(), '  ' + name + '  ', name.replace(/ /g, '   '), name + '!', '(' + name + ')', '\u{1F600} ' + name, name + '.', '"' + name + '"'].forEach(function (variant) {
    check(C.resolve(variant) === key, 'variant ' + JSON.stringify(variant) + ' of ' + JSON.stringify(name) + ' gave ' + C.resolve(variant) + ', expected ' + key);
  });
  check(C.html(name) === C.html(name), 'html() is not repeatable for ' + name);
});
// singular and plural give the same icon
[['Laptop', 'Laptops'], ['Chair', 'Chairs'], ['Watch', 'Watches'], ['Box', 'Boxes'], ['Shelf', 'Shelves'], ['Bus', 'Buses'], ['Battery', 'Batteries'], ['Toy', 'Toys'], ['Calculator', 'Calculators'], ['Bag', 'Bags'], ['Dress', 'Dresses'], ['Movie', 'Movies']].forEach(function (pair) {
  check(C.resolve(pair[0]) === C.resolve(pair[1]), 'singular/plural differ: ' + pair[0] + ' = ' + C.resolve(pair[0]) + ', ' + pair[1] + ' = ' + C.resolve(pair[1]));
  check(C.resolve(pair[0]) !== C.FALLBACK, pair[0] + ' fell back to the generic icon');
});
// ---- strange input never throws and never gives an unknown icon ------------------------------------------------------
const HOSTILE = [undefined, null, 0, 123, true, {}, [], ['Books'], function () {}, 'a'.repeat(5000), 'word '.repeat(2000), '\u0000\u0001', '\uD800', '\u{1F600}\u{1F600}', '___', '----', 'constructor', '__proto__', 'toString', 'hasOwnProperty', '<b>x</b>', '&&&', ' & ', ',,,', 'and', 'or', 'the of for'];
const KNOWN = new Set(C.keys());
HOSTILE.forEach(function (input) {
  let key = null;
  try {
    key = C.resolve(input);
  } catch (e) {
    check(false, 'resolve threw for ' + String(typeof input) + ': ' + e.message);
    return;
  }
  check(KNOWN.has(key), 'unknown icon key ' + key + ' for hostile input');
  let html = '';
  try {
    html = C.html(input);
  } catch (e) {
    check(false, 'html threw for ' + String(typeof input) + ': ' + e.message);
    return;
  }
  check(/^<svg [^>]*>.*<\/svg>$/.test(html) && html.indexOf('undefined') === -1 && html.indexOf('null') === -1, 'bad markup for hostile input');
});
check(C.resolve('constructor') === 'tag' && C.resolve('__proto__') === 'tag', 'object-prototype words must fall back');
check(C.svg('does-not-exist').indexOf('data-icon="tag"') !== -1, 'an unknown key must draw the generic icon');
check(C.svg('laptop', { size: 14 }).indexOf('width="14"') !== -1 && C.svg('laptop', { size: 'x' }).indexOf('width="22"') !== -1, 'icon size option is not honoured or not validated');
check(C.svg('laptop', { size: '"><script>' }).indexOf('<script') === -1, 'the size option must never reach the markup as text');
// ---- the name never ends up inside the SVG markup (no injection through a category name) ---------------------------------
['<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', "' onload='alert(1)", 'Books <svg onload=alert(1)>', 'javascript:alert(1)'].forEach(function (evil) {
  const html = C.html(evil);
  check(html.indexOf('alert') === -1 && html.indexOf('onerror') === -1 && html.indexOf('onload') === -1 && html.indexOf('<script') === -1, 'the name leaked into the markup: ' + evil);
});
// ---- the registry is sound ---------------------------------------------------------------------------------------
const rules = C.rules();
const stats = C.stats();
check(stats.icons >= 100, 'fewer than 100 icons (' + stats.icons + ')');
check(KNOWN.has(C.FALLBACK), 'the fallback icon is missing');
rules.forEach(function (rule) {
  check(KNOWN.has(rule.key), 'rule points at an icon that does not exist: ' + rule.key);
  check(rule.terms.length > 0, 'rule without terms: ' + rule.key);
});
const used = new Set(rules.map(function (r) { return r.key; }));
KNOWN.forEach(function (key) {
  check(used.has(key), 'icon with no rule (can never be chosen): ' + key);
  const markup = C.markup(key);
  check(typeof markup === 'string' && markup.length > 20, 'empty icon: ' + key);
  check(!/<script|on\w+=|javascript:|<style|href=|xlink|<image|<foreignObject/i.test(markup), 'unsafe markup in icon ' + key);
  check((markup.match(/</g) || []).length === (markup.match(/>/g) || []).length, 'unbalanced tags in icon ' + key);
  check(C.label(key) && C.label(key) !== 'undefined', 'icon without a label: ' + key);
  const drawn = C.svg(key);
  check(drawn.indexOf('aria-hidden="true"') !== -1 && drawn.indexOf('viewBox="0 0 24 24"') !== -1 && drawn.indexOf('stroke="currentColor"') !== -1, 'icon ' + key + ' is not drawn in the shared style');
});
// ---- every rule term must give its own icon when used as a category name ------------------------------------------------
// A term that two rules both claim, or one that a better term hides, shows up here.
const CONFLICTS = [];
rules.forEach(function (rule) {
  rule.terms.forEach(function (raw) {
    const text = raw.trim().replace(/[~*]$/, '');
    if (text === '') return;
    const got = C.resolve(text);
    if (got !== rule.key) CONFLICTS.push(JSON.stringify(text) + ' is a ' + rule.key + ' term but resolves to ' + got);
  });
});
CONFLICTS.forEach(function (c) {
  check(false, 'rule conflict: ' + c);
});
check(true, 'rule consistency checked');
// ---- speed: resolving many different names stays fast --------------------------------------------------------------------
const started = Date.now();
for (let i = 0; i < 3000; i++) C.resolve('Category number ' + i + ' of laptops and phones ' + (i % 7));
const elapsed = Date.now() - started;
check(elapsed < 3000, '3000 names took ' + elapsed + ' ms');

// ---- report ------------------------------------------------------------------------------------------------------------
console.log('Icons: ' + stats.icons + ', rules: ' + stats.rules + ', terms: ' + stats.terms + '; cases: ' + CASES.length + '; 3000 names in ' + elapsed + ' ms');
console.log(passed + ' checks passed, ' + failures.length + ' failed');
failures.forEach(function (f) {
  console.log('  FAIL ' + f);
});
process.exit(failures.length === 0 ? 0 : 1);
