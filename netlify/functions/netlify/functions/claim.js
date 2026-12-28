// Klaim kode Pro — dilakukan di server (bukan dari browser) supaya kode
// benar-benar sekali-pakai dan tidak bisa dipalsukan lewat console.
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
  });
}
const db = admin.firestore();

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let uid;
  try {
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.replace('Bearer ', '');
    uid = (await admin.auth().verifyIdToken(token)).uid;
  } catch (e) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Token tidak valid, silakan login ulang.' }) };
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (e) { body = {}; }
  const code = (body.code || '').trim();
  if (!code) return { statusCode: 400, body: JSON.stringify({ error: 'Kode kosong.' }) };

  try {
    await db.runTransaction(async tx => {
      const codeRef = db.collection('redeemCodes').doc(code);
      const snap = await tx.get(codeRef);
      if (!snap.exists) throw new Error('Kode tidak ditemukan.');
      if (snap.data().used) throw new Error('Kode ini sudah pernah dipakai.');
      tx.update(codeRef, { used: true, usedBy: uid, usedAt: admin.firestore.FieldValue.serverTimestamp() });
      tx.set(db.collection('users').doc(uid), { plan: 'pro' }, { merge: true });
    });
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: e.message }) };
  }
};
