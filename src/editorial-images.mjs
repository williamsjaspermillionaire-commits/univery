import { decode, isBlurhashValid } from 'blurhash';

// Dimensions are capped: placeholders never allocate a full-resolution canvas.
export function decodeImagePlaceholder(hash) {
  if (!isBlurhashValid(String(hash || '')).result) return null;
  return { width: 32, height: 20, pixels: decode(hash, 32, 20) };
}

const hydrated = new WeakSet();
export function hydrateEditorialImages(root) {
  root.querySelectorAll('img[data-univery-image]').forEach(image => {
    if (hydrated.has(image)) return;
    hydrated.add(image);
    const frame = image.parentElement;
    frame.dataset.imageState = 'loading';
    const fallback = document.createElement('span');
    fallback.className = 'editorial-image-fallback';
    fallback.setAttribute('role', 'img');
    fallback.setAttribute('aria-label', (image.alt || 'Photo') + '. Image unavailable.');
    fallback.textContent = 'Photo unavailable';
    fallback.hidden = true;
    frame.append(fallback);
    if (image.dataset.blurhash) {
      try {
        const placeholder = decodeImagePlaceholder(image.dataset.blurhash);
        if (placeholder) {
          const canvas = document.createElement('canvas');
          canvas.className = 'editorial-image-placeholder';
          canvas.width = placeholder.width;
          canvas.height = placeholder.height;
          canvas.setAttribute('aria-hidden', 'true');
          const context = canvas.getContext('2d');
          if (context) {
            const pixels = context.createImageData(placeholder.width, placeholder.height);
            pixels.data.set(placeholder.pixels);
            context.putImageData(pixels, 0, 0);
            frame.prepend(canvas);
          }
        }
      } catch { /* Keep the semantic surface when decoding or canvas is unavailable. */ }
    }
    const ready = () => {
      frame.dataset.imageState = image.naturalWidth > 0 ? 'ready' : 'error';
      fallback.hidden = frame.dataset.imageState !== 'error';
    };
    const failed = () => {
      frame.dataset.imageState = 'error';
      fallback.hidden = false;
    };
    image.addEventListener('load', ready);
    image.addEventListener('error', failed);
    if (image.complete) ready();
  });
}
