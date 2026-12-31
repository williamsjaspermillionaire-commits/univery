// Drawer markup is replaced as quotes and account data arrive. Keep focus and
// background isolation in sync with the current element, including rerenders.
const root = document.getElementById('app');
const controls = 'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]';
let active = false;
let returnLabel = null;
let returnId = null;
let isolated = [];
const drawer = () => root?.querySelector('.drawer[aria-modal="true"]');
const visibleControls = node => [...node.querySelectorAll(controls)].filter(el => el.getClientRects().length && !el.closest('[inert]'));
function syncDrawer() {
  const modal = drawer();
  if (modal) {
    isolated = isolated.filter(node => node.isConnected);
    active = true;
    for (const child of root.children) {
      if (child !== modal && !child.matches('.toast-message') && !child.inert) {
        child.inert = true;
        isolated.push(child);
      }
    }
    if (!modal.contains(document.activeElement)) {
      modal.tabIndex = -1;
      (visibleControls(modal)[0] || modal).focus({preventScroll:true});
    }
  } else if (active) {
    isolated.forEach(node => { node.inert = false; });
    isolated = [];
    active = false;
    const target = (returnId && document.getElementById(returnId)) ||
      [...root.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === returnLabel);
    target?.focus({preventScroll:true});
  }
}
document.addEventListener('click', event => {
  if (drawer()) return;
  const button = event.target.closest?.('button,a');
  if (button) {
    returnId = button.id || null;
    returnLabel = button.getAttribute('aria-label');
  }
}, true);
document.addEventListener('keydown', event => {
  const modal = drawer();
  if (event.key !== 'Tab' || !modal) return;
  const items = visibleControls(modal);
  const first = items[0], last = items.at(-1);
  if (!first) { event.preventDefault(); modal.focus(); }
  else if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
    event.preventDefault(); first.focus();
  }
});
if (root) new MutationObserver(syncDrawer).observe(root, {childList:true,subtree:true});
