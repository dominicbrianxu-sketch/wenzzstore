// WENZZSTORE - Checkout otomatis iPaymu (Cloudflare Pages Function)
// Harga dihitung di server. Harga dari browser tidak pernah dipercaya.
// SEMUA respons dari endpoint ini selalu JSON (tidak pernah HTML).

// Biaya layanan ditambahkan ke harga dasar, kecuali paket bertanda noFee: true (X Premium: harga sudah final).
// Harga dasar <= 100.000 -> 0,5% ; harga dasar di atas 100.000 -> 0,7%. Ubah angka di bawah bila perlu.
const FEE_LOW_PERMILLE = 5;   // 0,5%
const FEE_HIGH_PERMILLE = 7;  // 0,7%
const FEE_THRESHOLD = 100000;
const finalPrice = p => (p.noFee ? p.price : Math.round(p.price * (1000 + (p.price > FEE_THRESHOLD ? FEE_HIGH_PERMILLE : FEE_LOW_PERMILLE)) / 1000));
const MAX_DAYS = 30;     // batas lama sewa paket harian
const MAX_QTY = 10;      // batas jumlah untuk paket biasa

const CATALOG = {
  'Telegram Premium': {
    Private: [
      { label: 'Telegram Premium Gift 3 bulan', duration: '3 bulan', price: 259000 },
      { label: 'Telegram Premium Gift 6 bulan', duration: '6 bulan', price: 369000 },
      { label: 'Telegram Premium Gift 12 bulan', duration: '12 bulan', price: 599000 }
    ]
  },
  'Netflix Premium': {
    Private: [
      { label: 'Netflix Standard 1 bulan — Private', duration: '1 bulan', price: 120000 },
      { label: 'Netflix Standard 2 bulan — Private', duration: '2 bulan', price: 240000 },
      { label: 'Netflix Standard 6 bulan — Private', duration: '6 bulan', price: 720000 }
    ],
    Sharing: [{ label: 'Netflix 1 bulan — Sharing', duration: '1 bulan', price: 35000 }]
  },
  'Spotify Premium': {
    Private: [{ label: 'Spotify Premium Standard 1 bulan', duration: '1 bulan', price: 60000 }]
  },
  'ChatGPT Premium': {
    Private: [
      { label: 'ChatGPT Plus 1 bulan', duration: '1 bulan', price: 349000 },
      { label: 'ChatGPT Plus 2 bulan', duration: '2 bulan', price: 700000 },
      { label: 'ChatGPT Plus 3 bulan', duration: '3 bulan', price: 1000000 }
    ]
  },
  'X Premium': {
    Private: [
      { label: 'X Premium 1 bulan', duration: '1 bulan', price: 80475, noFee: true },
      { label: 'X Premium 2 bulan', duration: '2 bulan', price: 151050, noFee: true },
      { label: 'X Premium 3 bulan', duration: '3 bulan', price: 201400, noFee: true }
    ]
  },
  'VIU Premium': {
    Private: [{ label: 'VIU Premium 1 bulan — Private', duration: '1 bulan', price: 35000 }],
    Sharing: [{ label: 'VIU Premium 1 bulan — Sharing', duration: '1 bulan', price: 18000 }]
  },
  'YouTube Premium': {
    Private: [
      { label: 'YouTube Premium Harian', duration: 'harian', price: 5000, perDay: true },
      { label: 'YouTube Premium 1 bulan', duration: '1 bulan', price: 100000 },
      { label: 'YouTube Premium 3 bulan', duration: '3 bulan', price: 300000 },
      { label: 'YouTube Premium 6 bulan', duration: '6 bulan', price: 600000 }
    ]
  },
  'iQIYI Premium': {
    Private: [{ label: 'iQIYI Standard VIP 1 bulan — Private', duration: '1 bulan', price: 50000 }],
    Sharing: [{ label: 'iQIYI Standard VIP 1 bulan — Sharing', duration: '1 bulan', price: 20000 }]
  },
  'Canva Pro': {
    Private: [
      { label: 'Canva Pro 1 bulan — Private', duration: '1 bulan', price: 95000 },
      { label: 'Canva Pro 3 bulan — Private', duration: '3 bulan', price: 285000 },
      { label: 'Canva Pro 6 bulan — Private', duration: '6 bulan', price: 570000 }
    ],
    Sharing: [{ label: 'Canva Pro 1 bulan — Sharing', duration: '1 bulan', price: 25000 }]
  },
  'Disney+ Premium': {
    Private: [
      { label: 'Disney+ Premium Harian — Private', duration: 'harian', price: 10000, perDay: true },
      { label: 'Disney+ Premium 1 bulan — Private', duration: '1 bulan', price: 119000 },
      { label: 'Disney+ Premium 2 bulan — Private', duration: '2 bulan', price: 238000 },
      { label: 'Disney+ Premium 6 bulan — Private', duration: '6 bulan', price: 714000 }
    ],
    Sharing: [{ label: 'Disney+ Premium 1 bulan — Sharing', duration: '1 bulan', price: 35000 }]
  }
};
const ACCESS_TYPES = ['Private', 'Sharing'];
const ORDER_TTL = 60 * 60 * 24 * 30;
const RATE_LIMIT_MAX = 8;       // maks. pesanan per IP
const RATE_LIMIT_WINDOW = 600;  // dalam 10 menit

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
// ID baru selalu "lebih kecil" dari ID lama -> daftar KV (urut abjad) menampilkan pesanan TERBARU lebih dulu.
function newOrderId() {
  const reversed = String(9999999999999 - Date.now()).padStart(13, '0');
  return `WZ${reversed}${crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
}
async function rateLimited(env, request) {
  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const key = `rl:${ip}`;
    const count = Number(await env.ORDERS.get(key)) || 0;
    if (count >= RATE_LIMIT_MAX) return true;
    await env.ORDERS.put(key, String(count + 1), { expirationTtl: RATE_LIMIT_WINDOW });
  } catch (e) { console.error('rate limit error', e); }
  return false;
}
async function saveOrder(env, order) {
  await env.ORDERS.put(order.orderId, JSON.stringify(order), { expirationTtl: ORDER_TTL });
}

// Diagnostik aman: tidak membuat pesanan dan tidak memanggil iPaymu.
export async function onRequestGet({ env }) {
  const environment = String(env.IPAYMU_ENV || '').trim().toLowerCase();
  const va = String(env.IPAYMU_VA || '').trim();
  const key = String(env.IPAYMU_API_KEY || '').trim();
  return json({
    ok: true, endpoint: 'create-order', method: 'POST',
    kvBound: !!env.ORDERS,
    ipaymuConfigured: !!(va && key && ['sandbox', 'production'].includes(environment)),
    environment: environment || null,
    // Untuk mencocokkan dengan dashboard iPaymu (aman: hanya 4 digit akhir VA & panjang karakter)
    vaLast4: va ? va.slice(-4) : null,
    vaLength: va.length,
    apiKeyLength: key.length,
    hadWhitespace: va !== String(env.IPAYMU_VA || '') || key !== String(env.IPAYMU_API_KEY || '')
  });
}

export async function onRequestPost({ request, env }) {
  let order = null;
  try {
    if (!env.ORDERS) return json({ error: 'Server belum siap (KV ORDERS belum dikonfigurasi). Hubungi admin.' }, 503);
    const environment = String(env.IPAYMU_ENV || '').trim().toLowerCase();
    const VA = String(env.IPAYMU_VA || '').trim();          // trim: hilangkan spasi/baris baru yang ikut tersalin
    const API_KEY = String(env.IPAYMU_API_KEY || '').trim();
    if (!VA || !API_KEY || !['sandbox', 'production'].includes(environment)) {
      return json({ error: 'Pembayaran belum aktif (konfigurasi iPaymu belum lengkap). Hubungi admin.' }, 503);
    }

    let input;
    try { input = await request.json(); } catch { return json({ error: 'Format permintaan tidak valid.' }, 400); }
    if (!input || typeof input !== 'object') return json({ error: 'Format permintaan tidak valid.' }, 400);
    if (input.website) return json({ error: 'Permintaan ditolak.' }, 400); // honeypot anti-bot

    const product = String(input.product || '').trim();
    const packageLabel = String(input.packageLabel || '').trim();
    const duration = String(input.duration || '').trim();
    const accessType = String(input.accessType || '').trim();
    const qty = Number(input.qty);
    const name = String(input.name || '').trim();
    const contactType = String(input.contactType || 'whatsapp').trim().toLowerCase();
    const phone = String(input.phone || '').replace(/[^0-9]/g, '');
    const telegram = String(input.telegram || '').trim().replace(/^@+/, '').replace(/^(https?:\/\/)?t\.me\//i, '');
    const email = String(input.email || '').trim().toLowerCase();

    const selected = CATALOG[product]?.[accessType]?.find(p => p.label === packageLabel && p.duration === duration);
    if (!selected) return json({ error: 'Paket tidak tersedia. Muat ulang halaman lalu pilih paket kembali.' }, 400);
    const unitPrice = finalPrice(selected);
    if (input.packagePrice !== undefined && Number(input.packagePrice) !== unitPrice) {
      return json({ error: 'Harga paket berubah. Muat ulang halaman lalu pilih paket kembali.' }, 409);
    }
    if (!ACCESS_TYPES.includes(accessType)) return json({ error: 'Pilih jenis akses terlebih dahulu.' }, 400);
    const maxQty = selected.perDay ? MAX_DAYS : MAX_QTY;
    if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) {
      return json({ error: selected.perDay ? `Lama sewa harus 1 sampai ${MAX_DAYS} hari.` : `Jumlah pesanan harus 1 sampai ${MAX_QTY}.` }, 400);
    }
    if (!name || name.length > 100) return json({ error: 'Nama lengkap wajib diisi (maks. 100 karakter).' }, 400);
    if (!['whatsapp', 'telegram'].includes(contactType)) return json({ error: 'Pilih kontak WhatsApp atau Telegram.' }, 400);
    if (contactType === 'whatsapp' && (phone.length < 8 || phone.length > 15)) return json({ error: 'Nomor WhatsApp tidak valid.' }, 400);
    if (contactType === 'telegram' && !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(telegram)) return json({ error: 'Username Telegram tidak valid (5-32 karakter: huruf, angka, garis bawah).' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) return json({ error: 'Alamat email tidak valid.' }, 400);

    const total = unitPrice * qty;
    if (!Number.isSafeInteger(total) || total < 1000 || total > 100000000) return json({ error: 'Total pembayaran di luar batas.' }, 400);

    if (await rateLimited(env, request)) return json({ error: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.' }, 429);

    const orderId = newOrderId();
    const origin = new URL(request.url).origin;
    order = {
      orderId, product, packageLabel, duration, accessTypeRequested: accessType, qty,
      unitPrice, basePrice: selected.price, perDay: !!selected.perDay,
      total, name, contactType,
      phone: contactType === 'whatsapp' ? phone : '',
      telegram: contactType === 'telegram' ? telegram : '',
      email,
      status: 'CREATING_PAYMENT', paymentProvider: 'iPaymu', createdAt: new Date().toISOString()
    };
    // Simpan dulu agar callback yang datang cepat tetap menemukan pesanan.
    await saveOrder(env, order);

    const body = {
      product: [`WENZZSTORE - ${product} - ${packageLabel}${selected.perDay ? ` (${qty} hari)` : ''}`],
      qty: [String(qty)],
      price: [String(unitPrice)],
      description: [`Pesanan ${orderId}`],
      buyerName: name, ...(phone && contactType === 'whatsapp' ? { buyerPhone: phone } : {}), buyerEmail: email,
      returnUrl: `${origin}/payment-status.html?ref=${encodeURIComponent(orderId)}`,
      notifyUrl: `${origin}/api/ipaymu/callback`,
      cancelUrl: `${origin}/payment-status.html?ref=${encodeURIComponent(orderId)}&cancel=1`,
      referenceId: orderId
    };
    const bodyText = JSON.stringify(body);
    const bodyHash = await sha256Hex(bodyText);
    const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
    const signature = await hmacHex(API_KEY, `POST:${VA}:${bodyHash}:${API_KEY}`);
    const apiBase = environment === 'sandbox' ? 'https://sandbox.ipaymu.com/api/v2' : 'https://my.ipaymu.com/api/v2';

    let paymentResponse, rawText;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      paymentResponse = await fetch(`${apiBase}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', va: VA, signature, timestamp },
        body: bodyText,
        signal: ctrl.signal
      });
      rawText = await paymentResponse.text();
      clearTimeout(timer);
    } catch (e) {
      console.error('iPaymu fetch failed', String(e));
      order.status = 'PAYMENT_CREATION_FAILED';
      order.paymentError = 'Tidak dapat terhubung ke iPaymu.';
      await saveOrder(env, order);
      return json({ error: 'Tidak dapat terhubung ke iPaymu. Coba lagi sebentar lagi.', referenceId: orderId }, 424);
    }

    let data = null;
    try { data = JSON.parse(rawText); } catch { /* bukan JSON */ }
    const paymentUrl = data?.Data?.Url;
    if (!paymentResponse.ok || !data || data.Status !== 200 || typeof paymentUrl !== 'string' || !/^https:\/\//i.test(paymentUrl)) {
      const reason = String(data?.Message || `HTTP ${paymentResponse.status}`).slice(0, 300);
      console.error('iPaymu payment creation failed', paymentResponse.status, reason);
      order.status = 'PAYMENT_CREATION_FAILED';
      order.paymentError = reason;
      await saveOrder(env, order);
      const res = { error: 'iPaymu belum bisa membuat tagihan. Coba lagi atau hubungi admin.', referenceId: orderId };
      if (environment === 'sandbox') res.detail = reason;
      return json(res, 424);
    }

    // Jangan menimpa status PAID bila callback sudah masuk lebih dulu.
    let latest = order;
    try { const raw = await env.ORDERS.get(orderId); if (raw) latest = JSON.parse(raw); } catch { /* pakai order lokal */ }
    latest.paymentUrl = paymentUrl;
    latest.paymentCreatedAt = new Date().toISOString();
    if (latest.status !== 'PAID') latest.status = 'AWAITING_PAYMENT';
    await saveOrder(env, latest);
    return json({ ok: true, referenceId: orderId, total, paymentUrl });
  } catch (error) {
    console.error('WENZZSTORE create-order error', error);
    try {
      if (order && env.ORDERS) {
        const raw = await env.ORDERS.get(order.orderId);
        const cur = raw ? JSON.parse(raw) : order;
        if (cur.status !== 'PAID') { cur.status = 'PAYMENT_CREATION_FAILED'; await saveOrder(env, cur); }
      }
    } catch (e) { console.error('could not mark failed', e); }
    return json({ error: 'Terjadi kesalahan di server. Silakan coba lagi.' }, 500);
  }
}

// Method lain -> JSON, bukan HTML.
export async function onRequest() {
  return json({ error: 'Method tidak didukung.' }, 405);
}
