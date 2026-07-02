const { db } = require('../db');

function requireLogin(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  return res.status(401).json({ error: 'You need to sign in first.' });
}

// Must run AFTER requireLogin. Looks up the current user's admin flag fresh
// from the database each time, rather than trusting anything cached in the
// session, so revoking admin access takes effect immediately.
function requireAdmin(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'You need to sign in first.' });
  }
  db.get('SELECT is_admin FROM users WHERE id = ?', [req.session.userId], (err, row) => {
    if (err) {
      console.error('requireAdmin lookup failed:', err);
      return res.status(500).json({ error: 'Something went wrong checking your permissions.' });
    }
    if (!row || !row.is_admin) {
      return res.status(403).json({ error: 'Admins only.' });
    }
    next();
  });
}

module.exports = { requireLogin, requireAdmin };
