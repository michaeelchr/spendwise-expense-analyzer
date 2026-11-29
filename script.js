/**
 * SpendWise — AI Expense Analyzer
 * script.js
 *
 * Flow:
 *   1. fetch expenses.json
 *   2. Build dynamic filter dropdowns + load budgets from localStorage
 *   3. On any filter / search / sort / budget change → applyFilters()
 *   4. applyFilters() computes KPIs (incl. anomalies), redraws all charts,
 *      generates AI insights, renders budget progress, recommendations, table
 */

'use strict';

// ─── Palette used consistently across all charts ────────────────────────────
const PALETTE = [
  '#4f6ef7', '#f97316', '#10b981', '#f59e0b', '#8b5cf6',
  '#ef4444', '#06b6d4', '#ec4899', '#14b8a6', '#a855f7'
];

// ─── Category colour map (badge background / text) ──────────────────────────
const CATEGORY_COLORS = {
  'Makanan & Minuman': { bg: '#fef3c7', text: '#92400e' },
  'Transportasi':      { bg: '#dbeafe', text: '#1e40af' },
  'Belanja':           { bg: '#fce7f3', text: '#9d174d' },
  'Hiburan':           { bg: '#ede9fe', text: '#5b21b6' },
  'Tagihan':           { bg: '#fee2e2', text: '#991b1b' },
  'Pendidikan':        { bg: '#d1fae5', text: '#065f46' },
  'Kesehatan':         { bg: '#cffafe', text: '#164e63' },
};

// ─── Payment method colours ──────────────────────────────────────────────────
const PAYMENT_COLORS = {
  'Cash':          '#10b981',
  'E-Wallet':      '#4f6ef7',
  'QRIS':          '#f97316',
  'Debit':         '#8b5cf6',
  'Kartu Kredit':  '#ef4444',
};

// ─── localStorage key for budgets ───────────────────────────────────────────
const BUDGET_KEY = 'spendwise_budgets';

// ─── State ───────────────────────────────────────────────────────────────────
let allData        = [];   // raw dataset from JSON
let filteredData   = [];   // dataset after filters
let anomalySet     = new Set(); // IDs of anomalous transactions (all data scope)
let sortCol        = 'date';
let sortDir        = 'desc'; // 'asc' | 'desc'
let searchQuery    = '';

// Chart.js instances (kept so we can destroy/recreate on filter)
let chartLine, chartDoughnut, chartBar, chartPie;

// ─── Utility: Format Rupiah ───────────────────────────────────────────────────
/**
 * Format a number as Indonesian Rupiah (e.g. Rp 1.250.000)
 * @param {number} amount
 * @returns {string}
 */
function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
}

// ─── Utility: Format date to Indonesian locale ───────────────────────────────
function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ─── Utility: "YYYY-MM" → "Januari 2026" ─────────────────────────────────────
function formatMonthLabel(ym) {
  const [y, m] = ym.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

// ─── Utility: Destroy a chart instance safely ────────────────────────────────
function destroyChart(instance) {
  if (instance) instance.destroy();
}

// ─── Utility: Load budgets from localStorage ─────────────────────────────────
function loadBudgets() {
  try {
    return JSON.parse(localStorage.getItem(BUDGET_KEY)) || {};
  } catch {
    return {};
  }
}

// ─── Utility: Save budgets to localStorage ───────────────────────────────────
function saveBudget(category, value) {
  const budgets = loadBudgets();
  const num = parseInt(value, 10);
  if (!isNaN(num) && num > 0) {
    budgets[category] = num;
  } else {
    delete budgets[category]; // 0 or empty → remove budget
  }
  localStorage.setItem(BUDGET_KEY, JSON.stringify(budgets));
}

// ─── ANOMALY DETECTION (computed once from full dataset) ─────────────────────
/**
 * A transaction is anomalous if its amount > 2× the average amount
 * of all transactions in the same category (using the full allData scope).
 * Result stored in the module-level `anomalySet` for O(1) table lookup.
 */
function computeAnomalies() {
  // Compute per-category stats from the FULL dataset (not filtered)
  const catStats = {};
  allData.forEach(e => {
    if (!catStats[e.category]) catStats[e.category] = { sum: 0, count: 0 };
    catStats[e.category].sum   += e.amount;
    catStats[e.category].count += 1;
  });

  anomalySet.clear();
  allData.forEach(e => {
    const { sum, count } = catStats[e.category];
    const avg = sum / count;
    if (e.amount > 2 * avg) {
      anomalySet.add(e.id);
    }
  });
}

// ─── BOOTSTRAP: fetch data ───────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const res = await fetch('./expenses.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    allData = await res.json();

    computeAnomalies();   // Run once on full dataset
    buildFilterOptions();
    attachEventListeners();
    applyFilters();

    // Hide loading badge
    document.getElementById('loadingBadge').innerHTML =
      `<span class="w-2 h-2 rounded-full bg-green-400"></span>${allData.length} transaksi dimuat`;

  } catch (err) {
    console.error('Gagal memuat expenses.json:', err);
    document.getElementById('loadingBadge').innerHTML =
      `<span class="w-2 h-2 rounded-full bg-red-500"></span>Gagal memuat data`;
  }
});

