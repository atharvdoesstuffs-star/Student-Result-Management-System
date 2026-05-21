const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'English', 'Comp. Sci'];
const STORAGE_KEY = 'student_result_management_students';
let students = [];
let editRoll = null;
let editYear = null;
const YEAR_OPTIONS = [1, 2, 3, 4];
const markInputs = ['m1', 'm2', 'm3', 'm4', 'm5'];

function yearLabel(year) {
  const y = Number(year);
  if (y === 1) return '1st Year';
  if (y === 2) return '2nd Year';
  if (y === 3) return '3rd Year';
  if (y === 4) return '4th Year';
  return 'Unknown Year';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rollKey(roll) {
  return String(roll || '').trim().toLowerCase();
}

function findStudentByRoll(roll) {
  const key = rollKey(roll);
  return students.find(s => rollKey(s.roll) === key) || null;
}

function findStudentIndex(roll) {
  const key = rollKey(roll);
  return students.findIndex(s => rollKey(s.roll) === key);
}

function getYearKeys(student) {
  if (!student?.years) return [];
  return Object.keys(student.years).map(Number).filter(y => YEAR_OPTIONS.includes(y)).sort((a, b) => a - b);
}

function getYearResult(student, year) {
  return student?.years?.[Number(year)] || null;
}

function buildYearRecord(marks) {
  const { total, avg, grade, passed } = calcResult(marks);
  return { marks, total, avg, grade, passed };
}

function migrateFlatRecords(flat) {
  const map = new Map();
  flat.forEach(rec => {
    if (!rec || typeof rec !== 'object') return;
    const roll = String(rec.roll || '').trim();
    if (!roll) return;
    const key = rollKey(roll);
    const year = YEAR_OPTIONS.includes(Number(rec.year)) ? Number(rec.year) : 1;
    const marks = Array.isArray(rec.marks) ? rec.marks : [];
    if (marks.length !== 5) return;

    const yearRecord = rec.total != null
      ? { marks: rec.marks, total: rec.total, avg: rec.avg, grade: rec.grade, passed: rec.passed }
      : buildYearRecord(marks);

    if (!map.has(key)) {
      map.set(key, { roll, name: rec.name || roll, years: {} });
    }
    const student = map.get(key);
    if (rec.name) student.name = rec.name;
    student.years[year] = yearRecord;
  });
  return Array.from(map.values());
}

function normalizeStudents(data) {
  if (!Array.isArray(data) || data.length === 0) return [];
  if (data[0].years && typeof data[0].years === 'object') {
    return data.map(s => ({
      roll: String(s.roll || '').trim(),
      name: s.name || s.roll,
      years: s.years || {}
    })).filter(s => s.roll);
  }
  return migrateFlatRecords(data);
}

// ── Navigation ──────────────────────────────────────────────────────────────
function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('sec-' + id).classList.add('active');
  const activeBtn = document.querySelector('.tab-btn[data-tab="' + id + '"]');
  if (activeBtn) activeBtn.classList.add('active');
  if (id === 'all') renderTable();
  if (id === 'analytics') renderAnalytics();
}

// ── Calculation helpers ──────────────────────────────────────────────────────
function calcGrade(avg) {
  if (avg >= 90) return 'A+';
  if (avg >= 80) return 'A';
  if (avg >= 70) return 'B+';
  if (avg >= 60) return 'B';
  if (avg >= 50) return 'C';
  if (avg >= 40) return 'D';
  return 'F';
}

function calcResult(marks) {
  const total = marks.reduce((a, b) => a + b, 0);
  const avg = parseFloat((total / marks.length).toFixed(1));
  const grade = calcGrade(avg);
  const passed = marks.every(m => m >= 35);
  return { total, avg, grade, passed };
}

function updatePreview() {
  document.getElementById('result-preview').classList.remove('show');
}

