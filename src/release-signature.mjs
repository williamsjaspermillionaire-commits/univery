// Vite's production entry assets change when a new app build is deployed.
// Ignore unhashed dev assets, cross-origin resources and unrelated stylesheet links.
export function releaseSignature(doc, origin) {
  const assets = new Set();
  const selectors = ['script[type="module"][src]', 'link[rel="stylesheet"][href]'];
  for (const selector of selectors) {
    for (const element of doc.querySelectorAll(selector)) {
      try {
        const url = new URL(element.getAttribute(selector.startsWith('script') ? 'src' : 'href'), origin);
        if (url.origin !== origin || !/^\/assets\/index-[A-Za-z0-9_-]+\.(?:js|css)$/.test(url.pathname)) continue;
        assets.add(url.pathname);
      } catch (_) { /* Non-entry asset. */ }
    }
  }
  const entries = [...assets].sort();
  return entries.some(path => path.endsWith('.js')) && entries.some(path => path.endsWith('.css'))
    ? entries.join('|') : null;
}
export function hasNewRelease(current, latest) {
  return typeof current === 'string' && typeof latest === 'string' && current !== latest;
}
