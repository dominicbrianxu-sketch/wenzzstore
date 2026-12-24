// Bot Telegram pengatur website (webhook). Hanya melayani ID di TELEGRAM_ADMIN_ID.
// Menu memakai keyboard bawah. Isi tombol & pertanyaan yang sedang berjalan disimpan di KV (key "tg:<chat>").
import { botConfig } from '../_lib/config.js';
import { invoiceView } from '../_lib/notify.js';
import { loadStore, saveStore } from '../_lib/catalog.js';

const MIN_PRICE = 1000, MAX_PRICE = 100000000;
const rupiah = n => 'Rp' + Number(n).toLocaleString('id-ID');
// Sama dengan rumus biaya layanan di create-order.js
const finalPrice = k => k.noFee ? k.price : Math.round(k.price * (1000 + (k.price > 100000 ? 7 : 5)) / 1000);
const btn = (text, data) => ({ text, callback_data: data });
const newId = prefix => prefix + crypto.randomUUID().replaceAll('-', '').slice(0, 6);

function parsePrice(s) {
  const t = String(s).trim().replace(/^rp\.?\s*/i, '');
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(t)) return null;
  const n = Number(t.replace(/[.,]/g, ''));
  return n >= MIN_PRICE && n <= MAX_PRICE ? n : null;
}

function mainMenu(store) {
  return {
    text: `⚙️ Panel ${store.siteName}\nPilih yang mau diatur:`,
    keyboard: [[btn('✏️ Ganti nama web', 'sn')], [btn('📦 Daftar produk', 'ls')], [btn('💰 Daftar harga lengkap', 'h:0')], [btn('➕ Tambah produk', 'np')]]
  };
}
function listMenu(store) {
  return {
    text: '📦 Daftar produk:',
    keyboard: [...store.products.map(p => [btn(`${p.hidden ? '🙈 ' : ''}${p.name}`, `p:${p.id}`)]), [btn('➕ Tambah produk', 'np'), btn('⬅️ Menu', 'm')]]
  };
}
const PER_PAGE = 20;
function priceList(store, page) {
  const all = store.products.flatMap(p => p.packages.map(k => ({ p, k })));
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const n = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  const rows = all.slice(n * PER_PAGE, (n + 1) * PER_PAGE);
  let last;
  const lines = rows.map(({ p, k }) => {
    const head = p !== last ? `\n📦 ${p.name}${p.hidden ? ' (disembunyikan)' : ''}\n` : '';
    last = p;
    return `${head}${k.access === 'Private' ? '👤' : '👥'} ${k.label}: ${rupiah(finalPrice(k))}${k.noFee ? '' : ` (dasar ${rupiah(k.price)})`}`;
  });
  const nav = [...(n > 0 ? [btn('◀️ Sebelumnya', `h:${n - 1}`)] : []), ...(n < pages - 1 ? [btn('Berikutnya ▶️', `h:${n + 1}`)] : [])];
  return {
    text: `💰 Daftar harga (${n + 1}/${pages})\n${lines.join('\n').slice(0, 3800)}\n\nKetuk paket untuk edit atau hapus:`,
    keyboard: [...rows.map(({ p, k }) => [btn(`✏️ ${k.label} · ${rupiah(finalPrice(k))}`, `k:${p.id}:${k.id}`)]), ...(nav.length ? [nav] : []), [btn('⬅️ Menu', 'm')]]
  };
}
function productMenu(p) {
  const status = p.hidden ? 'disembunyikan' : p.packages.length ? 'tampil' : 'belum tampil (belum ada paket)';
  return {
    text: `📦 ${p.name}\nStatus: ${status}\n\nDeskripsi: ${p.desc || '(bawaan website)'}\n\nKeterangan checkout: ${p.note || '-'}\n\nPaket (${p.packages.length}), ketuk untuk edit:`,
    keyboard: [
      ...p.packages.map(k => [btn(`${k.access === 'Private' ? '👤' : '👥'} ${k.label} · ${rupiah(finalPrice(k))}`, `k:${p.id}:${k.id}`)]),
      [btn('➕ Paket Private', `ak:${p.id}:P`), btn('➕ Paket Sharing', `ak:${p.id}:S`)],
      [btn('✏️ Nama', `pn:${p.id}`), btn('📝 Deskripsi', `pd:${p.id}`), btn('ℹ️ Keterangan', `pt:${p.id}`)],
      [btn(p.hidden ? '👁 Tampilkan' : '🙈 Sembunyikan', `ph:${p.id}`), btn('🗑 Hapus', `px:${p.id}`)],
      [btn('⬅️ Daftar produk', 'ls')]
    ]
  };
}
function packageMenu(p, k) {
  const id = `${p.id}:${k.id}`;
  return {
    text: `${p.name}\n${k.label}\n\nAkses: ${k.access}\nDurasi: ${k.duration}${k.perDay ? ' (harga per hari)' : ''}\nHarga di web: ${rupiah(finalPrice(k))}\nHarga dasar: ${rupiah(k.price)}\nBiaya layanan: ${k.noFee ? 'tidak' : 'ya'}`,
    keyboard: [
      [btn('💰 Ubah harga', `kp:${id}`)],
      [btn('✏️ Nama paket', `kl:${id}`), btn('⏱ Durasi', `kd:${id}`)],
      [btn(k.noFee ? 'Aktifkan biaya layanan' : 'Matikan biaya layanan', `kf:${id}`)],
      [btn('🗑 Hapus paket', `kx:${id}`)],
      [btn('⬅️ Kembali', `p:${p.id}`)]
    ]
  };
}
const ask = (question, ctx) => ({ text: `${question}\n\n(Ketik jawabannya lalu kirim.)`, ask: ctx, keyboard: [[btn('❌ Batal', 'm')]] });

