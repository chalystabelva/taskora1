/**
 * loadTasks.js — Taskora
 * ─────────────────────────────────────────────────────────────
 * Memuat tugas dari API, merender card, menghitung statistik,
 * menangani filter/search/sort, dark mode, dan confetti.
 * ─────────────────────────────────────────────────────────────
 */

// ─────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────
let allTasks      = [];       // semua tugas dari API
let filterStatus  = 'semua'; // 'semua' | 'Belum' | 'Selesai'
let searchQuery   = '';       // teks pencarian
let sortMode      = 'deadline'; // 'deadline' | 'prioritas' | 'terbaru'
let isDarkMode    = false;

// ─────────────────────────────────────────────
// UTILITAS
// ─────────────────────────────────────────────

/** Escape HTML untuk mencegah XSS */
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Format tanggal ISO → "Senin, 1 Jan 2025" */
function fmtTanggal(iso) {
  if (!iso) return '-';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
}

/** Hitung selisih hari dari hari ini */
function diffHari(iso) {
  if (!iso) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const target = new Date(iso + 'T00:00:00');
  return Math.round((target - today) / 86400000);
}

/** Label & class warna deadline */
function deadlineInfo(iso, status) {
  const diff = diffHari(iso);
  if (diff === null) return { label: '-', cls: 'dl-normal' };
  if (status === 'Selesai') return { label: fmtTanggal(iso), cls: 'dl-overdue' };
  if (diff < 0)  return { label: `${Math.abs(diff)} hari lalu`, cls: 'dl-overdue' };
  if (diff === 0) return { label: 'Hari ini!', cls: 'dl-today' };
  if (diff <= 2)  return { label: `${diff} hari lagi`, cls: 'dl-soon' };
  return { label: fmtTanggal(iso), cls: 'dl-normal' };
}

/** Class badge prioritas */
function badgePrioritas(p) {
  const map = { tinggi:'badge-tinggi', sedang:'badge-sedang', rendah:'badge-rendah' };
  return map[(p||'').toLowerCase()] ?? 'badge-sedang';
}

/** Class badge status */
function badgeStatus(s) {
  return s === 'Selesai' ? 'badge-selesai' : 'badge-belum';
}

/** Nilai numerik prioritas untuk sorting */
function nilaiPrioritas(p) {
  const map = { tinggi:1, sedang:2, rendah:3 };
  return map[(p||'').toLowerCase()] ?? 2;
}

/** Generate ID unik */
function genId() {
  return 'TSK-' + Date.now().toString(36).toUpperCase();
}

// ─────────────────────────────────────────────
// MOTIVASI HARIAN
// ─────────────────────────────────────────────
const motivasiList = [
  '🌟 Satu tugas selesai hari ini, satu langkah lebih dekat ke impianmu!',
  '💪 Kamu lebih kuat dari deadline-mu. Ayo mulai!',
  '🚀 Fokus 25 menit, istirahat 5 menit. Kamu bisa!',
  '📚 Belajar hari ini, sukses esok hari.',
  '✨ Jangan tunda sampai besok apa yang bisa dikerjakan sekarang.',
  '🎯 Satu per satu, semua tugas pasti selesai.',
  '🌈 Setiap tugas yang selesai adalah kemenangan kecilmu.',
  '⚡ Energimu hari ini menentukan hasilmu besok.',
  '🏆 Siswa terbaik bukan yang paling pintar, tapi yang paling konsisten.',
  '🌙 Kerja keras hari ini, tidur nyenyak malam ini.',
];

function tampilkanMotivasi() {
  const el = document.getElementById('motivasiText');
  if (!el) return;
  const idx = new Date().getDay() % motivasiList.length;
  el.textContent = motivasiList[idx];
}

// ─────────────────────────────────────────────
// STATISTIK DASHBOARD
// ─────────────────────────────────────────────

