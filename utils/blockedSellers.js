const User = require('../models/User');

// Ids of all blocked users (design 5.12). Used to hide blocked sellers' listings, for example
// Product.find({ seller: { $nin: ids } }). There are only a few blocked users, so reading the
// list on every request is cheap and always up to date.
// Needs models/User.js (task 2.1) to export the User model.
async function getBlockedSellerIds() {
  return User.find({ isBlocked: true }).distinct('_id');
}

module.exports = { getBlockedSellerIds };
