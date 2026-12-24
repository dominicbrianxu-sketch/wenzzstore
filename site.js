// Mengambil katalog & nama web dari server, lalu mengganti nama web di halaman.
window.storeData = fetch('/api/catalog', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
  .then(r => r.ok ? r.json() : null)
  .then(d => d && Array.isArray(d.products) ? d : null)
  .catch(() => null);

window.storeData.then(d => {
  if (!d || d.siteName === 'WENZZSTORE') return;
  const apply = () => {
    // Domain (wenzzstore.my.id) sengaja tidak diganti.
    const fix = s => s.replace(/wenz{1,2} ?store(?!\.my\.id)/gi, () => d.siteName);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: n => /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    for (let n; (n = walker.nextNode());) n.nodeValue = fix(n.nodeValue);
    document.title = fix(document.title);
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = fix(meta.content);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
});
