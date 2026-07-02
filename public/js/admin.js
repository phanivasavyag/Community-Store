const gate = document.getElementById('gate');
const adminContent = document.getElementById('adminContent');
const signoutBtn = document.getElementById('signoutBtn');

const productForm = document.getElementById('productForm');
const productError = document.getElementById('productError');
const productsTable = document.getElementById('productsTable');

const noticeForm = document.getElementById('noticeForm');
const noticeError = document.getElementById('noticeError');
const adminNoticesList = document.getElementById('adminNoticesList');

const adminOrdersList = document.getElementById('adminOrdersList');
const residentsTable = document.getElementById('residentsTable');

/* ---------------- gatekeeping ---------------- */

async function checkAdmin() {
  const res = await fetch('/api/session');
  const data = await res.json();

  if (!data.user) {
    window.location.href = '/login.html';
    return false;
  }
  if (!data.user.isAdmin) {
    gate.textContent = "You don't have admin access on this account.";
    return false;
  }
  gate.style.display = 'none';
  adminContent.style.display = 'block';
  return true;
}

/* ---------------- tabs ---------------- */

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'orders') loadOrders();
    if (btn.dataset.tab === 'residents') loadResidents();
    if (btn.dataset.tab === 'notices') loadNotices();
  });
});

/* ---------------- products ---------------- */

async function loadProducts() {
  const res = await fetch('/api/admin/products');
  if (!res.ok) return;
  const data = await res.json();

  productsTable.innerHTML = '';
  data.products.forEach((p) => {
    const row = document.createElement('tr');
    const thumb = p.image_url
      ? `<img src="${p.image_url}" alt="" class="table-thumb" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'table-thumb-placeholder',textContent:'${p.name.charAt(0)}'}))">`
      : `<div class="table-thumb-placeholder">${p.name.charAt(0)}</div>`;
    row.innerHTML = `
      <td>${thumb}</td>
      <td>${p.name}</td>
      <td>₹${p.price}</td>
      <td>${p.unit}</td>
      <td>${p.active ? 'Active' : 'Hidden'}</td>
      <td>
        <button class="icon-btn" data-action="toggle" data-id="${p.id}" data-active="${p.active}">${p.active ? 'Hide' : 'Show'}</button>
        <button class="icon-btn danger" data-action="delete" data-id="${p.id}">Delete</button>
      </td>
    `;
    productsTable.appendChild(row);
  });

  productsTable.querySelectorAll('[data-action="toggle"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const active = btn.dataset.active === '1';
      await fetch(`/api/admin/products/${btn.dataset.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !active })
      });
      loadProducts();
    });
  });

  productsTable.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this product? This cannot be undone.')) return;
      await fetch(`/api/admin/products/${btn.dataset.id}`, { method: 'DELETE' });
      loadProducts();
    });
  });
}

productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  productError.style.display = 'none';

  const name = document.getElementById('pName').value.trim();
  const price = document.getElementById('pPrice').value;
  const unit = document.getElementById('pUnit').value.trim();
  const imageUrl = document.getElementById('pImage').value.trim();

  const res = await fetch('/api/admin/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, price, unit, imageUrl })
  });
  const data = await res.json();

  if (!res.ok) {
    productError.textContent = data.error || 'Could not add product.';
    productError.style.display = 'block';
    return;
  }

  productForm.reset();
  loadProducts();
});

/* ---------------- orders ---------------- */

async function loadOrders() {
  adminOrdersList.innerHTML = '<p class="cart-empty">Loading…</p>';
  const res = await fetch('/api/admin/orders');
  if (!res.ok) {
    adminOrdersList.innerHTML = '<p class="cart-empty">Could not load orders.</p>';
    return;
  }
  const data = await res.json();

  if (data.orders.length === 0) {
    adminOrdersList.innerHTML = '<p class="cart-empty">No orders yet.</p>';
    return;
  }

  adminOrdersList.innerHTML = '';
  data.orders.forEach((order) => {
    const card = document.createElement('div');
    card.className = 'order-card';
    const itemsHtml = order.items.map((i) => `<li>${i.quantity} × ${i.name} (₹${i.price} each)</li>`).join('');
    const date = new Date(order.created_at).toLocaleString();
    card.innerHTML = `
      <div class="order-head">
        <span class="order-id">Order #${order.id} — ${order.full_name} (${order.block}-${order.room})</span>
        <span class="badge ${order.status}">${order.status}</span>
      </div>
      <div style="font-size:0.85rem; color:#8A8A80; margin-bottom:8px;">${date}</div>
      <ul>${itemsHtml}</ul>
      <div style="margin-top:10px; font-weight:700;">Total: ₹${order.total}</div>
      <div style="margin-top:10px;">
        <select data-id="${order.id}" class="statusSelect">
          <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="fulfilled" ${order.status === 'fulfilled' ? 'selected' : ''}>Fulfilled</option>
          <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      </div>
    `;
    adminOrdersList.appendChild(card);
  });

  adminOrdersList.querySelectorAll('.statusSelect').forEach((select) => {
    select.addEventListener('change', async () => {
      await fetch(`/api/admin/orders/${select.dataset.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: select.value })
      });
    });
  });
}

/* ---------------- residents ---------------- */

async function loadResidents() {
  const res = await fetch('/api/admin/residents');
  if (!res.ok) return;
  const data = await res.json();

  residentsTable.innerHTML = '';
  data.residents.forEach((r) => {
    const row = document.createElement('tr');
    const joined = new Date(r.created_at).toLocaleDateString();
    row.innerHTML = `
      <td>${r.block}</td>
      <td>${r.room}</td>
      <td>${r.full_name}${r.is_admin ? ' <span class="badge fulfilled">admin</span>' : ''}</td>
      <td>${r.email}</td>
      <td>${r.phone || '—'}</td>
      <td>${joined}</td>
    `;
    residentsTable.appendChild(row);
  });
}

/* ---------------- notices ---------------- */

async function loadNotices() {
  const res = await fetch('/api/notices');
  if (!res.ok) return;
  const data = await res.json();

  adminNoticesList.innerHTML = '';
  data.notices.forEach((n) => {
    const card = document.createElement('div');
    card.className = 'notice-card';
    const date = new Date(n.created_at).toLocaleDateString();
    const scope = n.block ? `Block ${n.block}` : 'All blocks';
    card.innerHTML = `
      <h4>${n.title}</h4>
      <div class="meta">${scope} &middot; ${date}</div>
      <p>${n.body}</p>
      <button class="icon-btn danger" data-id="${n.id}">Delete</button>
    `;
    adminNoticesList.appendChild(card);
  });

  adminNoticesList.querySelectorAll('.icon-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this notice?')) return;
      await fetch(`/api/notices/${btn.dataset.id}`, { method: 'DELETE' });
      loadNotices();
    });
  });
}

noticeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  noticeError.style.display = 'none';

  const title = document.getElementById('nTitle').value.trim();
  const body = document.getElementById('nBody').value.trim();
  const block = document.getElementById('nBlock').value || null;

  const res = await fetch('/api/notices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body, block })
  });
  const data = await res.json();

  if (!res.ok) {
    noticeError.textContent = data.error || 'Could not post notice.';
    noticeError.style.display = 'block';
    return;
  }

  noticeForm.reset();
  loadNotices();
});

/* ---------------- sign out ---------------- */

signoutBtn.addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/index.html';
});

/* ---------------- boot ---------------- */

checkAdmin().then((ok) => {
  if (ok) {
    loadProducts();
  }
});
