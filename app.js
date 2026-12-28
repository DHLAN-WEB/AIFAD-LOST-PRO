import { firebaseConfig, OWNER_EMAIL, FREE_DAILY_LIMIT } from './firebase-config.js';
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, updateProfile,
  sendPasswordResetEmail, sendEmailVerification
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const todayStr = () => new Date().toISOString().slice(0, 10);

/* ---------- auth screen: login / daftar / google ---------- */
let mode = 'login';
$('toRegister').onclick = () => {
  mode = mode === 'login' ? 'register' : 'login';
  $('loginForm').classList.toggle('hide', mode !== 'login');
  $('registerForm').classList.toggle('hide', mode !== 'register');
  $('toRegister').textContent = mode === 'login' ? 'Daftar' : 'Login';
  $('switchLine').firstChild.textContent = mode === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? ';
  $('authErr').textContent = '';
};

async function ensureUserDoc(user, name) {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      name: name || user.displayName || 'Pengguna',
      email: user.email,
      plan: 'free',
      usedToday: 0,
      usedDate: todayStr(),
      isOwner: user.email === OWNER_EMAIL
    });
  } else if (user.email === OWNER_EMAIL && !snap.data().isOwner) {
    await setDoc(ref, { isOwner: true }, { merge: true });
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('authErr').textContent = '';
  try {
    await signInWithEmailAndPassword(auth, $('loginEmail').value.trim(), $('loginPass').value);
  } catch (err) { $('authErr').textContent = readableAuthError(err); }
});

// Cegah submit berulang cepat (spam daftar/login) — bukan pengganti reCAPTCHA
// beneran, cuma rem kecil di sisi browser.
function lockButton(form, ms) {
  const b = form.querySelector('button.primary, button[type=submit]');
  if (!b) return () => {};
  b.disabled = true;
  const t = setTimeout(() => { b.disabled = false; }, ms);
  return () => { clearTimeout(t); b.disabled = false; };
}

$('registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('authErr').textContent = '';
  // honeypot: field ini cuma kelihatan/keisi oleh bot, orang beneran tidak akan isi
  if ($('hp').value) { $('authErr').textContent = 'Pendaftaran gagal, coba lagi.'; return; }
  const unlock = lockButton($('registerForm'), 4000);
  try {
    const cred = await createUserWithEmailAndPassword(auth, $('regEmail').value.trim(), $('regPass').value);
    await updateProfile(cred.user, { displayName: $('regName').value.trim() });
    await ensureUserDoc(cred.user, $('regName').value.trim());
    await sendEmailVerification(cred.user);
  } catch (err) { $('authErr').textContent = readableAuthError(err); unlock(); }
});

$('forgotBtn').onclick = async () => {
  $('authErr').textContent = '';
  const email = $('loginEmail').value.trim();
  if (!email) { $('authErr').textContent = 'Isi email di atas dulu, baru tekan "Lupa kata sandi?".'; return; }
  try {
    await sendPasswordResetEmail(auth, email);
    $('authErr').style.color = '#8fe3ff';
    $('authErr').textContent = 'Link reset kata sandi sudah dikirim ke ' + email + '.';
  } catch (err) { $('authErr').style.color = ''; $('authErr').textContent = readableAuthError(err); }
};

$('googleBtn').onclick = async () => {
  $('authErr').textContent = '';
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await ensureUserDoc(cred.user);
  } catch (err) { $('authErr').textContent = readableAuthError(err); }
};

$('logoutBtn').onclick = () => {
  if (confirm('Yakin mau keluar?')) signOut(auth);
};

$('resendVerify').onclick = async () => {
  if (currentUser) { try { await sendEmailVerification(currentUser); alert('Email verifikasi dikirim ulang.'); } catch (_) {} }
};

function readableAuthError(err) {
  const map = {
    'auth/email-already-in-use': 'Email ini sudah terdaftar, coba login.',
    'auth/invalid-credential': 'Email atau kata sandi salah.',
    'auth/wrong-password': 'Email atau kata sandi salah.',
    'auth/user-not-found': 'Akun belum terdaftar, coba daftar dulu.',
    'auth/weak-password': 'Kata sandi minimal 6 karakter.',
    'auth/popup-closed-by-user': 'Login Google dibatalkan.',
    'auth/account-exists-with-different-credential': 'Email ini sudah dipakai dengan cara login lain (misal email+sandi). Coba login pakai cara yang pertama kali kamu daftar.',
    'auth/too-many-requests': 'Kebanyakan percobaan gagal, tunggu sebentar lalu coba lagi.'
  };
  return map[err.code] || ('Gagal: ' + (err.message || err.code));
}

/* ---------- dashboard ---------- */
let userDocUnsub = null, currentUser = null, currentData = null, chatMode = 'chat';

