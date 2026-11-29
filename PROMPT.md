# Prompt untuk Bob Shell

Copy SATU blok prompt saja (isi di dalam kotak), lalu paste ke Bob Shell.

## Prompt v1 (3 layer)

```
Layer 1 (Role & Context): Anda adalah Senior Frontend Engineer dan Data Analyst yang berpengalaman membangun aplikasi analisis keuangan pribadi. Anda sedang membangun "SpendWise: AI Expense Analyzer", sebuah aplikasi web untuk membantu mahasiswa dan pekerja muda memahami pola pengeluaran mereka. Batasan teknologi: HTML, Tailwind CSS (CDN), Vanilla JavaScript, dan Chart.js (CDN), tanpa framework lain. Sumber data adalah file expenses.json yang sudah ada di folder ini (field: id, date, category, merchant, amount dalam Rupiah, payment_method).

Layer 2 (Task & Requirements): Buat aplikasi Expense Analyzer yang menampilkan: (1) KPI card berisi Total Pengeluaran, Jumlah Transaksi, Rata-rata per Transaksi, dan Kategori Terbesar, (2) line chart tren pengeluaran per bulan, (3) doughnut chart pengeluaran per kategori, (4) bar chart top 5 merchant, (5) pie chart metode pembayaran, (6) tabel transaksi yang bisa dicari dan diurutkan. Tambahkan filter berdasarkan bulan, kategori, dan metode pembayaran yang memperbarui seluruh tampilan secara dinamis tanpa refresh halaman.

Layer 3 (Constraints & Output): Pisahkan kode menjadi index.html, style.css, dan script.js. Tampilan modern, bersih, responsif (mobile-first), menggunakan card dengan rounded corner, soft shadow, dan warna konsisten. Format semua angka uang ke Rupiah (contoh Rp 1.250.000). Data harus dibaca langsung dari expenses.json dengan fetch, tanpa data dummy. Kode rapi, modular, diberi komentar pada bagian penting, dan tidak ada error di console. Sertakan README.md singkat berisi cara menjalankan aplikasi.
```

## Prompt v2 (iterasi, revisi Layer 2 saja)

Kirim setelah v1 selesai dan hasilnya sudah dicek.

```
Revisi Layer 2 (Task & Requirements), Layer 1 dan Layer 3 tetap sama. Dashboard yang sekarang baru menampilkan data dan belum memberi analisis. Tambahkan fitur berikut tanpa menghapus fitur yang sudah ada: (1) panel "AI Insight" yang secara otomatis menghasilkan 3 sampai 5 kalimat insight dalam Bahasa Indonesia dari data yang sedang difilter, misalnya kategori yang naik paling tinggi dibanding bulan sebelumnya, merchant yang paling sering dipakai, dan hari dengan pengeluaran terbesar, (2) deteksi transaksi tidak wajar (anomali), yaitu transaksi yang nilainya lebih dari 2 kali rata-rata kategorinya, ditandai dengan badge merah di tabel dan dihitung pada KPI baru "Transaksi Anomali", (3) input budget bulanan per kategori yang disimpan di localStorage, lengkap dengan progress bar dan peringatan jika pemakaian sudah di atas 80 persen, (4) rekomendasi hemat singkat berdasarkan kategori yang melebihi budget. Pastikan semua fitur baru ikut berubah saat filter digunakan.
```
