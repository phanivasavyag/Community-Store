const welcomeName = document.getElementById('welcomeName');
const welcomeSub = document.getElementById('welcomeSub');
const tagChip = document.getElementById('tagChip');
const adminLink = document.getElementById('adminLink');
const productGrid = document.getElementById('productGrid');
const signoutBtn = document.getElementById('signoutBtn');

const cartItemsEl = document.getElementById('cartItems');
const cartTotalEl = document.getElementById('cartTotal');
const cartTotalAmountEl = document.getElementById('cartTotalAmount');
const checkoutBtn = document.getElementById('checkoutBtn');
const cartError = document.getElementById('cartError');
const cartSuccess = document.getElementById('cartSuccess');

const ordersList = document.getElementById('ordersList');
const noticesList = document.getElementById('noticesList');

let products = [];
let cart = {}; // productId -> quantity

/* ---------------- tabs ---------------- */

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'orders') loadOrders();
    if (btn.dataset.tab === 'notices') loadNotices();
  });
});

/* ---------------- session ---------------- */

async function loadSession() {
  const res = await fetch('/api/session');
  const data = await res.json();

  if (!data.user) {
    window.location.href = '/login.html';
    return;
  }

  const { fullName, block, room, email, isAdmin } = data.user;
  welcomeName.textContent = `Welcome, ${fullName.split(' ')[0]}`;
  welcomeSub.textContent = `Signed in as ${email}`;
  tagChip.textContent = `${block}\u2013${room}`;
  if (isAdmin) adminLink.style.display = 'inline';
}

/* ---------------- store + cart ---------------- */

async function loadProducts() {
  const res = await fetch('/api/products');
  if (!res.ok) return;
  const data = await res.json();
  products = data.products;

  productGrid.innerHTML = '';
  products.forEach((p) => {
    const card = document.createElement('div');
    card.className = 'product-card';
    const media = p.image_url
      ? `<img src="${p.image_url}" alt="${p.name}" class="product-image" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'product-image-placeholder',textContent:'${p.name.charAt(0)}'}))">`
      : `<div class="product-image-placeholder">${p.name.charAt(0)}</div>`;
    card.innerHTML = `
      ${media}
      <div class="name">${p.name}</div>
      <div class="price">₹${p.price}</div>
      <div class="unit">per ${p.unit}</div>
      <div class="add-row">
        <input type="number" min="1" value="1" id="qty-${p.id}">
        <button class="add-btn" data-id="${p.id}">Add to cart</button>
      </div>
    `;
    productGrid.appendChild(card);
  });

  productGrid.querySelectorAll('.add-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const qtyInput = document.getElementById(`qty-${id}`);
      const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
      cart[id] = (cart[id] || 0) + qty;
      renderCart();
    });
  });
}

function renderCart() {
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  cartError.style.display = 'none';
  cartSuccess.style.display = 'none';

  if (entries.length === 0) {
    cartItemsEl.innerHTML = '<p class="cart-empty">Nothing added yet.</p>';
    cartTotalEl.style.display = 'none';
    checkoutBtn.disabled = true;
    return;
  }

  let total = 0;
  cartItemsEl.innerHTML = '';
  entries.forEach(([id, qty]) => {
    const product = products.find((p) => p.id === Number(id));
    if (!product) return;
    total += product.price * qty;
    const row = document.createElement('div');
    row.className = 'cart-item';
    row.innerHTML = `
      <div>
        <div class="cart-item-name">${product.name}</div>
        <div class="cart-item-meta">${qty} × ₹${product.price}</div>
      </div>
      <button class="remove-btn" data-id="${id}">Remove</button>
    `;
    cartItemsEl.appendChild(row);
  });

  cartItemsEl.querySelectorAll('.remove-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      delete cart[btn.dataset.id];
      renderCart();
    });
  });

  cartTotalEl.style.display = 'flex';
  cartTotalAmountEl.textContent = `₹${total}`;
  checkoutBtn.disabled = false;
}

checkoutBtn.addEventListener('click', async () => {
  const items = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([productId, quantity]) => ({ productId: Number(productId), quantity }));

  if (items.length === 0) return;

  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Placing order…';

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items })
    });
    const data = await res.json();

    if (!res.ok) {
      cartError.textContent = data.error || 'Could not place order.';
      cartError.style.display = 'block';
      checkoutBtn.disabled = false;
      checkoutBtn.textContent = 'Place order';
      return;
    }

    cart = {};
    renderCart();
    cartSuccess.textContent = `Order placed! Total ₹${data.total}.`;
    cartSuccess.style.display = 'block';
    checkoutBtn.textContent = 'Place order';
  } catch (err) {
    cartError.textContent = 'Network error — please try again.';
    cartError.style.display = 'block';
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = 'Place order';
  }
});

/* ---------------- order history ---------------- */

async function loadOrders() {
  ordersList.innerHTML = '<p class="cart-empty">Loading your orders…</p>';
  const res = await fetch('/api/orders');
  if (!res.ok) {
    ordersList.innerHTML = '<p class="cart-empty">Could not load orders.</p>';
    return;
  }
  const data = await res.json();

  if (data.orders.length === 0) {
    ordersList.innerHTML = '<p class="cart-empty">No orders yet — place one from the Store tab.</p>';
    return;
  }

  ordersList.innerHTML = '';
  data.orders.forEach((order) => {
    const card = document.createElement('div');
    card.className = 'order-card';
    const itemsHtml = order.items.map((i) => `<li>${i.quantity} × ${i.name} (₹${i.price} each)</li>`).join('');
    const date = new Date(order.created_at).toLocaleString();
    card.innerHTML = `
      <div class="order-head">
        <span class="order-id">Order #${order.id}</span>
        <span class="badge ${order.status}">${order.status}</span>
      </div>
      <div style="font-size:0.85rem; color:#8A8A80; margin-bottom:8px;">${date}</div>
      <ul>${itemsHtml}</ul>
      <div style="margin-top:10px; font-weight:700;">Total: ₹${order.total}</div>
    `;
    ordersList.appendChild(card);
  });
}

/* ---------------- notices ---------------- */

async function loadNotices() {
  noticesList.innerHTML = '<p class="cart-empty">Loading notices…</p>';
  const res = await fetch('/api/notices');
  if (!res.ok) {
    noticesList.innerHTML = '<p class="cart-empty">Could not load notices.</p>';
    return;
  }
  const data = await res.json();

  if (data.notices.length === 0) {
    noticesList.innerHTML = '<p class="cart-empty">No notices right now.</p>';
    return;
  }

  noticesList.innerHTML = '';
  data.notices.forEach((n) => {
    const card = document.createElement('div');
    card.className = 'notice-card';
    const date = new Date(n.created_at).toLocaleDateString();
    const scope = n.block ? `Block ${n.block}` : 'All blocks';
    card.innerHTML = `
      <h4>${n.title}</h4>
      <div class="meta">${scope} &middot; posted by ${n.author_name} &middot; ${date}</div>
      <p>${n.body}</p>
    `;
    noticesList.appendChild(card);
  });
}

/* ---------------- sign out ---------------- */

signoutBtn.addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/index.html';
});

loadSession();
loadProducts();
