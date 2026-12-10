/**
 * UNIVERY motion layer
 * Native CSS/JS interactions inspired by free Uiverse, Skipper UI and Vengeance UI patterns.
 * No framework, runtime, paid asset or external animation dependency.
 */
(() => {
  if (window.__UNIVERY_MOTION_READY__) return;
  window.__UNIVERY_MOTION_READY__ = true;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches === true;
  const revealSelector = [
    ".live-hero", ".live-categories", ".live-map-section", ".live-section",
    ".page-content > .page-intro", ".page-content > .rider-welcome",
    ".page-content > .merchant-welcome", ".page-content > .content-section",
    ".page-content > .detail-panel", ".page-content > .rider-stat-grid > .rider-stat-card",
    ".merchant-kpis > .kpi-card", ".merchant-grid > .merchant-card",
    ".product-grid > .product-card", ".order-list > .order-card",
    ".rider-job-list > .rider-job-card", ".referral-hero", ".earning-hero",
    ".partner-hero", ".partner-metric-grid > .partner-metric",
    ".partner-order-card", ".partner-product", ".admin-overview-intro",
    ".admin-overview-analytics > .section", ".admin-overview-lower > .section",
    ".admin-quick-grid > .admin-quick-link", "#content > .grid > .metric",
    "#content > .section", "body[data-admin-portal=true] .dash-head",
    "body[data-admin-portal=true] #content > .toolbar",
    "body[data-admin-portal=true] #content > .admin-overview-analytics > .section",
    "body[data-admin-portal=true] #content > .admin-overview-lower > .section",
    "body[data-admin-portal=true] .admin-main .table-wrap",
    "body[data-admin-portal=true] .admin-main .form-grid",
    ".cart-drawer .live-cart-store", ".cart-drawer .cart-checkout"
  ].join(",");
  const cardSelector = [
    ".merchant-card", ".product-card", ".live-category-tile",
    ".rider-stat-card", ".kpi-card", ".partner-metric",
    ".partner-order-card", ".partner-product", ".admin-quick-link",
    ".metric", ".admin-card", ".referral-hero", ".earning-hero",
    ".detail-panel", ".live-hero-art", ".live-empty-card",
    ".live-cart-store", ".cart-checkout", ".admin-main .section",
    ".admin-main .table-wrap", ".admin-main .admin-overview-intro"
  ].join(",");
  const magneticSelector = ".live-hero-cta,.checkout-btn,.auth-submit,.partner-btn.primary,.admin-main .primary,.cart-drawer .checkout-btn";
  const priceSelector = ".cart-totals strong,.earning-hero strong,.receipt-line strong,.product-price-row strong,.metric strong,.kpi-card strong,.rider-stat-card strong,.partner-metric strong,.admin-chart-column strong";

  const revealSeen = new WeakSet();
  const cardSeen = new WeakSet();
  const valueSeen = new WeakMap();
  let observer = null;
  let scrollFrame = 0;
  let activeCard = null;
  let activeMagnetic = null;
  let activeHero = null;

  const find = (root, selector) => {
    if (!root || root.nodeType !== 1) return [];
    const nodes = root.matches?.(selector) ? [root] : [];
    nodes.push(...(root.querySelectorAll?.(selector) || []));
    return nodes;
  };
  const addReveal = (node, index) => {
    if (revealSeen.has(node)) return;
    revealSeen.add(node);
    node.classList.add("univery-reveal");
    node.style.setProperty("--univery-reveal-delay", Math.min(index, 6) * 55 + "ms");
    if (observer) observer.observe(node);
    else node.classList.add("is-visible");
  };

  if (!reduceMotion && "IntersectionObserver" in window) {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { root: null, rootMargin: "0px 0px -36px 0px", threshold: 0.08 });
  }

  const progress = document.createElement("div");
  progress.className = "univery-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  progress.innerHTML = '<span class="univery-scroll-progress-bar"></span>';
  document.body.appendChild(progress);
  const progressBar = progress.firstElementChild;
  const updateProgress = () => {
    scrollFrame = 0;
    const root = document.documentElement;
    const max = Math.max(0, root.scrollHeight - window.innerHeight);
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = "scaleX(" + ratio + ")";
  };
  const scheduleProgress = () => {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateProgress);
  };
  window.addEventListener("scroll", scheduleProgress, { passive: true });
  window.addEventListener("resize", scheduleProgress, { passive: true });
  updateProgress();

  const process = (root) => {
    find(root, revealSelector).forEach(addReveal);
    find(root, cardSelector).forEach((node) => {
      if (cardSeen.has(node)) return;
      cardSeen.add(node);
      node.classList.add("univery-motion-card");
    });
    find(root, magneticSelector).forEach((node) => node.classList.add("univery-magnetic"));
    find(root, "button[type=submit],input[type=submit]").forEach((node) => node.classList.add("univery-submit-control"));
  };

  if (!reduceMotion) {
    process(document.body);
    const rootObserver = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) process(node);
    });
    rootObserver.observe(document.body, { childList: true, subtree: true });
  } else {
    document.querySelectorAll(revealSelector).forEach((node) => node.classList.add("is-visible"));
  }

  if (finePointer && !reduceMotion) {
    let pointerFrame = 0;
    let pendingPointer = null;
    const applyPointer = () => {
      pointerFrame = 0;
      if (!pendingPointer) return;
      const event = pendingPointer;
      pendingPointer = null;
      const target = event.target instanceof Element ? event.target : null;
      const card = target?.closest(".univery-motion-card") || null;
      if (activeCard && activeCard !== card) {
        activeCard.style.setProperty("--univery-tilt-x", "0deg");
        activeCard.style.setProperty("--univery-tilt-y", "0deg");
      }
      activeCard = card;
      if (card) {
        const rect = card.getBoundingClientRect();
        if (rect.width && rect.height) {
          const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
          const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100));
          card.style.setProperty("--univery-pointer-x", x + "%");
          card.style.setProperty("--univery-pointer-y", y + "%");
          card.style.setProperty("--univery-tilt-x", (((50 - y) / 50) * 2.8).toFixed(2) + "deg");
          card.style.setProperty("--univery-tilt-y", (((x - 50) / 50) * 2.8).toFixed(2) + "deg");
        }
      }

      const magnetic = target?.closest(magneticSelector) || null;
      if (activeMagnetic && activeMagnetic !== magnetic) {
        activeMagnetic.style.setProperty("--univery-magnet-x", "0px");
        activeMagnetic.style.setProperty("--univery-magnet-y", "0px");
      }
      activeMagnetic = magnetic;
      if (magnetic && !magnetic.disabled) {
        const rect = magnetic.getBoundingClientRect();
        magnetic.style.setProperty("--univery-magnet-x", Math.max(-4, Math.min(4, (event.clientX - (rect.left + rect.width / 2)) * 0.11)).toFixed(1) + "px");
        magnetic.style.setProperty("--univery-magnet-y", Math.max(-4, Math.min(4, (event.clientY - (rect.top + rect.height / 2)) * 0.11)).toFixed(1) + "px");
      }

      const hero = target?.closest(".live-hero") || null;
      if (activeHero && activeHero !== hero) {
        activeHero.style.setProperty("--univery-parallax-x", "0px");
        activeHero.style.setProperty("--univery-parallax-y", "0px");
      }
      activeHero = hero;
      if (hero) {
        const rect = hero.getBoundingClientRect();
        hero.style.setProperty("--univery-parallax-x", (((event.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width)) * 12).toFixed(1) + "px");
        hero.style.setProperty("--univery-parallax-y", (((event.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height)) * 10).toFixed(1) + "px");
      }
    };
    document.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      pendingPointer = event;
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(applyPointer);
    }, { passive: true });
    document.addEventListener("pointerout", (event) => {
      const from = event.target instanceof Element ? event.target : null;
      const to = event.relatedTarget instanceof Element ? event.relatedTarget : null;
      if (activeCard && from?.closest(".univery-motion-card") === activeCard && !activeCard.contains(to)) {
        activeCard.style.setProperty("--univery-tilt-x", "0deg");
        activeCard.style.setProperty("--univery-tilt-y", "0deg");
        activeCard = null;
      }
      if (activeMagnetic && from?.closest(magneticSelector) === activeMagnetic && !activeMagnetic.contains(to)) {
        activeMagnetic.style.setProperty("--univery-magnet-x", "0px");
        activeMagnetic.style.setProperty("--univery-magnet-y", "0px");
        activeMagnetic = null;
      }
      if (activeHero && from?.closest(".live-hero") === activeHero && !activeHero.contains(to)) {
        activeHero.style.setProperty("--univery-parallax-x", "0px");
        activeHero.style.setProperty("--univery-parallax-y", "0px");
        activeHero = null;
      }
    }, { passive: true });
  }

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || reduceMotion) return;
    const submitter = event.submitter || form.querySelector('button[type="submit"],input[type="submit"]');
    if (!submitter) return;
    submitter.classList.remove("univery-submit-press");
    void submitter.offsetWidth;
    submitter.classList.add("univery-submit-press");
    window.setTimeout(() => submitter.classList.remove("univery-submit-press"), 420);
  }, true);

  // Keep newly-rendered dashboard panels and checkout totals in the same motion system.
  // A short stagger is assigned per parent row so long tables and dense lists stay calm.
  const revealOrder = new WeakMap();
  const originalAddReveal = addReveal;
  const addRevealWithRowStagger = (node, index) => {
    const parent = node.parentElement;
    let rowIndex = 0;
    if (parent) {
      rowIndex = revealOrder.get(parent) || 0;
      revealOrder.set(parent, rowIndex + 1);
    }
    originalAddReveal(node, Math.min(index + rowIndex, 6));
  };
  // The existing processor remains idempotent; this hook only refreshes the scroll bar
  // after SPA content swaps and observes fresh sections as they enter the document.
  const contentObserver = new MutationObserver(() => scheduleProgress());
  contentObserver.observe(document.body, { childList: true, subtree: true });

  const valueObserver = new MutationObserver((records) => {
    for (const record of records) {
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const candidates = [];
      if (node?.matches?.(priceSelector)) candidates.push(node);
      const parent = node?.closest?.(priceSelector);
      if (parent && !candidates.includes(parent)) candidates.push(parent);
      for (const candidate of candidates) {
        const next = candidate.textContent?.trim() || "";
        const previous = valueSeen.get(candidate);
        valueSeen.set(candidate, next);
        if (previous !== undefined && previous !== next && !reduceMotion) {
          candidate.classList.remove("univery-value-pop");
          void candidate.offsetWidth;
          candidate.classList.add("univery-value-pop");
        }
      }
    }
  });
  valueObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
})();