function updateStats() {
  const total    = allTasks.length;
  const selesai  = allTasks.filter(t => t.status === 'Selesai').length;
  const belum    = total - selesai;
  const hariIni  = allTasks.filter(t => diffHari(t.deadline) === 0 && t.status !== 'Selesai').length;
  const persen   = total > 0 ? Math.round((selesai / total) * 100) : 0;

  setText('statTotal',   total);
  setText('statBelum',   belum);
  setText('statSelesai', selesai);
  setText('statHariIni', hariIni);
  setText('statPersen',  persen + '%');

  // Progress bar
  const bar = document.getElementById('progressFill');
  if (bar) bar.style.width = persen + '%';

  // Confetti jika semua selesai
  if (total > 0 && selesai === total) {
    setTimeout(launchConfetti, 400);
  }
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ─────────────────────────────────────────────
// FILTER, SEARCH, SORT
// ─────────────────────────────────────────────

function getFilteredTasks() {
  let tasks = [...allTasks];

  // Filter status
  if (filterStatus !== 'semua') {
    tasks = tasks.filter(t => t.status === filterStatus);
  }

  // Search
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    tasks = tasks.filter(t =>
      (t.judul  || '').toLowerCase().includes(q) ||
      (t.mapel  || '').toLowerCase().includes(q) ||
      (t.deskripsi || '').toLowerCase().includes(q)
    );
  }

  // Sort
  if (sortMode === 'deadline') {
    tasks.sort((a, b) => {
      const da = a.deadline ? new Date(a.deadline) : new Date('9999-12-31');
      const db = b.deadline ? new Date(b.deadline) : new Date('9999-12-31');
      return da - db;
    });
  } else if (sortMode === 'prioritas') {
    tasks.sort((a, b) => nilaiPrioritas(a.prioritas) - nilaiPrioritas(b.prioritas));
  } else if (sortMode === 'terbaru') {
    tasks.sort((a, b) => {
      const da = a.tanggalInput ? new Date(a.tanggalInput) : new Date(0);
      const db = b.tanggalInput ? new Date(b.tanggalInput) : new Date(0);
      return db - da;
    });
  }

  return tasks;
}

// ─────────────────────────────────────────────
// RENDER SATU CARD TUGAS
// ─────────────────────────────────────────────

function createTaskCard(t) {
  const card = document.createElement('div');
  // Pakai class task-card dari index.html baru
  card.className = 'task-card card-anim p-5 flex flex-col gap-3';
  card.dataset.id = esc(t.id);

  const dl    = deadlineInfo(t.deadline, t.status);
  const bPrio = badgePrioritas(t.prioritas);
  const bStat = badgeStatus(t.status);
  const done  = t.status === 'Selesai';

  // Emoji ikon per mapel
  const mapelEmoji = { matematika:'🔢', fisika:'⚛️', kimia:'🧪', biologi:'🌿', bahasa:'📝',
    sejarah:'📜', geografi:'🌍', ekonomi:'💹', seni:'🎨', olahraga:'⚽' };
  const emojiKey = Object.keys(mapelEmoji).find(k => (t.mapel||'').toLowerCase().includes(k));
  const emoji = mapelEmoji[emojiKey] || '📖';

  card.innerHTML = `
    <!-- Gambar / ikon area -->
    <div class="card-img h-28 w-full mb-1">
      <span style="font-size:3rem;">${emoji}</span>
    </div>

    <!-- Mapel + badge prioritas -->
    <div class="flex items-center gap-2 flex-wrap">
      <span class="badge-mapel">${emoji} ${esc(t.mapel)}</span>
      <span class="badge ${bPrio}">${esc(t.prioritas)}</span>
      <span class="badge ${bStat}">${done ? '✅' : '⏳'} ${esc(t.status)}</span>
    </div>

    <!-- Judul -->
    <h3 class="font-bold text-sm leading-snug ${done ? 'line-through text-slate-400' : ''}"
        style="${done ? '' : 'color:var(--dark);'}">
      ${esc(t.judul)}
    </h3>

    <!-- Deskripsi -->
    ${t.deskripsi
      ? `<p class="text-xs text-slate-500 leading-relaxed line-clamp-2">${esc(t.deskripsi)}</p>`
      : ''}

    <!-- Deadline -->
    <div class="flex items-center gap-1.5 text-xs ${dl.cls}">
      <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <rect x="3" y="4" width="18" height="18" rx="2"/>
        <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
        <line x1="3" y1="10" x2="21" y2="10"/>
      </svg>
      <span>Deadline: ${dl.label}</span>
    </div>

    <!-- Tombol aksi -->
    <div class="flex gap-2 mt-auto pt-1 flex-wrap">
      <button class="btn-action btn-toggle-status flex-1 ${done ? 'btn-undo' : 'btn-selesai'}"
              data-id="${esc(t.id)}" data-status="${esc(t.status)}">
        ${done ? '↩ Belum' : '✓ Selesai'}
      </button>
      <a href="admin.html?edit=${esc(t.id)}"
         class="btn-action btn-edit flex-1 text-center no-underline">✏️ Edit</a>
      <button class="btn-action btn-hapus btn-delete"
              data-id="${esc(t.id)}" data-judul="${esc(t.judul)}">🗑️</button>
    </div>
  `;

  return card;
}

