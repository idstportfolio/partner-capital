# PARTNER CAPITAL — Supabase-connected build (Admin data sync)

## Menjalankan lokal
1. Ekstrak ZIP.
2. Buka folder proyek di terminal.
3. Jalankan `npm install` lalu `npm start`.
4. Buka `http://127.0.0.1:8080`.

## Koneksi Supabase
- URL dan publishable/anon key diatur melalui `www/config.js`.
- Jangan pernah memasukkan `service_role` key ke browser atau file yang dibagikan.
- Login Admin memakai Supabase Authentication dan role `admin` pada tabel `profiles`.
- Setelah Admin login, aplikasi memuat transaksi, investor, anggota, dan perjanjian dari Supabase.
- Penambahan transaksi, investor, anggota, dan perjanjian ditulis ke Supabase; penambahan juga dicatat ke `audit_logs`.
- Transaksi modal disimpan sebagai `capital_in` pada database dan dipetakan ke `capital` pada tampilan.
- Tabel `members` dan kolom `transactions.performed_by` harus sudah dibuat melalui migrasi SQL yang diberikan.

## Batasan build ini
- Sinkronisasi cloud untuk data usaha dilakukan setelah Admin login. Tampilan investor belum memiliki autentikasi akun investor tersendiri.
- Belum mengaktifkan sinkronisasi realtime antar perangkat.
- Badge tetap `MODE DEMO` sampai hosting, autentikasi investor, dan pengujian multi-perangkat selesai. Jangan menganggap aplikasi sudah online hanya karena database Supabase tersambung.
- Perubahan/edit dan penghapusan data belum disediakan pada antarmuka; audit log saat ini mencatat penambahan data.
- Pastikan kebijakan RLS untuk `members` mengizinkan SELECT bagi authenticated dan hanya Admin untuk INSERT/UPDATE/DELETE. Tabel lain mengikuti kebijakan RLS yang sudah ada.

## Fitur yang dipertahankan
Dashboard, transaksi, kas, investor, anggota, perjanjian, laporan, dan login Admin.