const find = (store, pid, kid) => {
  const p = store.products.find(x => x.id === pid);
  return { p, k: p?.packages.find(x => x.id === kid) };
};

// Format: 24-12-2026 14:30 (WIB). Mengembalikan ISO, atau null bila tidak valid.
function parseWib(s) {
  const m = String(s).trim().match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})\s+(\d{1,2})[:.](\d{2})$/);
  if (!m) return null;
  const [d, mo, y, h, mi] = m.slice(1).map(Number);
  const local = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (local.getUTCDate() !== d || local.getUTCMonth() !== mo - 1 || h > 23 || mi > 59) return null;
  return new Date(local.getTime() - 7 * 3600000).toISOString();
}
const askTime = orderId => ask('Kirim waktu baru untuk invoice ini (WIB).\nFormat: 24-12-2026 14:30', `it:${orderId}`);
const invoiceMessage = order => { const v = invoiceView(order); return { text: v.text, html: true, inline: true, keyboard: v.reply_markup.inline_keyboard }; };

// Tombol ditekan
async function onButton(env, data) {
  const store = await loadStore(env);
  const [cmd, pid, arg] = data.split(':');
  if (cmd === 'it') return await env.ORDERS.get(pid) ? askTime(pid) : { text: 'Pesanan tidak ditemukan (data disimpan 30 hari).' };
  if (cmd === 'm') return mainMenu(store);
  if (cmd === 'ls') return listMenu(store);
  if (cmd === 'h') return priceList(store, pid);
  if (cmd === 'sn') return ask(`Nama web sekarang: ${store.siteName}\nKirim nama baru:`, 'sn');
  if (cmd === 'np') return ask('Kirim nama produk baru:', 'np');

  const { p, k } = find(store, pid, arg);
  if (!p) return listMenu(store);
  if (cmd === 'p') return productMenu(p);
  if (cmd === 'pn') return ask(`Nama baru untuk ${p.name}:`, data);
  if (cmd === 'pd') return ask(`Deskripsi baru untuk ${p.name}:`, data);
  if (cmd === 'pt') return ask(`Keterangan checkout baru untuk ${p.name}:`, data);
  if (cmd === 'ak') return ask(`Paket ${arg === 'P' ? 'Private' : 'Sharing'} baru untuk ${p.name}.\nFormat: nama paket | durasi | harga\nContoh: ${p.name} 1 bulan | 1 bulan | 50000\nUntuk paket harian, tulis durasi: harian`, data);
  if (cmd === 'ph') { p.hidden = !p.hidden; await saveStore(env, store); return productMenu(p); }
  if (cmd === 'px') return { text: `Yakin hapus produk ${p.name} beserta semua paketnya?`, keyboard: [[btn('Ya, hapus', `pX:${p.id}`), btn('Batal', `p:${p.id}`)]] };
  if (cmd === 'pX') { store.products = store.products.filter(x => x !== p); await saveStore(env, store); return listMenu(store); }

  if (!k) return productMenu(p);
  if (cmd === 'k') return packageMenu(p, k);
  if (cmd === 'kp') return ask(`Harga dasar ${k.label} sekarang ${rupiah(k.price)}.\nKirim harga DASAR baru (angka saja).${k.noFee ? '' : ' Biaya layanan otomatis ditambahkan di web.'}`, data);
  if (cmd === 'kl') return ask(`Nama baru untuk paket ${k.label}:`, data);
  if (cmd === 'kd') return ask(`Durasi baru untuk ${k.label} (mis. 1 bulan, atau harian):`, data);
  if (cmd === 'kf') { k.noFee = !k.noFee; await saveStore(env, store); return packageMenu(p, k); }
  if (cmd === 'kx') return { text: `Yakin hapus paket ${k.label}?`, keyboard: [[btn('Ya, hapus', `kX:${p.id}:${k.id}`), btn('Batal', `k:${p.id}:${k.id}`)]] };
  if (cmd === 'kX') { p.packages = p.packages.filter(x => x !== k); await saveStore(env, store); return productMenu(p); }
  return mainMenu(store);
}

