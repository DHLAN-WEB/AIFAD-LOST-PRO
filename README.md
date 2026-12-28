# LOST — versi mandiri (Netlify + Firebase)

Ini proyek web **LOST** yang berjalan sendiri (bukan artifact claude.ai),
dengan Login/Daftar/Login Google beneran, batas pesan harian, kode Pro
sekali-pakai, dan AIFAD yang bisa chat & membuatkan file HTML.

**Yang TIDAK ada di sini:** generate video. Itu butuh layanan AI video
berbayar terpisah (bukan Anthropic) yang belum disambungkan — tombolnya ada
tapi sengaja menampilkan pesan "belum tersedia".

Semua biaya (Firebase, Netlify, API key AI) tanggung jawabmu sendiri;
tidak ada yang otomatis gratis selamanya.

## 1. Buat project Firebase

1. Buka https://console.firebase.google.com → **Add project** → ikuti wizard-nya.
2. **Build → Authentication → Get started** → aktifkan provider **Email/Password** dan **Google**.
3. **Build → Firestore Database → Create database** → mode production.
4. **Project settings (ikon gerigi) → General → Your apps → Add app → Web (</>)**
   → salin objek `firebaseConfig` yang muncul.
5. Tempel nilainya ke file `firebase-config.js` di proyek ini, ganti juga
   `OWNER_EMAIL` dengan email Google/Firebase-mu sendiri (akun ini otomatis
   jadi OWNER: gratis & tanpa batas).
6. **Project settings → Service accounts → Generate new private key** → unduh
   file JSON-nya. Isinya nanti dipakai sebagai env var `FIREBASE_SERVICE_ACCOUNT`
   di Netlify (langkah 3) — **jangan pernah diunggah ke repo publik**.
7. Deploy `firestore.rules`: termudah lewat Firebase Console →
   **Firestore Database → Rules** → tempel isi file `firestore.rules`, lalu
   **Publish**.

## 2. Siapkan API key AI (untuk chat & generate HTML)

1. Buat akun di https://console.anthropic.com, isi saldo/billing.
2. Buat API key, salin nilainya (dipakai sebagai `ANTHROPIC_API_KEY`, langkah 3).

## 3. Deploy ke Netlify

1. Push folder ini ke repo GitHub-mu, lalu di https://app.netlify.com
   → **Add new site → Import an existing project** → pilih repo itu.
   (Atau pakai Netlify CLI: `netlify deploy`.)
2. Build settings: publish directory `.`, functions directory
   `netlify/functions` (sudah diatur di `netlify.toml`, biasanya otomatis terbaca).
3. **Site settings → Environment variables**, tambahkan:
   - `FIREBASE_SERVICE_ACCOUNT` → isi dengan **seluruh isi** file JSON dari
     langkah 1.6, sebagai satu baris teks (bukan path file).
   - `ANTHROPIC_API_KEY` → API key dari langkah 2.
   - `OWNER_EMAIL` → email yang sama dengan di `firebase-config.js`.
   - `FREE_DAILY_LIMIT` → opsional, default 15 kalau tidak diisi.
4. Deploy. Buka domain Netlify-mu (atau domain custom kalau sudah disambungkan).

## 4. Bikin kode Pro (sekali pakai, Rp10.000 — kamu kelola pembayarannya sendiri)

Kode Pro dicek dari koleksi `redeemCodes` di Firestore, jadi untuk MEMBUAT kode
baru kamu isi langsung lewat **Firebase Console → Firestore Database → Start collection**:

- Collection: `redeemCodes`
- Document ID: kode yang kamu kasih ke pembeli, contoh `LOSTPRO-AB12CD`
- Field: `used` (boolean) = `false`

Setelah orang bayar ke kamu (transfer/QRIS manual, di luar sistem ini), kasih
dia document ID itu sebagai kodenya. Begitu diklaim di web, field `used`
otomatis jadi `true` lewat `netlify/functions/claim.js` dan tidak bisa
dipakai orang lain lagi.

## Struktur file

```
index.html                  halaman login/daftar + dashboard chat
styles.css                  tampilan (tema sama seperti versi artifact)
firebase-config.js          ISI SENDIRI: config Firebase + OWNER_EMAIL
app.js                      logic: auth, dashboard, klaim kode, kirim chat
netlify/functions/ai.js     server: cek login & limit, panggil Anthropic API
netlify/functions/claim.js  server: klaim kode Pro sekali-pakai
firestore.rules             aturan keamanan database
netlify.toml                konfigurasi Netlify
package.json                dependency (firebase-admin) untuk functions
banner.jpg / bg.jpg / music.mp3   aset dari versi sebelumnya
```

## Kalau mau menyambung ke web `LOST` versi artifact (claude.ai)

Jangan disatukan — keduanya jalan di tempat berbeda dan tidak saling
menggantikan. Artifact di claude.ai tetap bisa kamu pakai/lanjutkan terpisah
(gratis, tanpa setup di atas); proyek ini untuk kalau kamu memang mau versi
mandiri dengan login & pembayaran Pro sendiri.
