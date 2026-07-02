// One-off CLI tool to promote an existing resident to admin.
//
// Usage (run from the project root):
//   node scripts/make-admin.js someone@example.com
//
const { db } = require('../db');

const email = process.argv[2];

if (!email) {
  console.error('Usage: node scripts/make-admin.js <email>');
  process.exit(1);
}

db.run('UPDATE users SET is_admin = 1 WHERE email = ? COLLATE NOCASE', [email], function (err) {
  if (err) {
    console.error('Failed to update user:', err.message);
    process.exit(1);
  }
  if (this.changes === 0) {
    console.error(`No user found with email "${email}". Check they've signed up first.`);
    process.exit(1);
  }
  console.log(`${email} is now an admin. They may need to sign out and back in to see the Admin link.`);
  process.exit(0);
});
