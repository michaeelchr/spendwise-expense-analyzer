# SpendWise — AI Expense Analyzer

Aplikasi web analisis pengeluaran pribadi yang membaca data dari `expenses.json` dan menyajikannya secara visual dengan grafik interaktif, filter dinamis, dan tabel yang bisa dicari & diurutkan.

## Struktur File

```
capstone/
├── index.html      # Markup utama (layout, komponen UI)
├── style.css       # Custom component classes (card, badge, dll.)
├── script.js       # Logic: fetch, filter, KPI, Chart.js, table
├── expenses.json   # Sumber data (200 transaksi)
└── README.md       # Dokumen ini
```

## Teknologi

| Library | Versi | CDN |
|---|---|---|
| Tailwind CSS | 3.x (Play CDN) | `cdn.tailwindcss.com` |
| Chart.js | 4.4.3 | `cdn.jsdelivr.net/npm/chart.js` |

Tidak ada framework lain — murni **Vanilla JavaScript** ES2020.

---

## Cara Menjalankan

Karena aplikasi menggunakan `fetch('./expenses.json')`, file harus disajikan melalui **HTTP server** (bukan dibuka langsung sebagai `file://`).

### Opsi 1 — Python (paling mudah, tidak perlu install apapun)

```bash
# Masuk ke folder proyek
cd /path/ke/capstone

# Python 3
python3 -m http.server 8080

# Lalu buka browser di:
# http://localhost:8080
```

### Opsi 2 — Node.js `npx serve`

```bash
npx serve .
# Browser otomatis terbuka, atau akses http://localhost:3000
```

### Opsi 3 — VS Code Live Server

1. Install ekstensi **Live Server** oleh Ritwick Dey.
2. Klik kanan `index.html` → **Open with Live Server**.

### Opsi 4 — Node.js `http-server`

```bash
npm install -g http-server
http-server . -p 8080
# Akses http://localhost:8080
```

---

## Fitur

| Fitur | Keterangan |
|---|---|
| **KPI Cards** | Total Pengeluaran, Jumlah Transaksi, Rata-rata/Transaksi, Kategori Terbesar |
| **Line Chart** | Tren total pengeluaran per bulan |
| **Doughnut Chart** | Distribusi pengeluaran per kategori |
| **Bar Chart (horizontal)** | Top 5 merchant berdasarkan total pengeluaran |
| **Pie Chart** | Distribusi metode pembayaran |
| **Filter Bar** | Filter berdasarkan Bulan, Kategori, Metode Pembayaran — semua chart & KPI diperbarui real-time |
| **Search** | Cari transaksi berdasarkan merchant, kategori, atau ID |
| **Tabel** | Sortable per kolom (ID, Tanggal, Kategori, Merchant, Jumlah), dengan info jumlah hasil |
| **Reset Filter** | Tombol untuk mengembalikan semua filter sekaligus |

---

## Format Data (`expenses.json`)

```json
[
  {
    "id": "EXP-001",
    "date": "2026-06-03",
    "category": "Transportasi",
    "merchant": "Gojek",
    "amount": 38500,
    "payment_method": "Cash"
  }
]
```

Field `amount` dalam **Rupiah (IDR)**, ditampilkan sebagai `Rp 38.500`.

---

## Catatan Teknis

- Semua data dibaca sekali saat halaman dimuat (`DOMContentLoaded`), lalu disimpan di memori.
- Filter, pencarian, dan pengurutan bekerja sepenuhnya di sisi klien — tanpa request ulang ke server.
- Chart.js instance di-*destroy* dan dibuat ulang setiap kali filter berubah untuk mencegah memory leak.
- Tidak ada dependensi Node.js / `node_modules` yang dibutuhkan.
