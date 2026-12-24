// Katalog & nama web. Disimpan di KV (binding ORDERS, key "catalog") dan diubah lewat bot Telegram.
// Selama belum pernah diubah lewat bot, data bawaan di bawah yang dipakai.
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
      { label: 'ChatGPT Plus 1 bulan', duration: '1 bulan', price: 375000 },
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
      { label: 'YouTube Premium 3 bulan', duration: '3 bulan', price: 375032 },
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
const NOTES = {
  "Telegram Premium": "Gift Premium resmi Telegram. Fitur Premium melekat pada akun penerima. Produk Gift hanya tersedia sebagai Private.",
  "Netflix Premium": "Private mengikuti paket personal. Sharing hanya ditawarkan untuk skema akses yang tersedia dan sesuai ketentuan layanan.",
  "Spotify Premium": "Langganan Standard personal. Paket multiakun Spotify memiliki ketentuan rumah tangga; karena itu opsi Sharing pihak ketiga tidak ditampilkan.",
  "ChatGPT Premium": "Langganan ChatGPT personal. Akun bersama tidak ditawarkan; paket resmi individu memiliki harga tersendiri. API tidak termasuk.",
  "X Premium": "Langganan X personal. Akses sharing tidak ditawarkan.",
  "VIU Premium": "Paket VIP mengikuti stok dan masa aktif supplier. Sharing hanya tersedia jika metode akun dan ketentuan supplier mengizinkan.",
  "YouTube Premium": "Langganan personal. Pilih paket Harian (isi sendiri jumlah harinya, maks. 30 hari) atau Bulanan.",
  "iQIYI Premium": "Standard VIP. Sharing hanya tersedia untuk skema akses yang disediakan supplier dan sesuai ketentuan layanan.",
  "Canva Pro": "Canva Pro personal. Opsi Sharing hanya berupa akses tim yang sah dan sesuai ketentuan paket Canva.",
  "Disney+ Premium": "Paket mengikuti wilayah, jumlah layar, dan stok supplier. Sharing hanya ditawarkan sesuai ketentuan paket. Paket Harian tersedia di akses Private (1–30 hari)."
};

export const DEFAULT_SITE_NAME = 'WENZZSTORE';
export const CATALOG_KEY = 'catalog';

export function defaultStore() {
  return {
    siteName: DEFAULT_SITE_NAME,
    products: Object.entries(CATALOG).map(([name, access], i) => ({
      id: `p${i + 1}`, base: name, name, desc: '', note: NOTES[name] || '', hidden: false,
      packages: Object.entries(access).flatMap(([type, list]) => list.map(x => ({ ...x, access: type })))
        .map((x, j) => ({ id: `k${j + 1}`, access: x.access, label: x.label, duration: x.duration, price: x.price, noFee: !!x.noFee, perDay: !!x.perDay }))
    }))
  };
}
export async function loadStore(env) {
  const raw = env.ORDERS ? await env.ORDERS.get(CATALOG_KEY) : null;
  return raw ? JSON.parse(raw) : defaultStore();
}
export async function saveStore(env, store) {
  await env.ORDERS.put(CATALOG_KEY, JSON.stringify(store));
}