// ─── BUILD FILTER DROPDOWNS ──────────────────────────────────────────────────
function buildFilterOptions() {
  // Months (sorted chronologically)
  const months = [...new Set(allData.map(e => e.date.slice(0, 7)))].sort();
  const monthSel = document.getElementById('filterMonth');
  months.forEach(ym => {
    const opt = document.createElement('option');
    opt.value = ym;
    opt.textContent = formatMonthLabel(ym);
    monthSel.appendChild(opt);
  });

  // Categories (sorted alphabetically)
  const cats = [...new Set(allData.map(e => e.category))].sort();
  const catSel = document.getElementById('filterCategory');
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    catSel.appendChild(opt);
  });

  // Payment methods (sorted alphabetically)
  const pays = [...new Set(allData.map(e => e.payment_method))].sort();
  const paySel = document.getElementById('filterPayment');
  pays.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    paySel.appendChild(opt);
  });
}

// ─── ATTACH EVENT LISTENERS ──────────────────────────────────────────────────
function attachEventListeners() {
  // Filter dropdowns
  ['filterMonth', 'filterCategory', 'filterPayment'].forEach(id => {
    document.getElementById(id).addEventListener('change', applyFilters);
  });

  // Reset button
  document.getElementById('resetFilters').addEventListener('click', () => {
    document.getElementById('filterMonth').value    = '';
    document.getElementById('filterCategory').value = '';
    document.getElementById('filterPayment').value  = '';
    document.getElementById('searchInput').value    = '';
    searchQuery = '';
    applyFilters();
  });

  // Search box (live filtering)
  document.getElementById('searchInput').addEventListener('input', e => {
    searchQuery = e.target.value.trim().toLowerCase();
    applyFilters();
  });

  // Sortable table headers
  document.querySelectorAll('.th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.col;
      if (sortCol === col) {
        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        sortCol = col;
        sortDir = col === 'amount' ? 'desc' : 'asc';
      }
      // Update sort indicator classes
      document.querySelectorAll('.th.sortable').forEach(h => {
        h.classList.remove('sort-asc', 'sort-desc');
      });
      th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
      renderTable();
    });
  });

  // Set default sort indicator
  document.querySelector(`.th[data-col="${sortCol}"]`)?.classList.add('sort-desc');
}