// ── Form Validation ──────────────────────────────────────────────────────────
function validateForm() {
  let valid = true;

  const name = document.getElementById('inp-name').value.trim();
  const roll = document.getElementById('inp-roll').value.trim();
  const year = parseInt(document.getElementById('sel-year')?.value, 10);

  setErr('err-name', !name);
  setErr('err-roll', !roll);
  setErr('err-dup', false);

  if (!name || !roll) valid = false;
  if (isNaN(year) || !YEAR_OPTIONS.includes(year)) valid = false;

  const existing = findStudentByRoll(roll);
  const editingSame = editRoll && rollKey(editRoll) === rollKey(roll) && editYear === year;
  if (existing && getYearResult(existing, year) && !editingSame) {
    setErr('err-dup', true);
    setErr('err-roll', false);
    valid = false;
  }

  markInputs.forEach((id, i) => {
    const val = parseFloat(document.getElementById(id).value);
    const bad = isNaN(val) || val < 0 || val > 100;
    setErr('err-m' + (i + 1), bad);
    if (bad) valid = false;
  });

  return valid;
}

function setErr(id, show) {
  const el = document.getElementById(id);
  if (el) el.style.display = show ? 'block' : 'none';
}

// ── Add / Update Student ─────────────────────────────────────────────────────
function addStudent() {
  if (!validateForm()) return;

  const name = document.getElementById('inp-name').value.trim();
  const roll = document.getElementById('inp-roll').value.trim();
  const year = parseInt(document.getElementById('sel-year').value, 10);
  const marks = markInputs.map(id => parseFloat(document.getElementById(id).value));
  const yearRecord = buildYearRecord(marks);

  const idx = findStudentIndex(roll);
  if (idx >= 0) {
    students[idx].name = name;
    students[idx].years[year] = yearRecord;
    showToast(
      editRoll ? 'Updated ' + yearLabel(year) + ' result for "' + name + '"' : 'Added ' + yearLabel(year) + ' result for "' + name + '"',
      'success'
    );
  } else {
    students.push({ roll, name, years: { [year]: yearRecord } });
    showToast('Student "' + name + '" added successfully!', 'success');
  }

  saveStudents();
  clearForm();
}

function clearForm() {
  document.getElementById('inp-name').value = '';
  document.getElementById('inp-roll').value = '';
  document.getElementById('sel-year').value = '1';
  markInputs.forEach(id => document.getElementById(id).value = '');
  document.getElementById('result-preview').classList.remove('show');
  ['err-name', 'err-roll', 'err-dup', 'err-m1', 'err-m2', 'err-m3', 'err-m4', 'err-m5'].forEach(id => setErr(id, false));
  editRoll = null;
  editYear = null;
  document.getElementById('add-update-btn').textContent = 'Add Student →';
}

// ── Search ───────────────────────────────────────────────────────────────────
function searchStudent() {
  const query = document.getElementById('search-input').value.trim();
  const student = findStudentByRoll(query);

  document.getElementById('search-result').classList.remove('show');
  document.getElementById('search-not-found').style.display = 'none';
  hideStudentAnalysisPanel('student-analysis-panel-search');

  if (!query) return;

  if (!student) {
    document.getElementById('search-not-found').style.display = 'block';
    return;
  }

  const years = getYearKeys(student);
  const latestYear = years[years.length - 1];
  const latest = getYearResult(student, latestYear);

  document.getElementById('sr-avatar').textContent = student.name.charAt(0).toUpperCase();
  document.getElementById('sr-name').textContent = student.name;
  document.getElementById('sr-roll').textContent = 'Roll No: ' + student.roll + ' · ' + years.map(y => yearLabel(y)).join(', ');

  latest.marks.forEach((m, i) => {
    document.getElementById('sr-m' + (i + 1)).textContent = m;
  });

  document.getElementById('sr-total').textContent = latest.total;
  document.getElementById('sr-avg').textContent = latest.avg;
  document.getElementById('sr-grade').textContent = latest.grade;

  const badge = document.getElementById('sr-status-badge');
  badge.textContent = latest.passed ? '✓ PASS (' + yearLabel(latestYear) + ')' : '✗ FAIL (' + yearLabel(latestYear) + ')';
  badge.className = 'badge ' + (latest.passed ? 'badge-pass' : 'badge-fail');

  document.getElementById('search-result').classList.add('show');
  renderStudentAnalysis(student.roll, 'student-analysis-panel-search');
}

document.getElementById('search-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') searchStudent();
});

// ── Student-wise analysis ────────────────────────────────────────────────────
function hideStudentAnalysisPanel(panelId) {
  const panel = document.getElementById(panelId);
  if (panel) {
    panel.style.display = 'none';
    panel.innerHTML = '';
  }
}

