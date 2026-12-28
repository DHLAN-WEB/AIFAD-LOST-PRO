// Fungsi server ini yang benar-benar memanggil AI (pakai API key milikmu).
// Kenapa di server, bukan langsung dari browser: supaya ANTHROPIC_API_KEY
// tidak pernah terlihat/dicuri orang lain dari kode halaman, dan supaya
// batas pesan harian tidak bisa dicurangi dari console browser.
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
  });
}
const db = admin.firestore();
const FREE_DAILY_LIMIT = parseInt(process.env.FREE_DAILY_LIMIT || '15', 10);
const OWNER_EMAIL = process.env.OWNER_EMAIL || '';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let uid, email;
  try {
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.replace('Bearer ', '');
    const decoded = await admin.auth().verifyIdToken(token);
    uid = decoded.uid;
    email = decoded.email;
  } catch (e) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Token tidak valid, silakan login ulang.' }) };
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (e) { body = {}; }
  const { message, mode } = body;
  if (!message || typeof message !== 'string' || message.length > 2000) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Pesan tidak valid.' }) };
  }

  const today = new Date().toISOString().slice(0, 10);
  const userRef = db.collection('users').doc(uid);
  const isOwner = !!OWNER_EMAIL && email === OWNER_EMAIL;

  if (!isOwner) {
    const allowed = await db.runTransaction(async tx => {
      const snap = await tx.get(userRef);
      const data = snap.exists ? snap.data() : {};
      if (data.plan === 'pro') return true;
      const usedToday = data.usedDate === today ? (data.usedToday || 0) : 0;
      if (usedToday >= FREE_DAILY_LIMIT) return false;
      tx.set(userRef, { usedToday: usedToday + 1, usedDate: today }, { merge: true });
      return true;
    });
    if (!allowed) {
      return { statusCode: 429, body: JSON.stringify({ error: 'Limit harian habis.', code: 'limit_reached' }) };
    }
  }

  const persona = mode === 'html'
    ? "Kamu AIFAD. Buat SATU dokumen HTML lengkap dan valid sesuai permintaan pengguna, mulai dari <!DOCTYPE html>, dengan CSS/JS di dalam file yang sama. Balas HANYA kode HTML-nya saja, tanpa penjelasan dan tanpa markdown code fence."
    : "Kamu bernama AIFAD, asisten AI ramah di web pribadi milik Fadhlan. Balas singkat, hangat, jelas, dalam Bahasa Indonesia, emoji secukupnya saja. Jangan pernah bantu hal ilegal seperti meretas, bug WhatsApp, DDoS, RAT, atau alat serupa — tolak itu dengan sopan dan tetap ramah.";

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5',
        max_tokens: mode === 'html' ? 4000 : 600,
        system: persona,
        messages: [{ role: 'user', content: message }]
      })
    });
    const json = await r.json();
    if (!r.ok) {
      return { statusCode: 502, body: JSON.stringify({ error: (json.error && json.error.message) || 'AI API error.' }) };
    }
    const text = (json.content || []).map(c => c.text || '').join('');
    return { statusCode: 200, body: JSON.stringify({ reply: text }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Server error: ' + e.message }) };
  }
};
