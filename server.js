require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);

const authRoutes = require('./routes/auth');
const storeRoutes = require('./routes/store');
const noticeRoutes = require('./routes/notices');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.SESSION_SECRET) {
  console.warn('WARNING: SESSION_SECRET is not set in .env — using an insecure default. Do not run in production like this.');
}

app.use(helmet({
  contentSecurityPolicy: false // keep this off while you're developing; lock it down before going live
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: path.join(__dirname, 'data') }),
  secret: process.env.SESSION_SECRET || 'dev-only-insecure-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    // secure: true, // uncomment once you're serving over HTTPS
  }
}));

// API routes
app.use('/api', authRoutes);
app.use('/api', storeRoutes);
app.use('/api', noticeRoutes);

// Static frontend (signup.html, login.html, dashboard.html, css, js)
app.use(express.static(path.join(__dirname, 'public')));

// Anything unmatched falls back to the homepage
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Community store running at http://localhost:${PORT}`);
});