// ─── MAIN: apply filters and re-render everything ────────────────────────────
function applyFilters() {
  const month    = document.getElementById('filterMonth').value;
  const category = document.getElementById('filterCategory').value;
  const payment  = document.getElementById('filterPayment').value;

  filteredData = allData.filter(e => {
    if (month    && e.date.slice(0, 7) !== month)        return false;
    if (category && e.category !== category)             return false;
    if (payment  && e.payment_method !== payment)        return false;
    if (searchQuery) {
      const hay = `${e.merchant} ${e.category} ${e.id}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  renderKPIs();
  renderLineChart();
  renderDoughnutChart();
  renderBarChart();
  renderPieChart();
  renderInsights();
  renderBudget();
  renderTable();
}

// ─── KPI CARDS (now 5: original 4 + Transaksi Anomali) ───────────────────────
function renderKPIs() {
  const total  = filteredData.reduce((s, e) => s + e.amount, 0);
  const count  = filteredData.length;
  const avg    = count ? total / count : 0;

  // Find biggest category by total spend
  const catTotals = {};
  filteredData.forEach(e => {
    catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
  });
  const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

  // Count anomalous transactions in current filtered view
  const anomalyCount = filteredData.filter(e => anomalySet.has(e.id)).length;

  const kpis = [
    {
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
               <path stroke-linecap="round" stroke-linejoin="round"
                 d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
             </svg>`,
      bg: '#eff6ff', iconBg: '#3b82f6', iconColor: 'white',
      label: 'Total Pengeluaran',
      value: formatRupiah(total),
      sub: `Dari ${count} transaksi`,
    },
    {
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
               <path stroke-linecap="round" stroke-linejoin="round"
                 d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
             </svg>`,
      bg: '#f0fdf4', iconBg: '#22c55e', iconColor: 'white',
      label: 'Jumlah Transaksi',
      value: count.toLocaleString('id-ID'),
      sub: 'Total transaksi tercatat',
    },
    {
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
               <path stroke-linecap="round" stroke-linejoin="round"
                 d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"/>
             </svg>`,
      bg: '#fff7ed', iconBg: '#f97316', iconColor: 'white',
      label: 'Rata-rata / Transaksi',
      value: formatRupiah(avg),
      sub: 'Rata-rata pengeluaran',
    },
    {
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
               <path stroke-linecap="round" stroke-linejoin="round"
                 d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/>
             </svg>`,
      bg: '#fdf4ff', iconBg: '#a855f7', iconColor: 'white',
      label: 'Kategori Terbesar',
      value: topCat ? topCat[0] : '—',
      sub: topCat ? formatRupiah(topCat[1]) : 'Tidak ada data',
    },
    {
      // 5th KPI: anomalous transaction count
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
               <path stroke-linecap="round" stroke-linejoin="round"
                 d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
             </svg>`,
      bg: anomalyCount > 0 ? '#fff1f2' : '#f8fafc',
      iconBg: anomalyCount > 0 ? '#ef4444' : '#94a3b8',
      iconColor: 'white',
      label: 'Transaksi Anomali',
      value: anomalyCount.toLocaleString('id-ID'),
      sub: anomalyCount > 0
        ? '⚠ Nilai > 2× rata-rata kategori'
        : 'Tidak ada anomali terdeteksi',
    },
  ];

  const grid = document.getElementById('kpiGrid');
  grid.innerHTML = kpis.map(k => `
    <div class="kpi-card" style="background:${k.bg}">
      <div class="kpi-icon" style="background:${k.iconBg}; color:${k.iconColor}">
        ${k.icon}
      </div>
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-sub">${k.sub}</div>
    </div>
  `).join('');
}

// ─── LINE CHART: monthly spending trend ──────────────────────────────────────
function renderLineChart() {
  // Aggregate by month
  const monthly = {};
  filteredData.forEach(e => {
    const ym = e.date.slice(0, 7);
    monthly[ym] = (monthly[ym] || 0) + e.amount;
  });
  const labels = Object.keys(monthly).sort();
  const values = labels.map(k => monthly[k]);

  destroyChart(chartLine);
  const ctx = document.getElementById('lineChart').getContext('2d');

  // Gradient fill
  const gradient = ctx.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, 'rgba(79,110,247,0.25)');
  gradient.addColorStop(1, 'rgba(79,110,247,0.0)');

  chartLine = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.map(formatMonthLabel),
      datasets: [{
        label: 'Total Pengeluaran',
        data: values,
        borderColor: '#4f6ef7',
        backgroundColor: gradient,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: '#4f6ef7',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        fill: true,
        tension: 0.4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ' ' + formatRupiah(ctx.raw),
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 11 }, color: '#94a3b8' }
        },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            font: { size: 11 }, color: '#94a3b8',
            callback: v => 'Rp ' + (v / 1_000_000).toFixed(1) + 'jt',
          }
        }
      }
    }
  });
}