// ─────────────────────────────────────────────
// RENDER GRID TUGAS
// ─────────────────────────────────────────────

function renderTasks() {
  const grid    = document.getElementById('taskGrid');
  const emptyEl = document.getElementById('emptyState');
  if (!grid) return;

  const tasks = getFilteredTasks();

  if (tasks.length === 0) {
    grid.innerHTML = '';
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');

  grid.innerHTML = '';
  tasks.forEach(t => grid.appendChild(createTaskCard(t)));
}

// ─────────────────────────────────────────────
// AKSI CARD: TOGGLE STATUS & HAPUS
// ─────────────────────────────────────────────

async function handleToggleStatus(id, currentStatus) {
  const newStatus = currentStatus === 'Selesai' ? 'Belum' : 'Selesai';
  const task = allTasks.find(t => t.id === id);
  if (!task) return;

  // Optimistic update
  task.status = newStatus;
  renderTasks();
  updateStats();

  try {
    await updateTask(id, { status: newStatus });
    showToast(`Tugas ditandai "${newStatus}"!`, newStatus === 'Selesai' ? 'success' : 'info');
  } catch (err) {
    // Rollback
    task.status = currentStatus;
    renderTasks();
    updateStats();
    showToast('Gagal update status. Coba lagi.', 'error');
  }
}

async function handleDelete(id, judul) {
  if (!confirm(`Hapus tugas "${judul}"?\nTindakan ini tidak bisa dibatalkan.`)) return;

  const idx = allTasks.findIndex(t => t.id === id);
  if (idx === -1) return;

  const removed = allTasks.splice(idx, 1)[0];
  renderTasks();
  updateStats();

  try {
    await deleteTask(id);
    showToast('Tugas berhasil dihapus.', 'info');
  } catch (err) {
    // Rollback
    allTasks.splice(idx, 0, removed);
    renderTasks();
    updateStats();
    showToast('Gagal menghapus tugas. Coba lagi.', 'error');
  }
}

// Delegasi event klik di grid
function initGridEvents() {
  const grid = document.getElementById('taskGrid');
  if (!grid) return;

  grid.addEventListener('click', async (e) => {
    const btnToggle = e.target.closest('.btn-toggle-status');
    const btnDelete = e.target.closest('.btn-delete');

    if (btnToggle) {
      await handleToggleStatus(btnToggle.dataset.id, btnToggle.dataset.status);
    } else if (btnDelete) {
      await handleDelete(btnDelete.dataset.id, btnDelete.dataset.judul);
    }
  });
}

// ─────────────────────────────────────────────
// LOAD DATA DARI API
// ─────────────────────────────────────────────

async function loadTasks() {
  const loadingEl = document.getElementById('loadingState');
  const errorEl   = document.getElementById('errorState');
  const grid      = document.getElementById('taskGrid');

  if (loadingEl) loadingEl.classList.remove('hidden');
  if (errorEl)   errorEl.classList.add('hidden');
  if (grid)      grid.innerHTML = '';

  try {
    allTasks = await getTasks(); // dari api.js
    updateStats();
    renderTasks();
  } catch (err) {
    console.error('loadTasks error:', err);
    if (errorEl) {
      const msgEl = errorEl.querySelector('#errorMsg');
      if (msgEl) msgEl.textContent = `Gagal memuat tugas: ${err.message}`;
      errorEl.classList.remove('hidden');
    }
  } finally {
    if (loadingEl) loadingEl.classList.add('hidden');
  }
}

// ─────────────────────────────────────────────
// TOAST NOTIFICATION
// ─────────────────────────────────────────────

function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const colors = {
    success: 'bg-green-500',
    error:   'bg-red-500',
    info:    'bg-blue-500',
    warning: 'bg-yellow-500',
  };
  const icons = {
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
// CONFETTI
// ─────────────────────────────────────────────

function launchConfetti() {
  const canvas = document.getElementById('confettiCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;

  const pieces = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * -canvas.height,
    w: Math.random() * 10 + 5,
    h: Math.random() * 6 + 3,
    color: ['#60a5fa','#818cf8','#c4b5fd','#fbbf24','#34d399','#f472b6'][Math.floor(Math.random()*6)],
    rot: Math.random() * 360,
    vx: (Math.random() - 0.5) * 3,
    vy: Math.random() * 4 + 2,
    vr: (Math.random() - 0.5) * 6,
  }));

  let frame = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
      p.x  += p.vx;
      p.y  += p.vy;
      p.rot += p.vr;
    });
    frame++;
    if (frame < 180) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  draw();
  showToast('🎉 Semua tugas selesai! Luar biasa!', 'success');
}