function openStudentAnalysis(roll) {
  showSection('analytics');
  const input = document.getElementById('analytics-student-roll');
  if (input) input.value = roll;
  renderStudentAnalysis(roll, 'student-analysis-panel-analytics');
  document.getElementById('student-analysis-panel-analytics')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function lookupStudentAnalysis() {
  const roll = document.getElementById('analytics-student-roll')?.value.trim();
  if (!roll) return;
  const student = findStudentByRoll(roll);
  if (!student) {
    showToast('No student found with roll ' + roll, 'error-toast');
    hideStudentAnalysisPanel('student-analysis-panel-analytics');
    return;
  }
  renderStudentAnalysis(roll, 'student-analysis-panel-analytics');
}

function renderStudentAnalysis(roll, panelId) {
  const panel = document.getElementById(panelId);
  const student = findStudentByRoll(roll);
  if (!panel || !student) return;

  const years = getYearKeys(student);
  if (years.length === 0) {
    panel.style.display = 'none';
    return;
  }

  const avgs = YEAR_OPTIONS.map(y => {
    const r = getYearResult(student, y);
    return r ? r.avg : null;
  });

  const first = avgs.find(v => v != null);
  const last = [...avgs].reverse().find(v => v != null);
  const overallGrowth = first != null && last != null && years.length > 1 ? last - first : null;

  const yearRows = years.map(y => {
    const r = getYearResult(student, y);
    const prev = getYearResult(student, y - 1);
    const delta = prev && r ? r.avg - prev.avg : null;
    return `
      <tr>
        <td>${yearLabel(y)}</td>
        ${r.marks.map(m => `<td style="color:${m < 35 ? 'var(--fail)' : 'var(--text)'}">${m}</td>`).join('')}
        <td style="color:var(--accent)">${r.total}</td>
        <td style="color:var(--accent2)">${r.avg}</td>
        <td><span class="badge badge-grade">${r.grade}</span></td>
        <td><span class="badge ${r.passed ? 'badge-pass' : 'badge-fail'}">${r.passed ? '✓ Pass' : '✗ Fail'}</span></td>
        <td>${delta === null ? '—' : (delta >= 0 ? '+' : '') + delta.toFixed(1)}</td>
        <td>
          <button class="btn btn-secondary" style="font-size:0.7rem;padding:0.35rem 0.6rem" onclick='editStudentYear(${JSON.stringify(student.roll)},${y})'>Edit</button>
        </td>
      </tr>`;
  }).join('');

  panel.innerHTML = `
    <div class="student-analysis-card">
      <div class="student-analysis-header">
        <div class="sr-avatar">${escapeHtml(student.name.charAt(0).toUpperCase())}</div>
        <div>
          <div class="sr-name">${escapeHtml(student.name)}</div>
          <div class="sr-roll">Roll: ${escapeHtml(student.roll)} · ${years.length} year${years.length !== 1 ? 's' : ''} on record</div>
        </div>
        <div style="margin-left:auto;text-align:right">
          <div class="mini-stat-label">Overall growth (1st → latest)</div>
          <div class="mini-stat-val" style="font-size:1.2rem">${overallGrowth === null ? '—' : (overallGrowth >= 0 ? '+' : '') + overallGrowth.toFixed(1)}</div>
        </div>
      </div>

      <div class="analytics-stats-grid student-analysis-mini-stats">
        ${years.map(y => {
          const r = getYearResult(student, y);
          return `
            <div class="mini-stat">
              <div>
                <div class="mini-stat-label">${yearLabel(y)}</div>
                <div class="mini-stat-val">${r.avg}</div>
                <div style="font-size:0.65rem;color:var(--muted);margin-top:2px">${r.grade} · ${r.passed ? 'Pass' : 'Fail'}</div>
              </div>
            </div>`;
        }).join('')}
      </div>

      <div class="chart-card" style="margin-top:1rem">
        <div class="chart-title">Performance across college years</div>
        <canvas id="chart-student-${panelId}" class="chart-canvas chart-canvas-student" height="220"></canvas>
        <div class="chart-subtitle">Average marks per session year for this student</div>
      </div>

      <div style="overflow-x:auto;margin-top:1rem">
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Maths</th><th>Physics</th><th>Chem</th><th>English</th><th>CS</th>
              <th>Total</th><th>Avg</th><th>Grade</th><th>Status</th>
              <th>Δ vs prev</th><th>Action</th>
            </tr>
          </thead>
          <tbody>${yearRows}</tbody>
        </table>
      </div>
    </div>`;

  panel.style.display = 'block';

  setTimeout(() => {
    const canvas = document.getElementById('chart-student-' + panelId);
    if (canvas) {
      drawBarComparison(canvas, avgs, {
        min: 0,
        max: 100,
        color: 'rgba(247,201,106,0.95)',
        labels: YEAR_OPTIONS.map(String),
        valueFormatter: v => v.toFixed(1)
      });
    }
  }, 0);
}

// ── Render Table ─────────────────────────────────────────────────────────────
function renderTable() {
  const count = students.length;
  document.getElementById('student-count').textContent = count + ' unique student' + (count !== 1 ? 's' : '');

  if (count === 0) {
    document.getElementById('table-container').innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <p>No students added yet. Go to <strong>Add Student</strong> to get started.</p>
      </div>`;
    document.getElementById('class-stats').style.display = 'none';
    return;
  }

  let totalRecords = 0;
  let passRecords = 0;
  let sumAvg = 0;
  students.forEach(s => {
    getYearKeys(s).forEach(y => {
      const r = getYearResult(s, y);
      totalRecords++;
      sumAvg += r.avg;
      if (r.passed) passRecords++;
    });
  });

  document.getElementById('stat-total').textContent = count;
  document.getElementById('stat-pass').textContent = passRecords + ' / ' + (totalRecords - passRecords) + ' results';
  document.getElementById('stat-avg').textContent = totalRecords ? (sumAvg / totalRecords).toFixed(1) : '—';
  document.getElementById('class-stats').style.display = 'grid';

  const rows = students.map(s => {
    const years = getYearKeys(s);
    const latestYear = years[years.length - 1];
    const latest = getYearResult(s, latestYear);
    const yearBadges = years.map(y => `<span class="badge badge-year">${yearLabel(y)}</span>`).join(' ');
    return `
    <tr>
      <td class="roll-cell">${escapeHtml(s.roll)}</td>
      <td class="name-cell name-link" onclick='openStudentAnalysis(${JSON.stringify(s.roll)})' title="View year-wise analysis">${escapeHtml(s.name)}</td>
      <td>${yearBadges}</td>
      <td style="color:var(--accent2)">${latest.avg}</td>
      <td><span class="badge badge-grade">${latest.grade}</span></td>
      <td>
        <button class="btn btn-secondary" onclick='openStudentAnalysis(${JSON.stringify(s.roll)})'>Analyze</button>
        <button class="btn btn-secondary" onclick='editStudentYear(${JSON.stringify(s.roll)},${latestYear})'>Edit</button>
        <button class="btn btn-danger" onclick='deleteStudent(${JSON.stringify(s.roll)})'>Remove</button>
      </td>
    </tr>`;
  }).join('');

  document.getElementById('table-container').innerHTML = `
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>Roll No</th>
            <th>Name</th>
            <th>Years</th>
            <th>Latest Avg</th>
            <th>Latest Grade</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function deleteStudent(roll) {
  const idx = findStudentIndex(roll);
  if (idx < 0) return;
  const name = students[idx].name;
  if (editRoll && rollKey(editRoll) === rollKey(roll)) clearForm();
  students.splice(idx, 1);
  saveStudents();
  renderTable();
  showToast('Removed ' + name, 'error-toast');
}

function editStudentYear(roll, year) {
  const student = findStudentByRoll(roll);
  const rec = getYearResult(student, year);
  if (!student || !rec) return;

  editRoll = student.roll;
  editYear = Number(year);
  document.getElementById('inp-name').value = student.name;
  document.getElementById('inp-roll').value = student.roll;
  document.getElementById('sel-year').value = String(year);
  markInputs.forEach((id, i) => {
    document.getElementById(id).value = rec.marks[i];
  });
  ['err-name', 'err-roll', 'err-dup', 'err-m1', 'err-m2', 'err-m3', 'err-m4', 'err-m5'].forEach(id => setErr(id, false));
  document.getElementById('add-update-btn').textContent = 'Update ' + yearLabel(year) + ' →';
  document.getElementById('result-preview').classList.remove('show');
  showSection('add');
}

// ── Toast & Storage ──────────────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show ' + type;
  setTimeout(() => { t.className = ''; }, 2800);
}

function saveStudents() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
}

function loadStudents() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      students = [];
      return;
    }
    const parsed = JSON.parse(saved);
    students = normalizeStudents(parsed);
    saveStudents();
  } catch (e) {
    students = [];
    showToast('Could not load saved data', 'error-toast');
  }
}

