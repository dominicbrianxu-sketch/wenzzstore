// Kirim invoice pesanan ke admin lewat bot Telegram. Kegagalan di sini tidak boleh mengganggu pesanan.
import { botConfig } from './config.js';
const rupiah = n => 'Rp' + Number(n).toLocaleString('id-ID');

export function invoiceView(order, paid = order.status === 'PAID') {
  const tele = order.contactType === 'telegram';
  const waNumber = String(order.phone || '').replace(/^0/, '62');
  // Data dari pembeli di-escape karena pesan memakai format HTML Telegram.
  const e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const time = iso => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(iso)) + ' WIB';
  const line = '━━━━━━━━━━━━━━━━━━';
  const text = [
    `🧾 <b>INVOICE ${e(String(order.siteName || 'WENZZSTORE').toUpperCase())}</b>`,
    line,
    `No. Invoice : <code>${e(order.orderId)}</code>`,
    `Tanggal : ${time(order.invoiceTime || order.createdAt)}${order.invoiceTime ? ' (disesuaikan admin)' : ''}`,
    `Status : <b>${paid ? '✅ LUNAS' : '⏳ MENUNGGU PEMBAYARAN'}</b>`,
    ...(paid && order.paidAt ? [`Dibayar : ${time(order.paidAt)}`] : []),
    ...(paid && order.paymentChannel ? [`Metode : ${e(order.paymentChannel)}`] : []),
    '',
    '👤 <b>PEMBELI</b>',
    `Nama : ${e(order.name)}`,
    tele ? `Telegram : @${e(order.telegram)}` : `WhatsApp : ${e(order.phone)}`,
    `Email : ${e(order.email)}`,
    '',
    '📦 <b>RINCIAN PESANAN</b>',
    `Produk : ${e(order.product)}`,
    `Paket : ${e(order.packageLabel)}`,
    `Akses : ${e(order.accessTypeRequested)}`,
    `Jumlah : ${e(order.qty)}${order.perDay ? ' hari' : ''}`,
    `Harga satuan : ${rupiah(order.unitPrice)}`,
    line,
    `💰 <b>TOTAL : ${rupiah(order.total)}</b>`
  ].join('\n');
  const reply_markup = { inline_keyboard: [[{ text: '💬 Chat pembeli', url: tele ? `https://t.me/${order.telegram}` : `https://wa.me/${waNumber}` }], [{ text: '🕒 Ubah waktu', callback_data: `it:${order.orderId}` }]] };
  return { text, reply_markup };
}

export async function notifyAdmin(env, order, paid = false) {
  const admins = botConfig(env).owner.split(',').map(s => s.trim()).filter(Boolean);
  if (!botConfig(env).token || !admins.length) return;
  const { text, reply_markup } = invoiceView(order, paid);
  await Promise.all(admins.map(async chat_id => {
    try {
      const res = await fetch(`https://api.telegram.org/bot${botConfig(env).token}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', reply_markup }), signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) console.error('notify admin failed', res.status);
    } catch (e) { console.error('notify admin error', e?.name); }
  }));
}
