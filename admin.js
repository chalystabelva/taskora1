/**
 * admin.js — Taskora
 * ─────────────────────────────────────────────────────────────
 * Menangani form tambah/edit tugas di halaman admin.html
 * ─────────────────────────────────────────────────────────────
 */

// ─────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────
let editMode  = false;   // true jika sedang edit
let editId    = null;    // ID tugas yang sedang diedit

// ─────────────────────────────────────────────
// UTILITAS
// ─────────────────────────────────────────────

/** Ambil elemen by ID */
const $  = id => document.getElementById(id);

/** Escape HTML */
function esc(str) {
  return String(str ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/** Generate ID tugas unik */
function genId() {
  return 'TSK-' + Date.now().toString(36).toUpperCase();
}

/** Tanggal hari ini format YYYY-MM-DD */
function todayISO() {
  return new Date().toISOString().split('T')[0];
}

// ─────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────

function showToast(msg, type = 'success') {
  const container = $('toastContainer');
  if (!container) return;

  const colors = { success:'bg-green-500', error:'bg-red-500', info:'bg-blue-500', warning:'bg-yellow-500' };
  const icons  = {
    success: '<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>',
    error:   '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>',
    info:    '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    warning: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>',
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg
    text-white text-sm font-medium max-w-xs toast-in ${colors[type] || colors.info}`;
  toast.innerHTML = `
    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
      ${icons[type] || icons.info}
    </svg>
    <span>${esc(msg)}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.remove('toast-in');
    toast.classList.add('toast-out');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, 3200);
}

// ─────────────────────────────────────────────
// VALIDASI FORM
// ─────────────────────────────────────────────

const REQUIRED_FIELDS = [
  { id: 'inputMapel',    errId: 'errMapel',    label: 'Mata Pelajaran' },
  { id: 'inputJudul',    errId: 'errJudul',    label: 'Judul Tugas' },
  { id: 'inputDeadline', errId: 'errDeadline', label: 'Deadline' },
  { id: 'inputPrioritas',errId: 'errPrioritas',label: 'Prioritas' },
  { id: 'inputStatus',   errId: 'errStatus',   label: 'Status' },
];

function validateForm() {
  let valid = true;
  REQUIRED_FIELDS.forEach(({ id, errId }) => {
    const el  = $(id);
    const err = $(errId);
    if (!el || !err) return;
    if (!el.value.trim()) {
      err.classList.remove('hidden');
      el.classList.add('border-red-400');
      valid = false;
    } else {
      err.classList.add('hidden');
      el.classList.remove('border-red-400');
    }
  });
  return valid;
}

function clearValidation() {
  REQUIRED_FIELDS.forEach(({ id, errId }) => {
    const el  = $(id);
    const err = $(errId);
    if (el)  el.classList.remove('border-red-400');
    if (err) err.classList.add('hidden');
  });
}

// Hapus error saat user mulai mengisi
function initLiveValidation() {
  REQUIRED_FIELDS.forEach(({ id, errId }) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('input', () => {
      if (el.value.trim()) {
        el.classList.remove('border-red-400');
        const err = $(errId);
        if (err) err.classList.add('hidden');
      }
    });
  });
}

// ─────────────────────────────────────────────
// RESET FORM
// ─────────────────────────────────────────────

function resetForm() {
  $('taskForm').reset();
  $('inputId').value         = genId();
  $('inputTanggalInput').value = todayISO();
  clearValidation();
  editMode = false;
  editId   = null;

  // Kembalikan judul & tombol ke mode tambah
  const titleEl = $('formTitle');
  const btnEl   = $('btnSubmit');
  if (titleEl) titleEl.textContent = '➕ Tambah Tugas Baru';
  if (btnEl)   btnEl.textContent   = '💾 Simpan Tugas';

  const cancelBtn = $('btnCancel');
  if (cancelBtn) cancelBtn.classList.add('hidden');
}

// ─────────────────────────────────────────────
// ISI FORM UNTUK EDIT
// ─────────────────────────────────────────────

async function loadTaskForEdit(id) {
  try {
    const tasks = await getTasks(); // dari api.js
    const task  = tasks.find(t => t.id === id);
    if (!task) {
      showToast('Tugas tidak ditemukan.', 'error');
      return;
    }

    editMode = true;
    editId   = id;

    $('inputId').value          = esc(task.id);
    $('inputTanggalInput').value = task.tanggalInput || todayISO();
    $('inputMapel').value       = task.mapel    || '';
    $('inputJudul').value       = task.judul    || '';
    $('inputDeskripsi').value   = task.deskripsi|| '';
    $('inputDeadline').value    = task.deadline || '';
    $('inputPrioritas').value   = task.prioritas|| 'Sedang';
    $('inputStatus').value      = task.status   || 'Belum';

    // Update UI ke mode edit
    const titleEl = $('formTitle');
    const btnEl   = $('btnSubmit');
    if (titleEl) titleEl.textContent = '✏️ Edit Tugas';
    if (btnEl)   btnEl.textContent   = '💾 Simpan Perubahan';

    const cancelBtn = $('btnCancel');
    if (cancelBtn) cancelBtn.classList.remove('hidden');

    // Scroll ke form
    $('taskForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Mode edit aktif. Ubah data lalu simpan.', 'info');
  } catch (err) {
    showToast('Gagal memuat data tugas.', 'error');
    console.error(err);
  }
}

// ─────────────────────────────────────────────
// SUBMIT FORM
// ─────────────────────────────────────────────

async function handleSubmit(e) {
  e.preventDefault();
  if (!validateForm()) return;

  const taskData = {
    id:           $('inputId').value.trim()          || genId(),
    tanggalInput: $('inputTanggalInput').value.trim() || todayISO(),
    mapel:        $('inputMapel').value.trim(),
    judul:        $('inputJudul').value.trim(),
    deskripsi:    $('inputDeskripsi').value.trim(),
    deadline:     $('inputDeadline').value.trim(),
    prioritas:    $('inputPrioritas').value,
    status:       $('inputStatus').value,
  };

  // Disable tombol & tampilkan loading
  const btn = $('btnSubmit');
  btn.disabled = true;
  btn.innerHTML = `
    <svg class="w-4 h-4 animate-spin inline mr-2" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
    </svg>
    Menyimpan...
  `;

  try {
    if (editMode && editId) {
      await updateTask(editId, taskData); // dari api.js
      showToast('Tugas berhasil diperbarui! ✅', 'success');
    } else {
      await postTask(taskData); // dari api.js
      showToast('Tugas berhasil ditambahkan! 🎉', 'success');
    }

    resetForm();

    // Tawaran kembali ke dashboard
    setTimeout(() => {
      const goBack = confirm('Tugas tersimpan! Kembali ke dashboard?');
      if (goBack) window.location.href = 'index.html';
    }, 500);

  } catch (err) {
    console.error('Submit error:', err);
    showToast(`Gagal menyimpan: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = editMode ? '💾 Simpan Perubahan' : '💾 Simpan Tugas';
  }
}

// ─────────────────────────────────────────────
// DARK MODE (sinkron dengan index)
// ─────────────────────────────────────────────

function initDarkMode() {
  const btn   = document.getElementById('darkToggle');
  const saved = localStorage.getItem('taskora_dark');
  if (saved === 'true') {
    document.body.classList.add('dark');
    if (btn) btn.innerHTML = sunIcon();
  }
  if (btn) {
    btn.addEventListener('click', () => {
      const on = document.body.classList.toggle('dark');
      localStorage.setItem('taskora_dark', on);
      btn.innerHTML = on ? sunIcon() : moonIcon();
    });
  }
}

function sunIcon() {
  return `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>
  </svg>`;
}
function moonIcon() {
  return `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
  </svg>`;
}

// ─────────────────────────────────────────────
// INISIALISASI
// ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initDarkMode();
  initLiveValidation();

  // Set ID & tanggal default
  const idEl = $('inputId');
  if (idEl && !idEl.value) idEl.value = genId();

  const tglEl = $('inputTanggalInput');
  if (tglEl && !tglEl.value) tglEl.value = todayISO();

  // Cek query param ?edit=ID
  const params = new URLSearchParams(window.location.search);
  const editParam = params.get('edit');
  if (editParam) loadTaskForEdit(editParam);

  // Submit form
  const form = $('taskForm');
  if (form) form.addEventListener('submit', handleSubmit);

  // Tombol batal edit
  const cancelBtn = $('btnCancel');
  if (cancelBtn) cancelBtn.addEventListener('click', resetForm);

  // Tombol reset manual
  const resetBtn = $('btnReset');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    if (confirm('Reset form? Data yang belum disimpan akan hilang.')) resetForm();
  });
});