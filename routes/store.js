const express = require('express');
const { db } = require('../db');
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

/* ---------------------------------------------------------------- *
 * Products — public read (for the store), admin-only write
 * ---------------------------------------------------------------- */

// GET /api/products — active products, visible to any signed-in resident
router.get('/products', requireLogin, async (req, res) => {
  try {
    const products = await dbAll('SELECT id, name, price, unit, image_url FROM products WHERE active = 1 ORDER BY name');
    res.json({ products });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Could not load products.' });
  }
});

// GET /api/admin/products — includes inactive products, admin only
router.get('/admin/products', requireAdmin, async (req, res) => {
  try {
    const products = await dbAll('SELECT * FROM products ORDER BY name');
    res.json({ products });
  } catch (err) {
    console.error('Admin list products error:', err);
    res.status(500).json({ error: 'Could not load products.' });
  }
});

// POST /api/admin/products — create a product
router.post('/admin/products', requireAdmin, async (req, res) => {
  try {
    const { name, price, unit, imageUrl } = req.body;
    if (!name || !unit || price === undefined || price === null) {
      return res.status(400).json({ error: 'Name, price, and unit are required.' });
    }
    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ error: 'Price must be a positive number.' });
    }
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      return res.status(400).json({ error: 'Image URL must start with http:// or https://' });
    }
    const result = await dbRun(
      'INSERT INTO products (name, price, unit, image_url) VALUES (?, ?, ?, ?)',
      [name.trim(), numericPrice, unit.trim(), imageUrl ? imageUrl.trim() : null]
    );
    res.status(201).json({ id: result.lastID });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Could not create product.' });
  }
});

// PUT /api/admin/products/:id — update a product (also used to activate/deactivate)
router.put('/admin/products/:id', requireAdmin, async (req, res) => {
  try {
    const { name, price, unit, active, imageUrl } = req.body;
    const existing = await dbGet('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Product not found.' });

    const newName = name !== undefined ? String(name).trim() : existing.name;
    const newUnit = unit !== undefined ? String(unit).trim() : existing.unit;
    const newActive = active !== undefined ? (active ? 1 : 0) : existing.active;

    let newImageUrl = existing.image_url;
    if (imageUrl !== undefined) {
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        return res.status(400).json({ error: 'Image URL must start with http:// or https://' });
      }
      newImageUrl = imageUrl ? imageUrl.trim() : null;
    }

    let newPrice = existing.price;
    if (price !== undefined) {
      const numericPrice = Number(price);
      if (Number.isNaN(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ error: 'Price must be a positive number.' });
      }
      newPrice = numericPrice;
    }

    await dbRun(
      'UPDATE products SET name = ?, price = ?, unit = ?, active = ?, image_url = ? WHERE id = ?',
      [newName, newPrice, newUnit, newActive, newImageUrl, req.params.id]
    );
    res.json({ message: 'Product updated.' });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Could not update product.' });
  }
});

// DELETE /api/admin/products/:id
router.delete('/admin/products/:id', requireAdmin, async (req, res) => {
  try {
    await dbRun('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ message: 'Product deleted.' });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Could not delete product.' });
  }
});

/* ---------------------------------------------------------------- *
 * Orders
 * ---------------------------------------------------------------- */

// POST /api/orders — place an order from a cart: { items: [{ productId, quantity }] }
router.post('/orders', requireLogin, async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty.' });
    }

    // Look up real, current prices server-side — never trust prices from the client.
    const productIds = items.map((i) => Number(i.productId));
    if (productIds.some((id) => !Number.isInteger(id))) {
      return res.status(400).json({ error: 'Invalid item in cart.' });
    }

    const placeholders = productIds.map(() => '?').join(',');
    const products = await dbAll(`SELECT * FROM products WHERE id IN (${placeholders}) AND active = 1`, productIds);
    const productMap = new Map(products.map((p) => [p.id, p]));

    const orderItems = [];
    let total = 0;
    for (const item of items) {
      const product = productMap.get(Number(item.productId));
      const quantity = Number(item.quantity);
      if (!product) return res.status(400).json({ error: 'One of the items in your cart is no longer available.' });
      if (!Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: 'Quantities must be whole numbers of at least 1.' });
      total += product.price * quantity;
      orderItems.push({ productId: product.id, name: product.name, price: product.price, quantity });
    }

    const orderResult = await dbRun('INSERT INTO orders (user_id, status, total) VALUES (?, ?, ?)', [req.session.userId, 'pending', total]);

    for (const item of orderItems) {
      await dbRun(
        'INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)',
        [orderResult.lastID, item.productId, item.name, item.price, item.quantity]
      );
    }

    res.status(201).json({ message: 'Order placed.', orderId: orderResult.lastID, total });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Could not place your order.' });
  }
});

// GET /api/orders — the current resident's own order history
router.get('/orders', requireLogin, async (req, res) => {
  try {
    const orders = await dbAll('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.session.userId]);
    const withItems = await Promise.all(
      orders.map(async (order) => {
        const items = await dbAll('SELECT name, price, quantity FROM order_items WHERE order_id = ?', [order.id]);
        return { ...order, items };
      })
    );
    res.json({ orders: withItems });
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({ error: 'Could not load your orders.' });
  }
});

// GET /api/admin/orders — every resident's orders, admin only
router.get('/admin/orders', requireAdmin, async (req, res) => {
  try {
    const orders = await dbAll(`
      SELECT orders.*, users.full_name, users.block, users.room
      FROM orders
      JOIN users ON users.id = orders.user_id
      ORDER BY orders.created_at DESC
    `);
    const withItems = await Promise.all(
      orders.map(async (order) => {
        const items = await dbAll('SELECT name, price, quantity FROM order_items WHERE order_id = ?', [order.id]);
        return { ...order, items };
      })
    );
    res.json({ orders: withItems });
  } catch (err) {
    console.error('Admin list orders error:', err);
    res.status(500).json({ error: 'Could not load orders.' });
  }
});

// PUT /api/admin/orders/:id — update order status (pending/fulfilled/cancelled)
router.put('/admin/orders/:id', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'fulfilled', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Status must be pending, fulfilled, or cancelled.' });
    }
    await dbRun('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ message: 'Order updated.' });
  } catch (err) {
    console.error('Update order error:', err);
    res.status(500).json({ error: 'Could not update order.' });
  }
});

/* ---------------------------------------------------------------- *
 * Admin — resident directory
 * ---------------------------------------------------------------- */

// GET /api/admin/residents — every registered resident, admin only
router.get('/admin/residents', requireAdmin, async (req, res) => {
  try {
    const residents = await dbAll(`
      SELECT id, full_name, block, room, email, phone, is_admin, created_at
      FROM users
      ORDER BY block, CAST(room AS INTEGER)
    `);
    res.json({ residents });
  } catch (err) {
    console.error('List residents error:', err);
    res.status(500).json({ error: 'Could not load residents.' });
  }
});

module.exports = router;
