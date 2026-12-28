// === ISI SENDIRI dengan config dari Firebase Console ===
// Firebase Console -> Project settings -> General -> "Your apps" -> SDK setup and configuration
// Project Firebase ini milikmu sendiri, bukan milik Claude/Anthropic.
export const firebaseConfig = {
  apiKey: "GANTI_DENGAN_API_KEY",
  authDomain: "GANTI.firebaseapp.com",
  projectId: "GANTI",
  storageBucket: "GANTI.appspot.com",
  messagingSenderId: "GANTI",
  appId: "GANTI"
};

// Email akun Google/Firebase kamu sendiri. Akun dengan email ini otomatis
// dianggap OWNER: gratis & tanpa batas, tidak perlu kode Pro.
export const OWNER_EMAIL = "emailmu@gmail.com";

// Berapa pesan chat gratis per hari untuk pengguna biasa (bukan owner, bukan Pro).
export const FREE_DAILY_LIMIT = 15;