onAuthStateChanged(auth, user => {
  currentUser = user;
  if (userDocUnsub) { userDocUnsub(); userDocUnsub = null; }
  if (!user) {
    $('authScreen').classList.remove('hide');
    $('dash').classList.add('hide');
    return;
  }
  $('authScreen').classList.add('hide');
  $('dash').classList.remove('hide');
  $('whoName').textContent = user.displayName || user.email;
  if (user.photoURL) $('whoImg').src = user.photoURL;
  const isPasswordAccount = user.providerData.some(p => p.providerId === 'password');
  $('verifyBanner').classList.toggle('hide', !isPasswordAccount || user.emailVerified);
  userDocUnsub = onSnapshot(doc(db, 'users', user.uid), snap => {
    currentData = snap.data();
    if (currentData && currentData.theme) { applyTheme(currentData.theme); localStorage.setItem(THEME_KEY, currentData.theme); }
    renderPlan();
  });
});

document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => $(b.dataset.open).showModal());

/* ---------- tema warna (tersimpan per perangkat + ke akunmu) ---------- */
const THEME_KEY = 'lost_pro_theme';
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('#swatches button').forEach(b => b.classList.toggle('on', b.dataset.theme === t));
}
applyTheme(localStorage.getItem(THEME_KEY) || 'blue');
document.querySelectorAll('#swatches button').forEach(b => {
  b.onclick = () => {
    applyTheme(b.dataset.theme);
    localStorage.setItem(THEME_KEY, b.dataset.theme);
    if (currentUser) setDoc(doc(db, 'users', currentUser.uid), { theme: b.dataset.theme }, { merge: true }).catch(() => {});
  };
});

function renderPlan() {
  if (!currentData) return;
  const unlimited = currentData.isOwner || currentData.plan === 'pro';
  $('planBadge').textContent = currentData.isOwner ? 'OWNER' : (currentData.plan === 'pro' ? 'PRO' : 'GRATIS');
  $('planBadge').className = 'plan ' + (unlimited ? 'pro' : 'free');
  $('claimRow').classList.toggle('hide', unlimited);
  if (unlimited) {
    $('limitText').textContent = 'Tanpa batas pesan ✨';
    $('limitFill').style.width = '100%';
  } else {
    const used = currentData.usedDate === todayStr() ? (currentData.usedToday || 0) : 0;
    $('limitText').textContent = `${used} / ${FREE_DAILY_LIMIT} pesan hari ini`;
    $('limitFill').style.width = Math.min(100, (used / FREE_DAILY_LIMIT) * 100) + '%';
  }
}

/* ---------- claim kode pro ----------
   Dilakukan lewat server (netlify/functions/claim.js), bukan langsung dari
   browser, supaya orang tidak bisa curang set dirinya jadi Pro lewat console. */
$('claimBtn').onclick = async () => {
  const code = $('claimInput').value.trim();
  $('claimErr').textContent = '';
  if (!code || !currentUser) return;
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch('/.netlify/functions/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ code })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal klaim kode.');
    $('claimInput').value = '';
  } catch (err) { $('claimErr').textContent = err.message; }
};

/* ---------- mode tools (chat / html) ---------- */
function setMode(m) {
  chatMode = m;
  ['modeChat', 'modeHtml'].forEach(id => $(id).classList.remove('on'));
  $({ chat: 'modeChat', html: 'modeHtml' }[m]).classList.add('on');
}
$('modeChat').onclick = () => setMode('chat');
$('modeHtml').onclick = () => setMode('html');

function addMsg(text, who) {
  const d = document.createElement('div');
  d.className = 'msg ' + who;
  d.textContent = text;
  $('chatlog').appendChild(d);
  $('chatlog').scrollTop = 1e9;
  return d;
}

/* ---------- kirim ke function Netlify (yang memanggil AI dengan API key-mu) ---------- */
$('chatform').addEventListener('submit', async e => {
  e.preventDefault();
  if (chatMode === 'video') return;
  const input = $('chatin'), text = input.value.trim();
  if (!text || !currentUser) return;
  input.value = '';
  addMsg(text, 'me');
  const bubble = addMsg('Mengetik…', 'bot');
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch('/.netlify/functions/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ message: text, mode: chatMode })
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.code === 'limit_reached') {
        bubble.textContent = 'Limit harian kamu habis. Masukkan kode Pro di atas untuk lanjut tanpa batas ya 🙏';
      } else {
        bubble.textContent = 'Gagal: ' + (data.error || 'terjadi kesalahan.');
      }
      return;
    }
    if (chatMode === 'html' && data.reply) {
      bubble.textContent = 'Ini HTML-nya, siap diunduh 👇';
      const blob = new Blob([data.reply], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'buatan-aifad.html';
      a.textContent = '⬇️ Unduh file HTML';
      a.style.cssText = 'display:inline-block;margin-top:6px;background:#fff;color:#182036;padding:6px 14px;border-radius:99px;font-weight:700;align-self:flex-start';
      $('chatlog').appendChild(a);
      $('chatlog').scrollTop = 1e9;
    } else {
      bubble.textContent = data.reply;
    }
  } catch (err) {
    bubble.textContent = 'Koneksi gagal, coba lagi ya.';
  }
});
