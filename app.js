const usernameInput = document.getElementById('username');
const slugPreview = document.getElementById('slugPreview');
const form = document.getElementById('waForm');
const errorMsg = document.getElementById('errorMsg');
const messageInput = document.getElementById('message');
const phoneInput = document.getElementById('phone');
const countryInput = document.getElementById('countryCode');
const resultSection = document.getElementById('resultSection');
const generatedLinkInput = document.getElementById('generatedLink');
const openBtn = document.getElementById('openBtn');
const tableWrap = document.getElementById('tableWrap');
const editingIdInput = document.getElementById('editingId');
const submitBtn = document.getElementById('submitBtn');
const searchInput = document.getElementById('searchInput');

const domain = window.location.host.includes('localhost') ? 'yourdomain.com' : window.location.host;
let linksCache = [];

function sanitizeSlug(raw = '') {
  return raw.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 30);
}

function updatePreview() {
  const slug = sanitizeSlug(usernameInput.value) || 'username';
  slugPreview.textContent = `${domain}/${slug}`;
}

function getFormValues() {
  const slug = sanitizeSlug(usernameInput.value);
  const countryCode = countryInput.value.replace(/\D/g, '');
  const phone = phoneInput.value.replace(/\D/g, '');
  const type = new FormData(form).get('linkType');
  const message = messageInput.value.trim();
  return { slug, countryCode, phone, type, message };
}

function setError(text = '') {
  errorMsg.textContent = text;
}

function fillForm(link) {
  editingIdInput.value = link.id;
  usernameInput.value = link.slug;
  countryInput.value = link.countryCode;
  phoneInput.value = link.phone;
  form.querySelector(`input[name="linkType"][value="${link.type}"]`).checked = true;
  messageInput.value = link.message || '';
  submitBtn.textContent = 'Update Walink';
  updatePreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
  form.reset();
  countryInput.value = '91';
  editingIdInput.value = '';
  submitBtn.textContent = 'Create Walink';
  setError('');
  updatePreview();
}

function renderTable(items) {
  if (!items.length) {
    tableWrap.innerHTML = '<p class="small">No links created yet.</p>';
    return;
  }

  tableWrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Slug</th>
          <th>Type</th>
          <th>Target</th>
          <th>Clicks</th>
          <th>Last click</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${items.map((link) => {
          const lastClick = link.clickLogs && link.clickLogs[0] ? new Date(link.clickLogs[0].at).toLocaleString() : '—';
          return `
            <tr>
              <td>
                <strong>${domain}/${link.slug}</strong>
                <div class="small">+${link.countryCode} ${link.phone}</div>
              </td>
              <td><span class="badge">${link.type}</span></td>
              <td><div class="small">${link.targetUrl}</div></td>
              <td>${link.clicks || 0}</td>
              <td>${lastClick}</td>
              <td class="table-actions">
                <button data-action="copy" data-id="${link.id}">Copy</button>
                <button data-action="edit" data-id="${link.id}">Edit</button>
                <button data-action="delete" data-id="${link.id}">Delete</button>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

async function loadLinks() {
  const res = await fetch('/api/links');
  const data = await res.json();
  linksCache = data.links || [];
  applySearch();
}

function applySearch() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = linksCache.filter((link) => !q || link.slug.includes(q));
  renderTable(filtered);
}

async function saveLink(values) {
  const editingId = editingIdInput.value;
  const method = editingId ? 'PUT' : 'POST';
  const endpoint = editingId ? `/api/links/${editingId}` : '/api/links';

  const res = await fetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to save link.');
  }

  const shortLink = `${window.location.origin}/${data.link.slug}`;
  generatedLinkInput.value = `${shortLink} → ${data.link.targetUrl}`;
  openBtn.href = shortLink;
  resultSection.hidden = false;
}

async function deleteLink(id) {
  const res = await fetch(`/api/links/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.error || 'Delete failed.');
  }
}

usernameInput.addEventListener('input', () => {
  usernameInput.value = sanitizeSlug(usernameInput.value);
  updatePreview();
});

phoneInput.addEventListener('input', () => {
  phoneInput.value = phoneInput.value.replace(/\D/g, '');
});

document.getElementById('addEmoji').addEventListener('click', () => {
  messageInput.value += ' 😊';
  messageInput.focus();
});

document.getElementById('checkUsername').addEventListener('click', () => {
  const slug = sanitizeSlug(usernameInput.value);
  if (!slug) {
    setError('Pehle username dalo.');
    return;
  }
  const taken = linksCache.some((item) => item.slug === slug && item.id !== editingIdInput.value);
  setError(taken ? 'Yeh username already taken hai.' : 'Username available ✅');
});

document.getElementById('copyBtn').addEventListener('click', async () => {
  if (!generatedLinkInput.value) return;
  await navigator.clipboard.writeText(generatedLinkInput.value);
});

document.getElementById('resetBtn').addEventListener('click', resetForm);
searchInput.addEventListener('input', applySearch);

tableWrap.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, id } = button.dataset;
  const link = linksCache.find((item) => item.id === id);
  if (!link) return;

  try {
    if (action === 'copy') {
      await navigator.clipboard.writeText(`${window.location.origin}/${link.slug}`);
      return;
    }
    if (action === 'edit') {
      fillForm(link);
      return;
    }
    if (action === 'delete') {
      const ok = window.confirm(`Delete ${link.slug}?`);
      if (!ok) return;
      await deleteLink(id);
      await loadLinks();
    }
  } catch (error) {
    setError(error.message);
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  setError('');

  try {
    await saveLink(getFormValues());
    await loadLinks();
    resetForm();
  } catch (error) {
    setError(error.message);
  }
});

updatePreview();
loadLinks();