loadStudents();

// ── Analytics (class-wide) ───────────────────────────────────────────────────
function getYearMetrics(year) {
  const y = Number(year);
  let count = 0;
  let sumAvg = 0;
  let passed = 0;

  students.forEach(s => {
    const rec = getYearResult(s, y);
    if (!rec) return;
    count++;
    sumAvg += rec.avg;
    if (rec.passed) passed++;
  });

  if (count === 0) return { count: 0, avg: null, passRate: null };
  return {
    count,
    avg: parseFloat((sumAvg / count).toFixed(1)),
    passRate: passed / count
  };
}

function formatMaybe(num, digits = 1) {
  if (num === null || typeof num === 'undefined' || isNaN(num)) return '—';
  return Number(num).toFixed(digits);
}

function formatPercent(p) {
  if (p === null || typeof p === 'undefined' || isNaN(p)) return '—';
  return (p * 100).toFixed(1) + '%';
}

function resizeCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height || canvas.height || 260);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function drawAxes(ctx, x, y, w, h, { min, max, ticks = 4, tickColor = 'rgba(136,136,153,0.9)' }) {
  ctx.strokeStyle = 'rgba(42,42,58,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.stroke();

  ctx.font = '12px DM Mono, monospace';
  ctx.fillStyle = tickColor;

  for (let i = 0; i <= ticks; i++) {
    const t = i / ticks;
    const val = max - (max - min) * t;
    const yy = y + h * t;
    ctx.strokeStyle = 'rgba(42,42,58,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + w, yy);
    ctx.stroke();
    ctx.fillText(String(Math.round(val)), x - 8, yy + 4);
  }
}