// Balasan teks untuk pertanyaan bot
async function onAnswer(env, ctx, value) {
  const store = await loadStore(env);
  const [cmd, pid, arg] = ctx.split(':');
  const retry = msg => ask(`❌ ${msg}`, ctx);
  if (cmd === 'it') {
    const raw = await env.ORDERS.get(pid);
    if (!raw) return { text: 'Pesanan tidak ditemukan (data disimpan 30 hari).' };
    const iso = parseWib(value);
    if (!iso) return retry('Format salah. Contoh: 24-12-2026 14:30');
    const order = JSON.parse(raw);
    order.invoiceTime = iso; // createdAt asli tetap disimpan
    // Masa simpan tetap 30 hari sejak pesanan dibuat.
    const expiration = Math.max(Math.floor(Date.parse(order.createdAt) / 1000) + 2592000, Math.floor(Date.now() / 1000) + 120);
    await env.ORDERS.put(pid, JSON.stringify(order), { expiration });
    return invoiceMessage(order);
  }
  const done = async view => { await saveStore(env, store); return { ...view, text: `✅ Tersimpan.\n\n${view.text}` }; };
  const oneLine = value.replace(/\s+/g, ' ');
  const nameTaken = (name, self) => store.products.some(x => x !== self && x.name.toLowerCase() === name.toLowerCase());
  const labelTaken = (p, access, label, self) => p.packages.some(x => x !== self && x.access === access && x.label.toLowerCase() === label.toLowerCase());

  if (cmd === 'sn') {
    if (oneLine.length > 40) return retry('Maksimal 40 karakter. Kirim lagi:');
    store.siteName = oneLine;
    return done(mainMenu(store));
  }
  if (cmd === 'np') {
    if (oneLine.length > 60) return retry('Maksimal 60 karakter. Kirim lagi:');
    if (nameTaken(oneLine)) return retry('Nama produk sudah ada. Kirim nama lain:');
    const p = { id: newId('p'), base: '', name: oneLine, desc: '', note: '', hidden: false, packages: [] };
    store.products.push(p);
    return done(productMenu(p));
  }

  const { p, k } = find(store, pid, arg);
  if (!p) return listMenu(store);
  if (cmd === 'pn') {
    if (oneLine.length > 60 || nameTaken(oneLine, p)) return retry('Nama terlalu panjang atau sudah dipakai. Kirim lagi:');
    p.name = oneLine;
    return done(productMenu(p));
  }
  if (cmd === 'pd' || cmd === 'pt') {
    if (value.length > 600) return retry('Maksimal 600 karakter. Kirim lagi:');
    p[cmd === 'pd' ? 'desc' : 'note'] = value;
    return done(productMenu(p));
  }
  if (cmd === 'ak') {
    const access = arg === 'P' ? 'Private' : 'Sharing';
    const [label, duration, rawPrice, extra] = oneLine.split('|').map(s => s.trim());
    const price = parsePrice(rawPrice || '');
    if (!label || !duration || !price || extra !== undefined || label.length > 100 || duration.length > 30) return retry('Format salah. Kirim: nama paket | durasi | harga (minimal 1000)');
    if (labelTaken(p, access, label)) return retry('Nama paket sudah ada. Kirim dengan nama lain:');
    p.packages.push({ id: newId('k'), access, label, duration, price, noFee: false, perDay: duration.toLowerCase() === 'harian' });
    return done(productMenu(p));
  }

  if (!k) return productMenu(p);
  if (cmd === 'kp') {
    const price = parsePrice(value);
    if (!price) return retry(`Harga harus angka ${rupiah(MIN_PRICE)} - ${rupiah(MAX_PRICE)}. Kirim lagi:`);
    k.price = price;
  } else if (cmd === 'kl') {
    if (oneLine.length > 100 || labelTaken(p, k.access, oneLine, k)) return retry('Nama terlalu panjang atau sudah dipakai. Kirim lagi:');
    k.label = oneLine;
  } else if (cmd === 'kd') {
    if (oneLine.length > 30) return retry('Maksimal 30 karakter. Kirim lagi:');
    k.duration = oneLine;
    k.perDay = oneLine.toLowerCase() === 'harian';
  } else return mainMenu(store);
  return done(packageMenu(p, k));
}