// ─── DOUGHNUT CHART: spending by category ────────────────────────────────────
function renderDoughnutChart() {
  const catTotals = {};
  filteredData.forEach(e => {
    catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
  });
  const sorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([k]) => k);
  const values = sorted.map(([, v]) => v);

  destroyChart(chartDoughnut);
  const ctx = document.getElementById('doughnutChart').getContext('2d');
  chartDoughnut = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: labels.map((l, i) =>
          Object.values(CATEGORY_COLORS)[i % 7]?.bg || PALETTE[i % PALETTE.length]
        ),
        borderColor: '#fff',
        borderWidth: 2,
        hoverOffset: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { size: 11 }, padding: 10, boxWidth: 12 }
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${formatRupiah(ctx.raw)}`,
          }
        }
      }
    }
  });
}

// ─── BAR CHART: top 5 merchants ──────────────────────────────────────────────
function renderBarChart() {
  const merchantTotals = {};
  filteredData.forEach(e => {
    merchantTotals[e.merchant] = (merchantTotals[e.merchant] || 0) + e.amount;
  });
  const top5 = Object.entries(merchantTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  destroyChart(chartBar);
  const ctx = document.getElementById('barChart').getContext('2d');
  chartBar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top5.map(([k]) => k),
      datasets: [{
        label: 'Total Pengeluaran',
        data: top5.map(([, v]) => v),
        backgroundColor: PALETTE.slice(0, 5),
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',  // horizontal bars — easier to read long names
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ' ' + formatRupiah(ctx.raw),
          }
        }
      },
      scales: {
        x: {
          grid: { color: '#f1f5f9' },
          ticks: {
            font: { size: 11 }, color: '#94a3b8',
            callback: v => 'Rp ' + (v / 1_000).toFixed(0) + 'k',
          }
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 12 }, color: '#475569' }
        }
      }
    }
  });
}

// ─── PIE CHART: payment methods ──────────────────────────────────────────────
function renderPieChart() {
  const payTotals = {};
  filteredData.forEach(e => {
    payTotals[e.payment_method] = (payTotals[e.payment_method] || 0) + e.amount;
  });
  const sorted = Object.entries(payTotals).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([k]) => k);
  const values = sorted.map(([, v]) => v);

  destroyChart(chartPie);
  const ctx = document.getElementById('pieChart').getContext('2d');
  chartPie = new Chart(ctx, {
    type: 'pie',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: labels.map(l => PAYMENT_COLORS[l] || '#94a3b8'),
        borderColor: '#fff',
        borderWidth: 2,
        hoverOffset: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { size: 11 }, padding: 10, boxWidth: 12 }
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${formatRupiah(ctx.raw)}`,
          }
        }
      }
    }
  });
}

// ─── AI INSIGHT PANEL ────────────────────────────────────────────────────────
/**
 * Generates 3–5 Indonesian-language insight sentences from filteredData.
 * Uses rule-based pattern analysis — no external API required.
 */
