const express = require('express');
const { db, VALID_BLOCKS } = require('../db');
const { requireLogin, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}
function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}
function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

// GET /api/notices — notices for everyone, plus any targeted at the
// current resident's own block, newest first.
router.get('/notices', requireLogin, async (req, res) => {
  try {
    const me = await dbGet('SELECT block FROM users WHERE id = ?', [req.session.userId]);
    const notices = await dbAll(
      `SELECT notices.*, users.full_name AS author_name
       FROM notices
       JOIN users ON users.id = notices.created_by
       WHERE notices.block IS NULL OR notices.block = ?
       ORDER BY notices.created_at DESC`,
      [me.block]
    );
    res.json({ notices });
  } catch (err) {
    console.error('List notices error:', err);
    res.status(500).json({ error: 'Could not load notices.' });
  }
});

// POST /api/notices — admin only. block: null/omitted means "all blocks".
router.post('/notices', requireAdmin, async (req, res) => {
  try {
    const { title, body, block } = req.body;
    if (!title || !body) {
      return res.status(400).json({ error: 'Title and body are required.' });
    }
    if (block && !VALID_BLOCKS.includes(block)) {
      return res.status(400).json({ error: 'Block must be A, B, C, D, or left blank for all blocks.' });
    }
    const result = await dbRun(
      'INSERT INTO notices (title, body, block, created_by) VALUES (?, ?, ?, ?)',
      [title.trim(), body.trim(), block || null, req.session.userId]
    );
    res.status(201).json({ id: result.lastID });
  } catch (err) {
    console.error('Create notice error:', err);
    res.status(500).json({ error: 'Could not post notice.' });
  }
});

// DELETE /api/notices/:id — admin only
router.delete('/notices/:id', requireAdmin, async (req, res) => {
  try {
    await dbRun('DELETE FROM notices WHERE id = ?', [req.params.id]);
    res.json({ message: 'Notice deleted.' });
  } catch (err) {
    console.error('Delete notice error:', err);
    res.status(500).json({ error: 'Could not delete notice.' });
  }
});

module.exports = router;
