# Community Store

A resident website for a 4-block community (Blocks A–D, Rooms 100–110).
Every account is uniquely tied to one Block + Room — the database will
reject a second signup for a room that's already taken.

## What's included

- **Signup** — full name, Block, Room, email, phone, password. Rejects
  duplicate emails and duplicate Block+Room combinations.
- **Login** — email + password, sessions stored in SQLite so they survive
  server restarts.
- **Dashboard** — shows the signed-in resident's Block/Room "key tag", plus
  three tabs:
  - **Store** — product grid with a live shopping cart and checkout.
  - **My orders** — the resident's own order history with status badges.
  - **Notices** — announcements, either building-wide or targeted at one Block.
- **Admin panel** (`/admin.html`, admin accounts only):
  - **Products** — add, hide/show, delete products in the real catalog,
    each with an optional image (set by URL — falls back to a lettered
    tile automatically if left blank or the link breaks).
  - **Orders** — every resident's orders, with a dropdown to mark
    pending / fulfilled / cancelled.
  - **Residents** — a full directory of every registered account, sorted by
    Block then Room.
  - **Notices** — post and delete announcements, building-wide or per Block.
- Passwords hashed with bcrypt. Never stored in plain text. Order prices are
  always re-read from the database server-side at checkout — the client
  can't manipulate what it pays.

## Project structure

```
community-store/
├── server.js              # App entry point
├── db.js                  # SQLite connection + users table
├── middleware/auth.js      # requireLogin guard for protected API routes
├── routes/
│   ├── auth.js             # /api/signup, /api/login, /api/logout, /api/session
│   └── store.js            # /api/products
├── public/                 # Everything the browser loads
│   ├── index.html
│   ├── signup.html
│   ├── login.html
│   ├── dashboard.html
│   ├── css/style.css
│   └── js/{signup,login,dashboard}.js
└── data/                   # SQLite files get created here at runtime
```

## 1. Install prerequisites

You need **Node.js 18 or newer**. Check with:

```bash
node -v
```

If it's missing, install it from https://nodejs.org (or with `nvm`).

## 2. Install dependencies

From inside the `community-store` folder:

```bash
npm install
```

This pulls in Express, SQLite, bcrypt, sessions, and Helmet (security headers).

## 3. Configure environment variables

```bash
cp .env.example .env
```

Then open `.env` and set a real `SESSION_SECRET`. Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Paste the output in as `SESSION_SECRET=...`.

## 4. Run it locally

```bash
npm start
```

Visit **http://localhost:3000**. The SQLite database file is created
automatically at `data/community-store.sqlite` the first time you run it —
nothing else to set up.

Try it out:
1. Go to `/signup.html`, pick a Block and Room, and create an account.
2. Try signing up again with the *same* Block + Room — you'll get a
   "already registered" error.
3. Sign in at `/login.html` and you'll land on `/dashboard.html`.

## 5. Creating your first admin

Every new signup is a regular resident by default. To promote one to admin,
sign up normally first, then from the project folder run:

```bash
node scripts/make-admin.js the-persons-email@example.com
```

They'll need to sign out and back in — an **Admin panel** link then appears
in the top bar of their dashboard.

## 6. How the uniqueness rule works

In `db.js`, the `users` table has:

```sql
UNIQUE(block, room)
```

`routes/auth.js` also checks for an existing Block+Room *before* inserting,
so the user gets a friendly error message — the database constraint is
just the final safety net in case two signups happen at the exact same
moment.

## 7. Deploying to your own server (VPS)

These steps assume a Linux VPS (Ubuntu/Debian) with SSH access.

1. **Install Node.js on the server** (same version as your dev machine):
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. **Copy your project to the server** (from your local machine):
   ```bash
   scp -r community-store your-user@your-server-ip:/home/your-user/
   ```
   Do **not** copy `node_modules` or `.env` — you'll create those fresh
   on the server (`.gitignore` already excludes them).

3. **On the server**, install dependencies and set up `.env`:
   ```bash
   cd community-store
   npm install --omit=dev
   cp .env.example .env
   nano .env   # set SESSION_SECRET and PORT
   ```

4. **Keep it running** with a process manager, e.g. `pm2`:
   ```bash
   sudo npm install -g pm2
   pm2 start server.js --name community-store
   pm2 save
   pm2 startup   # follow the printed instructions so it survives reboots
   ```

5. **Put Nginx in front of it** so you can use port 80/443 and HTTPS.
   Example `/etc/nginx/sites-available/community-store`:
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;

       location / {
           proxy_pass http://localhost:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
       }
   }
   ```
   Then:
   ```bash
   sudo ln -s /etc/nginx/sites-available/community-store /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

6. **Add HTTPS** with Let's Encrypt:
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d your-domain.com
   ```

7. **Turn on the secure cookie flag** once HTTPS is live — in `server.js`,
   uncomment:
   ```js
   // secure: true,
   ```
   inside the `session({ cookie: { ... } })` block.

## 8. Extending it

Products, orders, notices, and the admin panel are already built. Good next
steps from here:

- **Password reset**: add an emailed reset-token flow (needs an email
  provider like SendGrid/SES — ask if you want this built out).
- **Order receipts by email/SMS**: notify a resident when their order status
  changes.
- **Per-block spending reports**: since every order is tied to a resident
  with a `block`, a `JOIN` between `orders` and `users` grouped by `block`
  gives you spending totals per block.
- **Multiple admins with roles**: right now `is_admin` is a simple flag;
  split it into roles (e.g. store manager vs. notice board manager) if one
  admin shouldn't do everything.