function renderInsights() {
  const list = document.getElementById('insightList');

  if (filteredData.length === 0) {
    list.innerHTML = `<li class="insight-item"><span class="insight-icon">🔍</span>
      Tidak ada data untuk dianalisis dengan filter saat ini.</li>`;
    return;
  }

  const insights = [];

  // ── 1. Total & highest-spend month ──────────────────────────────────────
  const monthly = {};
  filteredData.forEach(e => {
    const ym = e.date.slice(0, 7);
    monthly[ym] = (monthly[ym] || 0) + e.amount;
  });
  const monthEntries = Object.entries(monthly).sort((a, b) => a[0].localeCompare(b[0]));
  if (monthEntries.length >= 2) {
    const peakMonth = monthEntries.reduce((a, b) => a[1] > b[1] ? a : b);
    insights.push({
      icon: '📈',
      text: `Pengeluaran tertinggi terjadi pada <strong>${formatMonthLabel(peakMonth[0])}</strong>
             sebesar <strong>${formatRupiah(peakMonth[1])}</strong>.`
    });

    // Month-over-month change for the last two months
    const last = monthEntries[monthEntries.length - 1];
    const prev = monthEntries[monthEntries.length - 2];
    const diff    = last[1] - prev[1];
    const pct     = Math.abs(Math.round((diff / prev[1]) * 100));
    const arah    = diff > 0 ? 'naik' : 'turun';
    const emo     = diff > 0 ? '⚠️' : '✅';
    insights.push({
      icon: emo,
      text: `Dibandingkan ${formatMonthLabel(prev[0])}, pengeluaran di ${formatMonthLabel(last[0])}
             <strong>${arah} ${pct}%</strong>
             (${diff > 0 ? '+' : ''}${formatRupiah(diff)}).`
    });
  } else if (monthEntries.length === 1) {
    insights.push({
      icon: '📅',
      text: `Total pengeluaran pada <strong>${formatMonthLabel(monthEntries[0][0])}</strong>
             adalah <strong>${formatRupiah(monthEntries[0][1])}</strong>.`
    });
  }

  // ── 2. Top category ───────────────────────────────────────────────────────
  const catTotals = {};
  const catCounts = {};
  filteredData.forEach(e => {
    catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    catCounts[e.category] = (catCounts[e.category] || 0) + 1;
  });
  const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
  if (topCat) {
    const totalAll = filteredData.reduce((s, e) => s + e.amount, 0);
    const pctCat   = Math.round((topCat[1] / totalAll) * 100);
    insights.push({
      icon: '🏆',
      text: `Kategori <strong>${topCat[0]}</strong> mendominasi pengeluaran dengan
             <strong>${formatRupiah(topCat[1])}</strong> (<strong>${pctCat}%</strong>
             dari total), sebanyak ${catCounts[topCat[0]]} transaksi.`
    });
  }

  // ── 3. Most-used merchant ─────────────────────────────────────────────────
  const merchantCounts = {};
  const merchantTotals = {};
  filteredData.forEach(e => {
    merchantCounts[e.merchant] = (merchantCounts[e.merchant] || 0) + 1;
    merchantTotals[e.merchant] = (merchantTotals[e.merchant] || 0) + e.amount;
  });
  const topMerchantByFreq = Object.entries(merchantCounts)
    .sort((a, b) => b[1] - a[1])[0];
  if (topMerchantByFreq) {
    insights.push({
      icon: '🏪',
      text: `Merchant yang paling sering dikunjungi adalah
             <strong>${topMerchantByFreq[0]}</strong>
             (${topMerchantByFreq[1]}× transaksi, total
             ${formatRupiah(merchantTotals[topMerchantByFreq[0]])}).`
    });
  }

  // ── 4. Day-of-week with highest spend ─────────────────────────────────────
  const DAY_NAMES = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  const dayTotals = {};
  filteredData.forEach(e => {
    const dow = new Date(e.date + 'T00:00:00').getDay();
    dayTotals[dow] = (dayTotals[dow] || 0) + e.amount;
  });
  if (Object.keys(dayTotals).length > 0) {
    const topDay = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0];
    insights.push({
      icon: '📆',
      text: `Hari dengan pengeluaran terbesar adalah
             <strong>${DAY_NAMES[topDay[0]]}</strong>
             (total ${formatRupiah(topDay[1])}).`
    });
  }

  // ── 5. Anomaly summary ───────────────────────────────────────────────────
  const anomalyCount = filteredData.filter(e => anomalySet.has(e.id)).length;
  if (anomalyCount > 0) {
    insights.push({
      icon: '🚨',
      text: `Terdeteksi <strong>${anomalyCount} transaksi tidak wajar</strong>
             yang nilainya melebihi 2× rata-rata kategorinya — perlu ditinjau kembali.`
    });
  }

  // Render max 5 insights
  list.innerHTML = insights.slice(0, 5).map(i => `
    <li class="insight-item">
      <span class="insight-icon">${i.icon}</span>
      <span>${i.text}</span>
    </li>
  `).join('');
}

// ─── BUDGET PANEL ─────────────────────────────────────────────────────────────
/**
 * Renders per-category budget rows with:
 *  - editable input (pre-filled from localStorage)
 *  - progress bar coloured by usage
 *  - warning text at ≥80%
 * Also triggers renderRecommendations() since it depends on budget state.
 */
