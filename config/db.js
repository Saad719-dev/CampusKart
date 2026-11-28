const mongoose = require('mongoose');

// Connects to MongoDB using the MONGO_URI environment variable.
// The URI contains credentials, so it is never logged.
async function connectDB() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');
}

module.exports = connectDB;