async function tg(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${botConfig(env).token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!res.ok) console.error('telegram', method, res.status, await res.text());
}
// Cadangan di memori, karena KV bisa terlambat terbaca beberapa detik.
const recent = new Map();
async function loadState(env, chatId) {
  let saved = null;
  try { saved = JSON.parse(await env.ORDERS.get(`tg:${chatId}`)); } catch { /* kosong */ }
  const local = recent.get(chatId);
  return (local && (!saved || local.at >= saved.at) ? local : saved) || { map: {}, ask: null };
}
async function saveState(env, chatId, state) {
  recent.set(chatId, state);
  try { await env.ORDERS.put(`tg:${chatId}`, JSON.stringify(state), { expirationTtl: 2592000 }); } catch (e) { console.error('state', e); }
}

async function send(env, chatId, view) {
  const body = { chat_id: chatId, text: view.text, ...(view.html ? { parse_mode: 'HTML' } : {}) };
  if (view.inline) {
    body.reply_markup = { inline_keyboard: view.keyboard }; // invoice: tombol menempel di pesan
  } else if (view.keyboard) {
    const map = {};
    const keyboard = view.keyboard.map(row => row.map(b => {
      let label = b.text;
      for (let i = 2; label in map; i++) label = `${b.text} (${i})`;
      map[label] = b.callback_data;
      return { text: label };
    }));
    body.reply_markup = { keyboard, resize_keyboard: true, is_persistent: true };
    await saveState(env, chatId, { map, ask: view.ask || null, at: Date.now() });
  }
  await tg(env, 'sendMessage', body);
}

export async function onRequestPost({ request, env }) {
  if (!env.ORDERS) return new Response('Not configured', { status: 503 });
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== botConfig(env).secret) return new Response('Forbidden', { status: 403 });
  let chatId;
  try {
    const update = await request.json();
    const cb = update.callback_query;
    const msg = cb ? cb.message : update.message;
    const from = cb ? cb.from : msg?.from;
    if (!msg || !from || msg.chat.type !== 'private') return new Response('OK');
    chatId = msg.chat.id;
    if (cb) await tg(env, 'answerCallbackQuery', { callback_query_id: cb.id });

    const admins = botConfig(env).owner.split(',').map(s => s.trim()).filter(Boolean);
    if (!admins.includes(String(from.id))) {
      await send(env, chatId, { text: `Akses ditolak. ID Telegram kamu: ${from.id}` });
    } else {
      let view;
      if (cb) {
        view = await onButton(env, cb.data);
      } else {
        const text = (msg.text || '').trim();
        const state = await loadState(env, chatId);
        if (text.startsWith('/')) view = mainMenu(await loadStore(env));
        else if (Object.hasOwn(state.map, text)) view = await onButton(env, state.map[text]);
        else if (state.ask && text) view = await onAnswer(env, state.ask, text);
        else view = mainMenu(await loadStore(env));
      }
      await send(env, chatId, view);
      // Setelah invoice, kembalikan keyboard menu (sekaligus mengakhiri pertanyaan yang berjalan).
      if (view.inline) await send(env, chatId, mainMenu(await loadStore(env)));
    }
  } catch (e) {
    console.error('telegram bot error', e);
    if (chatId) await send(env, chatId, { text: 'Terjadi kesalahan. Ketik /menu lalu coba lagi.' }).catch(() => {});
  }
  return new Response('OK'); // selalu 200 agar Telegram tidak mengirim ulang
}

// Buka /api/telegram di browser sekali untuk menyambungkan bot ke website ini.
export async function onRequestGet({ request, env }) {
  const { token, secret } = botConfig(env);
  const url = `${new URL(request.url).origin}/api/telegram`;
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ['message', 'callback_query'] })
  });
  const ok = res.ok && !!env.ORDERS;
  return new Response(ok ? 'Bot tersambung. Kirim /start ke bot di Telegram.' : !env.ORDERS ? 'KV ORDERS belum dipasang di Cloudflare.' : 'Gagal menyambungkan. Periksa token bot.', {
    status: ok ? 200 : 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