function renderBudget() {
  // Gather categories present in filtered data
  const catSpend = {};
  filteredData.forEach(e => {
    catSpend[e.category] = (catSpend[e.category] || 0) + e.amount;
  });

  // If no data, show placeholder
  const catList = Object.keys(catSpend).sort();
  const budgetContainer = document.getElementById('budgetList');

  if (catList.length === 0) {
    budgetContainer.innerHTML =
      `<p class="text-sm text-slate-400">Tidak ada kategori dalam data terfilter.</p>`;
    renderRecommendations({});
    return;
  }

  const budgets = loadBudgets();

  budgetContainer.innerHTML = catList.map(cat => {
    const spent   = catSpend[cat];
    const budget  = budgets[cat] || 0;
    const pct     = budget > 0 ? Math.min(Math.round((spent / budget) * 100), 100) : 0;
    const rawPct  = budget > 0 ? (spent / budget) * 100 : 0;

    // Progress bar colour: green → amber → red
    let barColor = '#10b981'; // green
    if (rawPct >= 100) barColor = '#ef4444';       // red
    else if (rawPct >= 80) barColor = '#f59e0b';   // amber

    // Warning message
    let warnHtml = '';
    if (budget > 0 && rawPct >= 100) {
      warnHtml = `<div class="budget-warn budget-over">
        ⛔ Melebihi budget sebesar ${formatRupiah(spent - budget)} (${Math.round(rawPct)}%)
      </div>`;
    } else if (budget > 0 && rawPct >= 80) {
      warnHtml = `<div class="budget-warn">
        ⚠ Sudah ${Math.round(rawPct)}% dari budget — hampir habis!
      </div>`;
    }

    const catColor = CATEGORY_COLORS[cat] || { bg: '#f1f5f9', text: '#475569' };

    return `
      <div class="budget-row" data-category="${cat}">
        <div class="budget-row-header">
          <span class="badge" style="background:${catColor.bg}; color:${catColor.text}">${cat}</span>
          <span class="budget-cat-name"></span>
          <span class="budget-amounts">
            ${formatRupiah(spent)}
            ${budget > 0 ? ' / ' + formatRupiah(budget) : ''}
          </span>
        </div>
        ${budget > 0 ? `
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%; background:${barColor};"></div>
        </div>` : ''}
        ${warnHtml}
        <div class="budget-input-wrap">
          <input type="number" class="budget-input" placeholder="Set budget (Rp)"
            value="${budget > 0 ? budget : ''}"
            min="0" step="10000" data-cat="${cat}" />
          <button class="budget-save-btn" data-cat="${cat}">Simpan</button>
        </div>
      </div>`;
  }).join('');

  // Attach save handlers
  budgetContainer.querySelectorAll('.budget-save-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const cat   = btn.dataset.cat;
      const input = budgetContainer.querySelector(`.budget-input[data-cat="${cat}"]`);
      saveBudget(cat, input.value);
      renderBudget(); // re-render to show updated progress
    });
  });

  // Also allow Enter key on input
  budgetContainer.querySelectorAll('.budget-input').forEach(input => {
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        saveBudget(input.dataset.cat, input.value);
        renderBudget();
      }
    });
  });

  // Render recommendations based on updated budgets
  renderRecommendations(catSpend);
}

// ─── RECOMMENDATIONS PANEL ───────────────────────────────────────────────────
/**
 * Generates savings recommendations for categories that meet or exceed their budget.
 * Also shows a gentle note for categories at ≥80%.
 * @param {Object} catSpend  — { [category]: totalSpent }
 */
