const express = require('express');
const bcrypt = require('bcrypt');
const { db, VALID_BLOCKS, VALID_ROOMS } = require('../db');

const router = express.Router();

const SALT_ROUNDS = 12;

// --- small promise wrappers around sqlite3's callback API ---
function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}
function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this); // this.lastID, this.changes
    });
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// POST /api/signup
router.post('/signup', async (req, res) => {
  try {
    const { fullName, block, room, email, phone, password, confirmPassword } = req.body;

    // --- validation ---
    if (!fullName || !block || !room || !email || !password || !confirmPassword) {
      return res.status(400).json({ error: 'Please fill in every required field.' });
    }
    if (!VALID_BLOCKS.includes(block)) {
      return res.status(400).json({ error: 'Block must be A, B, C, or D.' });
    }
    if (!VALID_ROOMS.includes(String(room))) {
      return res.status(400).json({ error: 'Room must be between 100 and 110.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    // --- uniqueness checks (friendly messages before hitting the DB constraint) ---
    const existingEmail = await dbGet('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [email]);
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }
    const existingRoom = await dbGet('SELECT id FROM users WHERE block = ? AND room = ?', [block, String(room)]);
    if (existingRoom) {
      return res.status(409).json({ error: `Block ${block}, Room ${room} is already registered to another resident.` });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await dbRun(
      `INSERT INTO users (full_name, block, room, email, phone, password_hash)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [fullName.trim(), block, String(room), email.trim().toLowerCase(), phone || null, passwordHash]
    );

    req.session.userId = result.lastID;

    return res.status(201).json({
      message: 'Account created.',
      user: { id: result.lastID, fullName, block, room: String(room), email, isAdmin: false }
    });
  } catch (err) {
    // In case two signups race past the earlier checks, the DB's UNIQUE
    // constraints are the final backstop.
    if (err && err.message && err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'That email or Block/Room is already registered.' });
    }
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Something went wrong creating your account.' });
  }
});

// POST /api/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter your email and password.' });
    }

    const user = await dbGet('SELECT * FROM users WHERE email = ? COLLATE NOCASE', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    req.session.userId = user.id;

    return res.json({
      message: 'Signed in.',
      user: {
        id: user.id,
        fullName: user.full_name,
        block: user.block,
        room: user.room,
        email: user.email,
        isAdmin: !!user.is_admin
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Something went wrong signing you in.' });
  }
});

// POST /api/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Could not sign out. Try again.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ message: 'Signed out.' });
  });
});

// GET /api/session  — used by the frontend to check if someone is logged in
router.get('/session', async (req, res) => {
  if (!req.session.userId) {
    return res.json({ user: null });
  }
  const user = await dbGet('SELECT id, full_name, block, room, email, is_admin FROM users WHERE id = ?', [req.session.userId]);
  if (!user) return res.json({ user: null });
  return res.json({
    user: {
      id: user.id,
      fullName: user.full_name,
      block: user.block,
      room: user.room,
      email: user.email,
      isAdmin: !!user.is_admin
    }
  });
});

module.exports = router;