// ─────────────────────────────────────────────
// DARK MODE
// ─────────────────────────────────────────────

function initDarkMode() {
  const btn   = document.getElementById('darkToggle');
  const saved = localStorage.getItem('taskora_dark');
  if (saved === 'true') applyDark(true);

  if (btn) {
    btn.addEventListener('click', () => applyDark(!isDarkMode));
  }
}

function applyDark(on) {
  isDarkMode = on;
  document.body.classList.toggle('dark', on);
  localStorage.setItem('taskora_dark', on);

  const btn = document.getElementById('darkToggle');
  if (btn) {
    btn.innerHTML = on
      ? `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
           <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>
         </svg>`
      : `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
           <path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
         </svg>`;
  }
}

// ─────────────────────────────────────────────
// INISIALISASI
// ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  tampilkanMotivasi();
  initDarkMode();
  initGridEvents();

  // Filter status
  document.querySelectorAll('[data-filter-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      filterStatus = btn.dataset.filterStatus;
      // Update active style
      document.querySelectorAll('[data-filter-status]').forEach(b => {
        const active = b.dataset.filterStatus === filterStatus;
        b.classList.toggle('bg-blue-500',   active);
        b.classList.toggle('text-white',    active);
        b.classList.toggle('shadow-md',     active);
        b.classList.toggle('bg-white',      !active);
        b.classList.toggle('text-slate-600',!active);
      });
      renderTasks();
    });
  });

  // Search
  const searchEl = document.getElementById('searchInput');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderTasks();
    });
  }

  // Sort
  const sortEl = document.getElementById('sortSelect');
  if (sortEl) {
    sortEl.addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderTasks();
    });
  }

  // Refresh
  const btnRefresh = document.getElementById('btnRefresh');
  if (btnRefresh) btnRefresh.addEventListener('click', loadTasks);

  // Muat data
  loadTasks();
});