function renderRecommendations(catSpend) {
  const container = document.getElementById('recommendationList');
  const budgets   = loadBudgets();

  const recs = [];

  // Tip templates per category
  const TIPS = {
    'Makanan & Minuman': 'Coba meal-prep di rumah beberapa kali seminggu, atau batasi kopi premium ke 3×/minggu.',
    'Transportasi':      'Pertimbangkan langganan KRL/MRT bulanan atau carpool untuk menekan biaya harian.',
    'Belanja':           'Terapkan aturan "24 jam" sebelum membeli — tunda impuls belanja online semalam.',
    'Hiburan':           'Manfaatkan promo bundling langganan (Spotify+Netflix) atau batas 1 platform per bulan.',
    'Tagihan':           'Bandingkan paket internet/listrik prabayar vs pascabayar agar lebih hemat.',
    'Pendidikan':        'Prioritaskan kursus gratis (YouTube, Coursera audit) sebelum membeli kursus berbayar.',
    'Kesehatan':         'Manfaatkan BPJS Kesehatan atau klinik kampus untuk konsultasi ringan.',
  };

  const DEFAULT_TIP = 'Tinjau kembali pengeluaran di kategori ini dan cari alternatif yang lebih hemat.';

  // Sort categories by overspend ratio descending
  const catsSorted = Object.entries(catSpend).sort((a, b) => {
    const ra = budgets[a[0]] > 0 ? a[1] / budgets[a[0]] : 0;
    const rb = budgets[b[0]] > 0 ? b[1] / budgets[b[0]] : 0;
    return rb - ra;
  });

  catsSorted.forEach(([cat, spent]) => {
    const budget = budgets[cat];
    if (!budget || budget <= 0) return; // skip categories without budget

    const ratio = spent / budget;
    if (ratio >= 1) {
      // Over budget
      recs.push({
        isOver: true,
        icon: '🔴',
        text: `<strong>${cat}</strong> melebihi budget
               (${formatRupiah(spent)} vs ${formatRupiah(budget)}).
               ${TIPS[cat] || DEFAULT_TIP}`
      });
    } else if (ratio >= 0.8) {
      // Near budget
      recs.push({
        isOver: false,
        icon: '🟡',
        text: `<strong>${cat}</strong> sudah mencapai ${Math.round(ratio * 100)}% budget
               (${formatRupiah(spent)} dari ${formatRupiah(budget)}).
               ${TIPS[cat] || DEFAULT_TIP}`
      });
    }
  });

  if (recs.length === 0) {
    // No budgets set, or all within budget
    const hasBudgets = Object.keys(budgets).length > 0;
    container.innerHTML = hasBudgets
      ? `<div class="insight-item">
           <span class="insight-icon">✅</span>
           <span>Semua kategori masih dalam batas budget. Pertahankan kebiasaan baik ini!</span>
         </div>`
      : `<div class="insight-item">
           <span class="insight-icon">💡</span>
           <span>Atur budget per kategori di panel kiri untuk mendapatkan rekomendasi hemat.</span>
         </div>`;
    return;
  }

  container.innerHTML = recs.map(r => `
    <div class="rec-item ${r.isOver ? 'rec-over' : ''}">
      <span class="rec-icon">${r.icon}</span>
      <span>${r.text}</span>
    </div>
  `).join('');
}

// ─── TABLE: transactions with search + sort + anomaly badge ──────────────────
function renderTable() {
  // Sort filteredData
  const sorted = [...filteredData].sort((a, b) => {
    let va = a[sortCol];
    let vb = b[sortCol];
    if (sortCol === 'amount') {
      va = Number(va); vb = Number(vb);
    } else {
      va = String(va).toLowerCase();
      vb = String(vb).toLowerCase();
    }
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ?  1 : -1;
    return 0;
  });

  const tbody = document.getElementById('tableBody');

  if (sorted.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="td text-center text-slate-400 py-10">
          Tidak ada transaksi yang cocok dengan filter.
        </td>
      </tr>`;
    document.getElementById('tableInfo').textContent = '';
    return;
  }

  // Build rows — anomalous rows get a red badge in the Status column
  tbody.innerHTML = sorted.map(e => {
    const catColor  = CATEGORY_COLORS[e.category] || { bg: '#f1f5f9', text: '#475569' };
    const payColor  = PAYMENT_COLORS[e.payment_method] || '#64748b';
    const isAnomaly = anomalySet.has(e.id);
    const statusBadge = isAnomaly
      ? `<span class="badge-anomaly">Anomali</span>`
      : `<span class="badge-normal">Normal</span>`;
    // Highlight anomaly rows with a subtle red-tinted background
    const rowBg = isAnomaly ? ' style="background:#fff5f5;"' : '';

    return `
      <tr${rowBg}>
        <td class="td text-xs font-mono text-slate-400">${e.id}</td>
        <td class="td whitespace-nowrap">${formatDate(e.date)}</td>
        <td class="td">
          <span class="badge" style="background:${catColor.bg}; color:${catColor.text}">
            ${e.category}
          </span>
        </td>
        <td class="td font-medium">${e.merchant}</td>
        <td class="td text-right font-semibold text-slate-900 whitespace-nowrap">
          ${formatRupiah(e.amount)}
        </td>
        <td class="td">
          <span class="pill" style="background:${payColor}22; color:${payColor}">
            ${e.payment_method}
          </span>
        </td>
        <td class="td">${statusBadge}</td>
      </tr>`;
  }).join('');

  // Info line
  document.getElementById('tableInfo').textContent =
    `Menampilkan ${sorted.length} dari ${allData.length} transaksi`;
}
