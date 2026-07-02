const roomSelect = document.getElementById('room');
const blockSelect = document.getElementById('block');
const tagPreview = document.getElementById('tagPreview');
const errorBox = document.getElementById('errorBox');
const successBox = document.getElementById('successBox');
const form = document.getElementById('signupForm');
const submitBtn = document.getElementById('submitBtn');

// Populate rooms 100–110
for (let r = 100; r <= 110; r++) {
  const opt = document.createElement('option');
  opt.value = String(r);
  opt.textContent = `Room ${r}`;
  roomSelect.appendChild(opt);
}

function updateTagPreview() {
  const block = blockSelect.value || '?';
  const room = roomSelect.value || '???';
  tagPreview.textContent = `${block}\u2013${room}`;
}
blockSelect.addEventListener('change', updateTagPreview);
roomSelect.addEventListener('change', updateTagPreview);

function showError(msg) {
  successBox.style.display = 'none';
  errorBox.textContent = msg;
  errorBox.style.display = 'block';
}
function showSuccess(msg) {
  errorBox.style.display = 'none';
  successBox.textContent = msg;
  successBox.style.display = 'block';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.style.display = 'none';
  successBox.style.display = 'none';

  const fullName = document.getElementById('fullName').value.trim();
  const block = blockSelect.value;
  const room = roomSelect.value;
  const email = document.getElementById('email').value.trim();
  const phone = document.getElementById('phone').value.trim();
  const password = document.getElementById('password').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (!fullName || !block || !room || !email || !password || !confirmPassword) {
    return showError('Please fill in every required field.');
  }
  if (password.length < 8) {
    return showError('Password must be at least 8 characters.');
  }
  if (password !== confirmPassword) {
    return showError('Passwords do not match.');
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account…';

  try {
    const res = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, block, room, email, phone, password, confirmPassword })
    });
    const data = await res.json();

    if (!res.ok) {
      showError(data.error || 'Could not create your account.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create account';
      return;
    }

    showSuccess('Account created! Taking you to your dashboard…');
    setTimeout(() => { window.location.href = '/dashboard.html'; }, 800);
  } catch (err) {
    showError('Network error — please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create account';
  }
});