function drawBarComparison(canvas, values, { min = 0, max = 100, color = 'rgba(124,106,247,0.95)', labels, valueFormatter }) {
  if (!canvas) return;
  const { ctx, width, height } = resizeCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const padL = 52;
  const padR = 18;
  const padT = 18;
  const padB = 40;
  const plotX = padL;
  const plotY = padT;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  drawAxes(ctx, plotX, plotY, plotW, plotH, { min, max, ticks: 4 });

  const n = values.length;
  const slot = plotW / n;
  const barW = slot * 0.55;
  const gap = slot - barW;

  ctx.textAlign = 'center';
  ctx.font = '12px DM Mono, monospace';

  values.forEach((v, i) => {
    const cx = plotX + gap / 2 + i * slot + barW / 2;

    if (v === null || typeof v === 'undefined' || isNaN(v)) {
      ctx.strokeStyle = 'rgba(136,136,153,0.45)';
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(cx - barW / 2, plotY, barW, plotH);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(136,136,153,0.9)';
      ctx.fillText(labels[i], cx, plotY + plotH + 26);
      return;
    }

    const topY = plotY + plotH * (1 - (v - min) / (max - min));
    const barH = plotY + plotH - topY;
    const grad = ctx.createLinearGradient(0, topY, 0, plotY + plotH);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(106,247,201,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - barW / 2, topY, barW, barH);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.strokeRect(cx - barW / 2, topY, barW, barH);

    ctx.fillStyle = 'rgba(136,136,153,0.95)';
    ctx.fillText(labels[i], cx, plotY + plotH + 26);

    ctx.fillStyle = 'rgba(232,232,240,0.95)';
    const valText = valueFormatter ? valueFormatter(v) : String(v);
    ctx.fillText(valText, cx, topY - 8);
  });
}

