// Katalog publik untuk website (tanpa data rahasia).
import { loadStore, defaultStore } from '../_lib/catalog.js';

export async function onRequestGet({ env }) {
  let store;
  try { store = await loadStore(env); } catch (e) { console.error('catalog error', e); store = defaultStore(); }
  return new Response(JSON.stringify({ siteName: store.siteName, products: store.products.filter(p => !p.hidden) }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
