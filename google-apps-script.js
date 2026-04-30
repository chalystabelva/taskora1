/**
 * ════════════════════════════════════════════════════════════
 *  Taskora — Google Apps Script Backend
 *  File: Code.gs (paste ke Google Apps Script Editor)
 * ════════════════════════════════════════════════════════════
 *
 *  CARA DEPLOY:
 *  1. Buka https://script.google.com
 *  2. Buat project baru → paste seluruh kode ini
 *  3. Klik "Deploy" → "New deployment"
 *  4. Type: Web App
 *     Execute as: Me
 *     Who has access: Anyone
 *  5. Klik Deploy → Salin URL Web App
 *  6. Tempel URL tersebut ke API_URL di file js/api.js
 *
 *  STRUKTUR SPREADSHEET (Sheet1):
 *  Kolom A  : ID
 *  Kolom B  : Tanggal Input
 *  Kolom C  : Mata Pelajaran
 *  Kolom D  : Judul
 *  Kolom E  : Deskripsi
 *  Kolom F  : Deadline
 *  Kolom G  : Prioritas
 *  Kolom H  : Status
 * ════════════════════════════════════════════════════════════
 */

// ── Nama sheet (sesuaikan jika berbeda) ──
var SHEET_NAME = 'Sheet1';

// ── Header kolom (urutan harus sama dengan spreadsheet) ──
var HEADERS = ['id', 'tanggalInput', 'mapel', 'judul', 'deskripsi', 'deadline', 'prioritas', 'status'];

// ─────────────────────────────────────────────
// HELPER: Ambil sheet aktif
// ─────────────────────────────────────────────
function getSheet() {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    // Buat sheet baru jika belum ada
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['ID', 'Tanggal Input', 'Mata Pelajaran', 'Judul',
                     'Deskripsi', 'Deadline', 'Prioritas', 'Status']);
  }
  return sheet;
}

// ─────────────────────────────────────────────
// HELPER: Konversi baris array → object
// ─────────────────────────────────────────────
function rowToObject(row) {
  var obj = {};
  HEADERS.forEach(function(key, i) {
    // Konversi Date object ke string ISO jika perlu
    var val = row[i];
    if (val instanceof Date) {
      val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    }
    obj[key] = val !== undefined && val !== null ? String(val) : '';
  });
  return obj;
}

// ─────────────────────────────────────────────
// HELPER: Response JSON dengan CORS header
// ─────────────────────────────────────────────
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─────────────────────────────────────────────
// doGet — Ambil semua tugas
// ─────────────────────────────────────────────
function doGet(e) {
  try {
    var sheet  = getSheet();
    var values = sheet.getDataRange().getValues();

    // Baris pertama adalah header, skip
    var tasks = [];
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      // Skip baris kosong
      if (!row[0] || String(row[0]).trim() === '') continue;
      tasks.push(rowToObject(row));
    }

    return jsonResponse(tasks);
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

// ─────────────────────────────────────────────
// doPost — Router: post / update / delete
// ─────────────────────────────────────────────
function doPost(e) {
  try {
    var body   = JSON.parse(e.postData.contents);
    var action = body.action;

    if (action === 'post')   return addTask(body.data);
    if (action === 'update') return editTask(body.id, body.data);
    if (action === 'delete') return removeTask(body.id);

    return jsonResponse({ error: 'Action tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

// ─────────────────────────────────────────────
// addTask — Tambah baris baru
// ─────────────────────────────────────────────
function addTask(data) {
  var sheet = getSheet();
  var row   = HEADERS.map(function(key) { return data[key] || ''; });
  sheet.appendRow(row);
  return jsonResponse({ success: true, message: 'Tugas berhasil ditambahkan.', id: data.id });
}

// ─────────────────────────────────────────────
// editTask — Update baris berdasarkan ID
// ─────────────────────────────────────────────
function editTask(id, data) {
  var sheet  = getSheet();
  var values = sheet.getDataRange().getValues();

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === String(id).trim()) {
      // Update setiap kolom
      HEADERS.forEach(function(key, colIdx) {
        if (data[key] !== undefined) {
          sheet.getRange(i + 1, colIdx + 1).setValue(data[key]);
        }
      });
      return jsonResponse({ success: true, message: 'Tugas berhasil diperbarui.', id: id });
    }
  }

  return jsonResponse({ success: false, message: 'Tugas dengan ID ' + id + ' tidak ditemukan.' });
}

// ─────────────────────────────────────────────
// removeTask — Hapus baris berdasarkan ID
// ─────────────────────────────────────────────
function removeTask(id) {
  var sheet  = getSheet();
  var values = sheet.getDataRange().getValues();

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === String(id).trim()) {
      sheet.deleteRow(i + 1);
      return jsonResponse({ success: true, message: 'Tugas berhasil dihapus.', id: id });
    }
  }

  return jsonResponse({ success: false, message: 'Tugas dengan ID ' + id + ' tidak ditemukan.' });
}

// ─────────────────────────────────────────────
// updateStatus — Shortcut update status saja
// (opsional, bisa dipanggil langsung dari editTask)
// ─────────────────────────────────────────────
function updateStatus(id, newStatus) {
  return editTask(id, { status: newStatus });
}