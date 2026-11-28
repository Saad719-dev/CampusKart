const mongoose = require('mongoose');

// The one place in the project that runs a MongoDB transaction. Every route that must change
// several documents "all or nothing" calls this helper instead of starting its own session.
//
//   const result = await runInTransaction(async (session) => {
//     await Order.updateMany({ ... }, { ... }, { session });   // pass the session to EVERY query
//     await Product.deleteOne({ _id }, { session });
//     return 'anything you want back';
//   });
//
// How it behaves:
//   - The callback gets the transaction's `session`. Every database call inside it must be given
//     that session ({ session } option or .session(session)); a call without it is NOT part of
//     the transaction and will not be rolled back.
//   - If the callback finishes, the changes are committed together and runInTransaction returns
//     the callback's result.
//   - If the callback throws, every change is rolled back and the same error is thrown again
//     (so an HttpError keeps its status, message and code).
//   - On a temporary write conflict MongoDB retries the whole callback, so a callback can run
//     more than once.
//
// Rules for every callback (a retry must be harmless):
//   - database work only, safe to run twice;
//   - never delete files, send anything or change outside state: do that after this function
//     has returned (file deletion happens only after a successful commit).
//
// Needs a replica set (MongoDB Atlas has one); a plain standalone MongoDB cannot run transactions.
async function runInTransaction(callback) {
  return mongoose.connection.transaction(callback);
}

module.exports = { runInTransaction };
