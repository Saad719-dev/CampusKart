require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const connectDB = require('./config/db');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimit');
const authRoutes = require('./routes/auth');
const categoryRoutes = require('./routes/categories');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const aiRoutes = require('./routes/ai');

const app = express();

// Hosting behind a proxy (task 11.4, design 7). TRUST_PROXY is the number of proxies in front of the app:
// Render sets one, so TRUST_PROXY=1 there. Express then takes the visitor's address from that proxy's
// X-Forwarded-For entry, and the rate limits count each visitor separately instead of all visitors as the proxy.
// When TRUST_PROXY is not set (local development), nothing changes: no proxy is trusted. The value `true` is never
// used, because it would let anyone choose their own address and get around the rate limits; anything that is not
// a whole number from 0 to 10 stops the server at startup (see checkRequiredEnv).
const TRUST_PROXY_PATTERN = /^\d{1,2}$/;
function readTrustProxy() {
  const raw = typeof process.env.TRUST_PROXY === 'string' ? process.env.TRUST_PROXY.trim() : '';
  if (raw === '') return { hops: 0, valid: true };
  if (TRUST_PROXY_PATTERN.test(raw) && Number(raw) <= 10) return { hops: Number(raw), valid: true };
  return { hops: 0, valid: false };
}
const trustProxy = readTrustProxy();
if (trustProxy.hops > 0) app.set('trust proxy', trustProxy.hops);

// Security headers. Helmet's default Content-Security-Policy blocks CDN scripts,
// so scripts and styles are allowed from 'self' and the Bootstrap CDN only.
// Images: Helmet's default ('self' and data:) plus Cloudinary, where product images are stored in
// Cloudinary mode (task 11.4, see middleware/upload.js).
// Every other Helmet default stays on (for example, no inline event handlers).
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'script-src': ["'self'", 'https://cdn.jsdelivr.net'],
        'style-src': ["'self'", 'https://cdn.jsdelivr.net', "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'https://res.cloudinary.com'],
      },
    },
  })
);

// Same-origin only: the site and the API are served by this one server.
app.use(cors({ origin: false }));

// General rate limit for the whole API: 300 requests / 15 min per IP. It sits before the body
// parser so even requests with a bad or oversized body are counted. Static pages are not limited.
app.use('/api', apiLimiter);

// JSON bodies are limited to 10 KB.
app.use(express.json({ limit: '10kb' }));

// Static pages, CSS, JS and images.
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK' });
});

// Later tasks mount their /api routes here, above the two handlers below.
app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);

// Unknown /api routes get a JSON 404; every error is turned into JSON by the error handler,
// which must stay the last middleware.
app.use('/api', notFoundHandler);
// An unknown page address (a browser asking for HTML) gets the friendly 404 page, with status 404.
// Only GET/HEAD requests that explicitly accept text/html get it: API requests were handled above, and a missing
// script, style or image keeps the normal plain 404.
app.use((req, res, next) => {
  const wantsHtml = (req.method === 'GET' || req.method === 'HEAD') && String(req.headers.accept || '').includes('text/html');
  if (!wantsHtml) return next();
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'), (err) => {
    if (err) next(err);
  });
});
app.use(errorHandler);

// The server must not start without these variables.
function checkRequiredEnv() {
  const required = ['MONGO_URI', 'JWT_SECRET'];
  const missing = required.filter((name) => !process.env[name] || !process.env[name].trim());
  if (missing.length > 0) {
    console.error(`Missing required environment variable(s): ${missing.join(', ')}.`);
    console.error('Copy .env.example to .env and fill in the values.');
    process.exit(1);
  }
  if (!trustProxy.valid) {
    // Only the variable name is printed, never its value.
    console.error('TRUST_PROXY must be a whole number from 0 to 10 (the number of proxies, 1 on Render), or not set.');
    process.exit(1);
  }
}

// Order: check environment, connect to MongoDB, then start listening.
async function start() {
  checkRequiredEnv();
  try {
    await connectDB();
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);
  }
  const port = process.env.PORT || 5000;
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

// Run only when started with `node server.js`; requiring this file does not start it.
if (require.main === module) {
  start();
}

module.exports = app;