function drawImprovement(canvas, deltas) {
  if (!canvas) return;
  const { ctx, width, height } = resizeCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const padL = 52;
  const padR = 18;
  const padT = 18;
  const padB = 40;
  const plotX = padL;
  const plotY = padT;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const valid = deltas.filter(d => typeof d === 'number' && !isNaN(d));
  if (valid.length === 0) {
    ctx.fillStyle = 'rgba(136,136,153,0.9)';
    ctx.font = '14px DM Mono, monospace';
    ctx.fillText('Add data for at least 2 years to see improvement.', 20, height / 2);
    return;
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const buffer = Math.max(3, Math.round((max - min) * 0.15));
  const yMin = Math.min(0, min - buffer);
  const yMax = Math.max(0, max + buffer);

  drawAxes(ctx, plotX, plotY, plotW, plotH, { min: yMin, max: yMax, ticks: 5 });

  const n = deltas.length;
  const slot = plotW / n;
  const barW = slot * 0.62;
  const gap = slot - barW;

  const zeroY = plotY + plotH * (1 - (0 - yMin) / (yMax - yMin));
  ctx.strokeStyle = 'rgba(247,201,106,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plotX, zeroY);
  ctx.lineTo(plotX + plotW, zeroY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '12px DM Mono, monospace';

  deltas.forEach((d, i) => {
    const cx = plotX + gap / 2 + i * slot + barW / 2;

    if (d === null || typeof d === 'undefined' || isNaN(d)) {
      ctx.strokeStyle = 'rgba(136,136,153,0.45)';
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(cx - barW / 2, plotY, barW, plotH);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(136,136,153,0.95)';
      ctx.fillText('—', cx, plotY + plotH + 26);
      return;
    }

    const positive = d >= 0;
    const valueY = plotY + plotH * (1 - (d - yMin) / (yMax - yMin));
    const barTop = positive ? valueY : zeroY;
    const barBottom = positive ? zeroY : valueY;
    const barH = Math.abs(barBottom - barTop);

    const grad = ctx.createLinearGradient(0, barTop, 0, barBottom);
    if (positive) {
      grad.addColorStop(0, 'rgba(106,247,201,0.95)');
      grad.addColorStop(1, 'rgba(124,106,247,0.55)');
    } else {
      grad.addColorStop(0, 'rgba(247,106,106,0.95)');
      grad.addColorStop(1, 'rgba(124,106,247,0.35)');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(cx - barW / 2, barTop, barW, barH);

    ctx.fillStyle = 'rgba(136,136,153,0.95)';
    const axisLabel = i === 0 ? '2-1' : i === 1 ? '3-2' : '4-3';
    ctx.fillText(axisLabel, cx, plotY + plotH + 26);

    ctx.fillStyle = 'rgba(232,232,240,0.95)';
    ctx.fillText((positive ? '+' : '') + d.toFixed(1), cx, positive ? barTop - 8 : barBottom + 14);
  });
}

function renderAnalytics() {
  const focusYear = parseInt(document.getElementById('sel-analytics-year').value, 10);
  const comparisonContainer = document.getElementById('analytics-comparison-table-container');

  const yearMetrics = YEAR_OPTIONS.map(y => ({ y, ...getYearMetrics(y) }));
  const anyData = yearMetrics.some(m => m.count > 0);

  if (!anyData) {
    document.getElementById('analytics-stats').innerHTML = '';
    document.getElementById('analytics-count-badge').textContent = '0 unique students';
    comparisonContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <p>No analytics data yet. Add students first.</p>
      </div>`;
    return;
  }

  const uniqueStudents = students.length;
  document.getElementById('analytics-count-badge').textContent = uniqueStudents + ' unique student' + (uniqueStudents !== 1 ? 's' : '');

  const focus = yearMetrics.find(m => m.y === focusYear) || yearMetrics[0];
  const prev = yearMetrics.find(m => m.y === focusYear - 1);
  const improvement = prev && focus.avg !== null && prev.avg !== null ? focus.avg - prev.avg : null;

  document.getElementById('analytics-stats').innerHTML = `
    <div class="mini-stat">
      <div class="mini-stat-icon" style="background:rgba(124,106,247,0.12);color:var(--accent)">👥</div>
      <div>
        <div class="mini-stat-label">Students with ${yearLabel(focusYear)} data</div>
        <div class="mini-stat-val">${focus.count}</div>
      </div>
    </div>
    <div class="mini-stat">
      <div class="mini-stat-icon" style="background:rgba(106,247,201,0.12);color:var(--pass)">⌀</div>
      <div>
        <div class="mini-stat-label">Average (${yearLabel(focusYear)})</div>
        <div class="mini-stat-val">${focus.avg === null ? '—' : focus.avg.toFixed(1)}</div>
      </div>
    </div>
    <div class="mini-stat">
      <div class="mini-stat-icon" style="background:rgba(247,201,106,0.12);color:var(--accent2)">✓</div>
      <div>
        <div class="mini-stat-label">Pass Rate (${yearLabel(focusYear)})</div>
        <div class="mini-stat-val">${formatPercent(focus.passRate)}</div>
      </div>
    </div>
    <div class="mini-stat">
      <div class="mini-stat-icon" style="background:rgba(124,106,247,0.12);color:var(--accent3)">Δ</div>
      <div>
        <div class="mini-stat-label">Class avg change vs previous</div>
        <div class="mini-stat-val">${improvement === null ? '—' : (improvement >= 0 ? '+' : '') + improvement.toFixed(1)}</div>
      </div>
    </div>`;

  const avgValues = yearMetrics.map(m => m.avg);
  const passValues = yearMetrics.map(m => (m.passRate === null ? null : +(m.passRate * 100).toFixed(1)));
  const yearShortLabels = YEAR_OPTIONS.map(String);

  setTimeout(() => {
    drawBarComparison(document.getElementById('chart-avg'), avgValues, {
      min: 0, max: 100, color: 'rgba(124,106,247,0.95)',
      labels: yearShortLabels, valueFormatter: v => v.toFixed(1)
    });
    drawBarComparison(document.getElementById('chart-pass'), passValues, {
      min: 0, max: 100, color: 'rgba(106,247,201,0.95)',
      labels: yearShortLabels, valueFormatter: v => v.toFixed(1) + '%'
    });
    const deltas = [
      yearMetrics[1].avg != null && yearMetrics[0].avg != null ? yearMetrics[1].avg - yearMetrics[0].avg : null,
      yearMetrics[2].avg != null && yearMetrics[1].avg != null ? yearMetrics[2].avg - yearMetrics[1].avg : null,
      yearMetrics[3].avg != null && yearMetrics[2].avg != null ? yearMetrics[3].avg - yearMetrics[2].avg : null
    ];
    drawImprovement(document.getElementById('chart-improvement'), deltas);
  }, 0);

  comparisonContainer.innerHTML = `
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            ${YEAR_OPTIONS.map(y => `<th>${y} Year</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Students (unique per year)</td>
            ${yearMetrics.map(m => `<td>${formatMaybe(m.count, 0)}</td>`).join('')}
          </tr>
          <tr>
            <td>Average (out of 100)</td>
            ${yearMetrics.map(m => `<td>${formatMaybe(m.avg, 1)}</td>`).join('')}
          </tr>
          <tr>
            <td>Pass Rate</td>
            ${yearMetrics.map(m => `<td>${formatPercent(m.passRate)}</td>`).join('')}
          </tr>
          <tr>
            <td>Avg Delta vs Previous</td>
            ${YEAR_OPTIONS.map(y => {
              if (y === 1) return '<td>—</td>';
              const cur = yearMetrics.find(m => m.y === y);
              const prevM = yearMetrics.find(m => m.y === y - 1);
              if (cur.avg === null || prevM.avg === null) return '<td>—</td>';
              const d = cur.avg - prevM.avg;
              return `<td>${d >= 0 ? '+' : ''}${d.toFixed(1)}</td>`;
            }).join('')}
          </tr>
        </tbody>
      </table>
    </div>`;
}

const analyticsYearSel = document.getElementById('sel-analytics-year');
if (analyticsYearSel) {
  analyticsYearSel.addEventListener('change', () => renderAnalytics());
}

const analyticsStudentRoll = document.getElementById('analytics-student-roll');
if (analyticsStudentRoll) {
  analyticsStudentRoll.addEventListener('keydown', e => {
    if (e.key === 'Enter') lookupStudentAnalysis();
  });
}
