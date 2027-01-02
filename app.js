(() => {
  "use strict";

  function safeCustomerError(error, fallback = "Something went wrong. Please try again.") {
    const message = String(error && typeof error.message === "string" ? error.message : "").trim();
    if (!message) return fallback;
    const technical = /\b(?:PGRST\d+|SQLSTATE|Postgres(?:ql)?|PostgREST|Supabase|schema cache|permission denied|row[- ]level security|RLS|JWT|invalid input syntax|duplicate key|violates? .*constraint|relation .* does not exist|column .* does not exist|function .* does not exist|ECONN(?:RESET|REFUSED)|ERR_[A-Z_]+|HTTP\s*\d{3}|status code\s*\d{3})\b/i;
    if (technical.test(message)) return fallback;
    return message.length > 180 ? fallback : message;
  }

  const isSafeCloudinaryImageUrl = window.UNIVERY_IS_SAFE_CLOUDINARY_IMAGE_URL;
  const STORAGE_KEY = "univery.mvp.v1";
  function getThemePreference() { return window.UNIVERY_THEME?.getPreference() || "system"; }
  function applyThemePreference(preference = getThemePreference()) { return window.UNIVERY_THEME?.setPreference(preference) || preference; }
  function appearanceSetting() { return '<div class="appearance-setting"><span class="appearance-icon">◐</span><span><strong>Appearance</strong><small>Match your device or choose a theme</small></span><select aria-label="Appearance theme" data-univery-theme-select>' + (window.UNIVERY_THEME?.optionsMarkup() || '<option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>') + '</select></div>'; }

  let runtime = window.UNIVERY_CONTEXT || { preview: false, roles: [] }; // Never launch demo data implicitly; preview must be explicitly selected.
  let accountStorageKey = runtime.preview || !runtime.user?.id ? STORAGE_KEY : STORAGE_KEY + ".account." + runtime.user.id;
  const campusList = ["University of Port Harcourt · Choba"];
  const liveServiceKeys = ["food", "groceries", "drinks", "snacks", "essentials"];
  const categories = [
    { name: "Food", icon: "🍲", key: "food" },
    { name: "Groceries", icon: "🛒", key: "groceries" },
    { name: "Drinks", icon: "🥤", key: "drinks" },
    { name: "Snacks", icon: "🍪", key: "snacks" },
    { name: "Essentials", icon: "🧴", key: "essentials" },
    { name: "Parcels", icon: "📦", key: "parcels" },
    { name: "Laundry", icon: "🧺", key: "laundry" },
    { name: "Errands", icon: "🛵", key: "errands" }
  ];
  const merchants = [
    { id: "m1", name: "The Trench Kitchen", category: "Nigerian · Rice & grills", eta: "20–30 min", rating: "4.8", fee: 350, min: 1500, accent: "sun", monogram: "TK", open: true, glyph:"🍛" },
    { id: "m2", name: "Campus Bites", category: "Comfort food · Wraps", eta: "15–25 min", rating: "4.7", fee: 300, min: 1200, accent: "mint", monogram: "CB", open: true, glyph:"🌯" },
    { id: "m3", name: "Choba Mini Mart", category: "Groceries · Essentials", eta: "25–35 min", rating: "4.9", fee: 400, min: 2000, accent: "blue", monogram: "CM", open: true, glyph:"🛒" },
    { id: "m4", name: "Kettle & Cup", category: "Coffee · Cold drinks", eta: "10–20 min", rating: "4.6", fee: 250, min: 1000, accent: "rose", monogram: "KC", open: true, glyph:"🧋" },
    { id: "m5", name: "FreshFold Laundry", category: "Laundry · Wash & fold", eta: "Same day · 2–4 hrs", rating: "4.9", fee: 500, min: 2500, accent: "mint", monogram: "FF", open: true, glyph:"🧺", service: true },
    { id: "m6", name: "Choba Print House", category: "Printing · Photocopy · Binding", eta: "20–40 min", rating: "4.8", fee: 300, min: 500, accent: "blue", monogram: "PH", open: true, glyph:"🖨️", service: true },
    { id: "m7", name: "Campus Cuts", category: "Barber · Grooming", eta: "30–45 min", rating: "4.7", fee: 350, min: 1500, accent: "rose", monogram: "CC", open: true, glyph:"💈", service: true },
    { id: "m8", name: "Choba Errand Crew", category: "Pickups · Small errands", eta: "25–50 min", rating: "4.8", fee: 450, min: 1000, accent: "sun", monogram: "EC", open: true, glyph:"🛵", service: true }
  ];
  const products = [
    { id: "p1", merchant: "m1", name: "Jollof rice & chicken", detail: "Smoky party jollof · grilled chicken", price: 3800, art: "🍗", tone: "peach", tag: "Popular", category:"Food" },
    { id: "p2", merchant: "m1", name: "Ofada rice bowl", detail: "Ofada rice · ayamase · plantain", price: 4200, art: "🍚", tone: "green", tag: "Local favourite", category:"Food" },
    { id: "p3", merchant: "m1", name: "Plantain & stew", detail: "Ripe plantain · rich tomato stew", price: 2600, art: "🍌", tone: "yellow", tag: "", category:"Food" },
    { id: "p4", merchant: "m2", name: "Crispy chicken wrap", detail: "Seasoned chicken · crunchy slaw", price: 3200, art: "🌯", tone: "mint", tag: "Popular", category:"Food" },
    { id: "p5", merchant: "m2", name: "Loaded chips", detail: "Golden chips · house pepper sauce", price: 2400, art: "🍟", tone: "cream", tag: "", category:"Snacks" },
    { id: "p6", merchant: "m2", name: "Beef burger", detail: "Grilled beef · cheddar · pickles", price: 3900, art: "🍔", tone: "peach", tag: "", category:"Food" },
    { id: "p7", merchant: "m3", name: "Fresh fruit pack", detail: "Seasonal fruit · ready to go", price: 1800, art: "🍊", tone: "yellow", tag: "Fresh", category:"Groceries" },
    { id: "p8", merchant: "m3", name: "Study essentials kit", detail: "Notebook · pens · sticky notes", price: 2800, art: "📚", tone: "blue", tag: "", category:"Essentials" },
    { id: "p9", merchant: "m3", name: "Instant noodles · 5 pack", detail: "A quick hostel cupboard staple", price: 2200, art: "🍜", tone: "cream", tag: "", category:"Groceries" },
    { id: "p10", merchant: "m4", name: "Iced caramel latte", detail: "Double shot · chilled · 350 ml", price: 2500, art: "🧋", tone: "rose", tag: "New", category:"Drinks" },
    { id: "p11", merchant: "m4", name: "Fresh lemonade", detail: "Real lemon · lightly sweetened", price: 1600, art: "🍋", tone: "yellow", tag: "", category:"Drinks" },
    { id: "p12", merchant: "m4", name: "Chocolate chip cookie", detail: "Baked today · soft centre", price: 1200, art: "🍪", tone: "peach", tag: "", category:"Snacks" },
    { id: "p13", merchant: "m5", name: "Wash & fold · 3 kg", detail: "Wash, dry and neatly fold everyday clothes", price: 3500, art: "🧺", tone: "mint", tag: "Demo service", category:"Laundry", service:true },
    { id: "p14", merchant: "m5", name: "Bedsheet & duvet wash", detail: "Fresh bedding, washed separately", price: 4500, art: "🛏️", tone: "blue", tag: "", category:"Laundry", service:true },
    { id: "p15", merchant: "m5", name: "Express laundry", detail: "Priority same-day wash & fold", price: 5500, art: "✨", tone: "cream", tag: "Express", category:"Laundry", service:true },
    { id: "p16", merchant: "m6", name: "Black & white printing · 20 pages", detail: "Upload or bring your document", price: 700, art: "📄", tone: "blue", tag: "Demo service", category:"Errands", service:true },
    { id: "p17", merchant: "m6", name: "Colour printing · 5 pages", detail: "Clean colour prints on A4 paper", price: 1200, art: "🖨️", tone: "peach", tag: "", category:"Errands", service:true },
    { id: "p18", merchant: "m6", name: "Spiral binding", detail: "Bind your notes or project neatly", price: 1800, art: "📚", tone: "mint", tag: "", category:"Essentials", service:true },
    { id: "p19", merchant: "m7", name: "Classic haircut", detail: "Clean fade or your preferred style", price: 2500, art: "💈", tone: "rose", tag: "Demo service", category:"Essentials", service:true },
    { id: "p20", merchant: "m7", name: "Haircut & beard trim", detail: "Fresh cut with beard line-up", price: 3500, art: "✂️", tone: "blue", tag: "", category:"Essentials", service:true },
    { id: "p21", merchant: "m8", name: "Hostel pickup", detail: "Collect a small item within Choba", price: 1200, art: "🛵", tone: "yellow", tag: "Demo service", category:"Errands", service:true },
    { id: "p22", merchant: "m8", name: "Queue & collect", detail: "Wait and collect a ready order for you", price: 1500, art: "📦", tone: "mint", tag: "", category:"Errands", service:true },
    { id: "p23", merchant: "m8", name: "Small campus errand", detail: "A simple pickup or drop-off around campus", price: 2000, art: "🏃", tone: "peach", tag: "", category:"Errands", service:true }
  ];
  const navItems = {
    customer: [["home", "Home", "home"], ["explore", "Explore", "search"], ["orders", "Orders", "receipt"], ["messages", "Messages", "chat"], ["profile", "Profile", "user"]],
    rider: [["home", "Home", "home"], ["deliveries", "Deliveries", "bike"], ["messages", "Messages", "chat"], ["earnings", "Earnings", "wallet"], ["profile", "Profile", "user"]],
    merchant: [["overview", "Overview", "grid"], ["orders", "Orders", "receipt"], ["messages", "Messages", "chat"], ["products", "Products", "bag"], ["store", "Store", "store"]],
    admin: [["overview", "Overview", "grid"], ["orders", "Orders", "receipt"], ["campus", "Campus setup", "pin"], ["people", "People", "users"]],
    ambassador: [["overview", "Dashboard", "grid"], ["campaigns", "Campaigns", "spark"], ["referrals", "Referrals", "users"], ["messages", "Messages", "chat"], ["earnings", "Earnings", "wallet"]]
  };
  const roleLabels = { customer: "Customer", merchant: "Merchant", rider: "Rider", ambassador: "Ambassador", admin: "Operations" };
  const modeForRole = (role) => role === "influencer" ? "ambassador" : role;
  function availableModes() {
    return runtime.preview
      ? ["customer"]
      : (runtime.roles || []).filter((role) => role !== "admin").map(modeForRole).filter((mode) => Object.hasOwn(roleLabels, mode));
  }
  function hasAdminRole() { return !runtime.preview && (runtime.roles || []).includes("admin"); }
  function defaultMode() { return availableModes().includes("customer") ? "customer" : (availableModes()[0] || "customer"); }

  function initialData() {
    return {
      version: 1,
      mode: defaultMode(),
      page: "home",
      campus: runtime.campusLabel || campusList[0],
      cart: [],
      orders: [],
      addresses: [{ id: "a1", label: "Hostel", detail: "Choba campus · Hostel C, Room 214", phone: "080 0000 0000" }],
      selectedAddress: "a1",
      category: "All",
      search: "",
      storeSearch: "",
      storeCategory: "All",
      activeProduct: null,
      selectedOrder: null,
      notifications: [],
      services: categories.map((c) => ({ key: c.key, enabled: runtime.preview ? true : liveServiceKeys.includes(c.key) })),
      toast: "",
      drawer: "",
      demoCode: "",
      ambassadorCode: "UNI-CHOMA24",
      orderCounter: 2401
    };
  }
  let data;
  try {
    data = Object.assign(initialData(), JSON.parse(localStorage.getItem(accountStorageKey) || "{}"));
  } catch (_) {
    data = initialData();
  }
  // Toasts are transient UI feedback; never restore one from an old browser session.
  data.toast = "";
  if (!Array.isArray(data.orders)) data.orders = [];
  if (!Array.isArray(data.cart)) data.cart = [];
  if (!availableModes().includes(data.mode)) data.mode = defaultMode();
  if (!runtime.preview) {
    data.campus = runtime.campusLabel || data.campus;
    data.orders = [];
    data.cart = [];
    data.addresses = [];
    data.selectedAddress = null;
    data.notifications = [];
    data.drawer = "";
  }
  const customerBrowse = { stores: 1, products: 1, menu: 1, activeOrders: 1, historyOrders: 1, storeSort: "name", productSort: "name", mapOpen: false };
  const terminalOrderStatuses = ["delivered", "completed", "cancelled", "rejected"];
  function pageWindow(total, requested, size) {
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requested) ? requested : 1));
    return { total, page, pages, size, start: total ? (page - 1) * size + 1 : 0, end: Math.min(page * size, total) };
  }
  function paginateCustomer(items, key, size) {
    const result = pageWindow(items.length, customerBrowse[key], size);
    customerBrowse[key] = result.page;
    return { ...result, items: items.slice((result.page - 1) * size, result.page * size) };
  }
  function customerPagination(key, result, label, target) {
    if (!result.total) return "";
    const { page, pages, start, end, total } = result;
    const action = (value) => "App.changeCustomerPage('" + key + "'," + value + ")";
    const control = (value, text, accessible, disabled = false) => '<button type="button" onclick="' + esc(action(value)) + '" aria-label="' + esc(accessible) + '" aria-controls="' + target + '"' + (disabled ? ' disabled' : '') + '>' + text + '</button>';
    const visible = [...new Set([1, page - 1, page, page + 1, pages].filter(value => value >= 1 && value <= pages))].sort((a,b) => a-b);
    let previous = 0;
    const numbers = visible.map(value => {
      const gap = previous && value - previous > 1 ? '<span class="customer-page-gap" aria-hidden="true">…</span>' : '';
      previous = value;
      return gap + '<button type="button" onclick="' + esc(action(value)) + '" aria-label="' + esc(label) + ', page ' + value + '" aria-controls="' + target + '"' + (value === page ? ' aria-current="page"' : '') + '>' + value + '</button>';
    }).join('');
    return '<div class="customer-pagination"><p role="status" aria-live="polite">Showing <strong>' + start + '–' + end + '</strong> of ' + total + ' ' + esc(label.toLowerCase()) + '</p>' + (pages > 1 ? '<nav aria-label="' + esc(label) + ' pagination">' + control(page - 1, '←', 'Previous page of ' + label.toLowerCase(), page === 1) + numbers + control(page + 1, '→', 'Next page of ' + label.toLowerCase(), page === pages) + '</nav>' : '') + '</div>';
  }
  function resetCatalogPages() { customerBrowse.stores = 1; customerBrowse.products = 1; }
  function focusCustomerSection(id) {
    const heading = document.getElementById(id + '-heading');
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  function changeCustomerPage(key, page) {
    const targets = { stores: 'campus-stores', products: 'campus-products', menu: 'store-menu', activeOrders: 'active-orders', historyOrders: 'order-history' };
    if (!Object.hasOwn(targets, key) || !Number.isSafeInteger(page) || page < 1) return;
    if ((key === 'activeOrders' || key === 'historyOrders') && liveOrderState.status === 'loading') return;
    customerBrowse[key] = page;
    if (key === 'activeOrders' || key === 'historyOrders') {
      void refreshCustomerData(true).then(() => { if (data.page === 'orders') focusCustomerSection(targets[key]); });
    } else { render(); focusCustomerSection(targets[key]); }
  }
  function sortCustomerResults(key, value) {
    if (!['storeSort', 'productSort'].includes(key) || !['name', 'price'].includes(value)) return;
    customerBrowse[key] = value; customerBrowse[key === 'storeSort' ? 'stores' : 'products'] = 1; render();
  }
  function toggleCampusMap() { customerBrowse.mapOpen = !customerBrowse.mapOpen; render(); if (customerBrowse.mapOpen) focusCustomerSection('campus-map'); }

  let liveCatalog = { status: "idle", businesses: [], categories: [], products: [], error: "" };
  let customerLocation = null;
  let customerLocationRequested = false;
  let liveCartState = { status: "idle", carts: [], quotes: {}, error: "" };
  let liveAddressState = { status: "idle", addresses: [], error: "" };
  let liveOrderState = { status: "idle", orders: [], error: "" };
  let liveRefundState = { status: "idle", refunds: [], error: "" };
  let liveFavoritesState = { status: "idle", favorites: [], error: "", userId: null };
  let notificationPreferencesState = { status: "idle", userId: null, preferences: null, error: "" };
  const liveProductReviews = new Map();
  let pushStatus = { loading: false, enabled: false, count: 0 };
  let liveNotificationsState = { status: "idle", notifications: [], error: "" };
  let notificationChannel = null;
  let notificationChannelUser = null;
  let notificationRefreshTimer = null;
  let ambassadorState = { status: "idle", dashboard: null, error: "" };
  let ambassadorCampaignState = { status: "idle", campaigns: [], error: "", userId: null };
  let ambassadorLoadUser = null;
  let commerceLoadKey = "";
  let commerceRevision = 0;
  const pendingCheckouts = new Set();
  let customerOrdersChannel = null;
  let customerOrdersChannelUser = null;
  let customerOrderRefreshTimer = null;
  let editingAddressId = null;
  let riderLocationWatchId = null;
  let riderLocationGeneration = 0;
  let riderLocationSharing = false;
  let liveMapNode = null;
  let liveMapCleanup = null;
  let chatState = { status: "idle", conversations: [], activeId: null, messages: [], channel: null, error: "", query: "", filter: "all" };

  const money = (value) => "₦" + Number(value || 0).toLocaleString("en-NG");
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const byId = (list, id) => list.find((item) => item.id === id);
  const merchantOf = (id) => merchants.find((item) => item.id === id);
  const productOf = (id) => products.find((item) => item.id === id);
  const fmtTime = (iso) => new Date(iso).toLocaleString("en-NG", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" });
  const now = () => new Date().toISOString();
  function persist() {
    try {
      const saved = { ...data, toast: "" };
      localStorage.setItem(accountStorageKey, JSON.stringify(saved));
    } catch (_) {}
  }
  function icon(name, size) {
    const p = {
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
      search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
      receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h3"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      bag: '<path d="M4 8h16l1 13H3z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
      grid: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
      wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 15h2"/>',
      bike: '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="m5 17 5-8 4 8H5zm5-8h4l5 8m-9-8H8"/>',
      store: '<path d="M3 10h18l-2-6H5z"/><path d="M5 10v10h14V10M9 20v-6h6v6"/>',
      users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
      spark: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.1L12 19l-2-5.9L4 11l6-2.2z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
      bell: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      minus: '<path d="M5 12h14"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      chevron: '<path d="m8 10 4 4 4-4"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.4 1.7c-1.2 1-2 1.4-2 3m0 3h.01"/>',
      chat: '<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9.4 9.4 0 0 1-4-.9L3 21l1.7-4.4a8.2 8.2 0 1 1 16.3-5.1Z"/><path d="M8 11h8M8 15h5"/>',
      logout: '<path d="M10 4H4v16h6M14 8l4 4-4 4m4-4H9"/>'
    };
    return '<svg class="icon" width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (p[name] || p.spark) + "</svg>";
  }
  const button = (label, action, cls, extra) => '<button class="btn univery-ui-button ' + (cls || "btn-secondary") + '" onclick="' + action + '"' + (extra || "") + ">" + label + "</button>";
  const pill = (label, active, action) => '<button class="filter-pill univery-ui-chip ' + (active ? "selected" : "") + '" aria-pressed="' + Boolean(active) + '" onclick="' + action + '">' + esc(label) + "</button>";
  function showToast(message) {
    data.toast = message;
    persist();
    render();
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => { data.toast = ""; render(); }, 2600);
  }
  function renderWithTransition() {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (typeof document.startViewTransition === "function" && !reduced) {
      const transition = document.startViewTransition(() => render());
      // A newer navigation can skip the animation while the DOM update completes.
      transition?.ready?.catch(() => {});
    } else {
      render();
    }
  }
  function setMode(mode) {
    if (!availableModes().includes(mode)) { showToast("This mode is not approved for your account."); return; }
    data.mode = mode;
    data.page = mode === "customer" ? "home" : "overview";
    data.drawer = "";
    persist();
    rememberNavigation();
    renderWithTransition();
  }
  function openAdminConsole() {
    if (!hasAdminRole()) { showToast("Administrator access is required."); return; }
    window.location.assign("/admin/dashboard");
  }
  function exitAdminConsole() {
    if (data.mode !== "admin") return;
    data.mode = availableModes().includes("customer") ? "customer" : defaultMode();
    data.page = data.mode === "customer" ? "home" : "overview";
    render();
  }
  function setPage(page) {
    data.page = page;
    if (page === "home" && data.mode === "customer") {
      data.search = "";
      data.category = "All";
      resetCatalogPages();
    }
    data.drawer = "";
    persist();
    rememberNavigation();
    renderWithTransition();
    if (page === "orders" && data.mode === "customer" && !runtime.preview) void refreshCustomerData(true);
    if (page === "profile" && !runtime.preview) void refreshPushStatus();
    if (page === "activity" && !runtime.preview) void refreshNotifications(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function merchantName(id) {
    const item = merchantOf(id);
    return item ? item.name : "UNIVERY";
  }
  function statusLabel(status) {
    return ({
      PLACED: "Order placed", MERCHANT_ACCEPTED: "Accepted", PREPARING: "Being prepared",
      READY_FOR_PICKUP: "Ready for pickup", RIDER_ASSIGNED: "Rider assigned", RIDER_ARRIVING: "Rider on the way",
      PICKED_UP: "Picked up", IN_TRANSIT: "On the way", ARRIVING: "Almost there", DELIVERED: "Delivered",
      COMPLETED: "Completed", CANCELLED: "Cancelled", REJECTED: "Declined"
    })[status] || status;
  }
  function currentOrder() {
    return byId(data.orders, data.selectedOrder) || data.orders.find((o) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status));
  }
  function cartCount() {
    if (!runtime.preview) return liveCartState.carts.reduce((total, cart) => total + cart.items.reduce((sum, item) => sum + item.quantity, 0), 0);
    return data.cart.reduce((total, row) => total + row.qty, 0);
  }
  function cartTotals() {
    return window.UniveryDomain.calculateTotals(data.cart, products, merchants);
  }
  function renderNavItem(item) {
    const active = data.page === item[0];
    return '<button class="desktop-nav-link ' + (active ? "active" : "") + '" onclick="App.setPage(\'' + item[0] + '\')"' + (active ? ' aria-current="page"' : "") + '><span>' + esc(item[1]) + "</span>" + (item[0] === "orders" && data.orders.length ? '<small class="nav-count">' + data.orders.length + "</small>" : "") + "</button>";
  }
  function renderNav() {
    const items = navItems[data.mode] || navItems.customer;
    const primaryItems = items.slice(0, 3);
    const remainingItems = items.slice(3);
    const ctas = {
      customer: ["explore", "Explore campus"],
      merchant: ["store", "Manage store"],
      rider: ["deliveries", "My deliveries"],
      ambassador: ["campaigns", "View campaigns"],
      admin: ["overview", "Operations"]
    };
    const [ctaPage, ctaLabel] = ctas[data.mode] || ctas.customer;
    const overflowIsActive = remainingItems.some((item) => item[0] === data.page);
    return '<nav class="desktop-navigation" aria-label="Primary navigation"><div class="desktop-nav-links">' +
      items.map(renderNavItem).join("") +
      (remainingItems.length ? '<details class="nav-more' + (overflowIsActive ? " has-active" : "") + '"><summary>More' + (overflowIsActive ? '<span class="more-active-mark" aria-hidden="true"></span>' : "") + "</summary><div class=\"nav-more-menu\">" + remainingItems.map(renderNavItem).join("") + "</div></details>" : "") +
      '</div><button class="nav-cta" onclick="App.setPage(\'' + ctaPage + '\')">' + esc(ctaLabel) + icon("arrow", 16) + "</button></nav>";
  }
  function renderAccountMenu() {
    const campusName = data.campus.replace("University of Port Harcourt · ", "");
    const avatarFallback = esc(roleLabels[data.mode]?.[0] || "U");
    const avatarPath = runtime.profile?.avatar_path || "";
    const avatarUrl = avatarPath && window.UNIVERY_SUPABASE
      ? window.UNIVERY_SUPABASE.storage.from("avatars").getPublicUrl(avatarPath).data?.publicUrl || ""
      : "";
    const accountAvatar = '<span class="account-avatar' + (avatarUrl ? ' has-account-photo' : '') + '">' +
      (avatarUrl ? '<img src="' + esc(avatarUrl) + '" alt="" loading="eager" decoding="async" onerror="this.remove();this.parentElement.classList.remove(&quot;has-account-photo&quot;)">' : '') +
      '<span class="account-avatar-fallback">' + avatarFallback + '</span></span>';
    const accountActions = data.mode === "admin"
      ? '<span class="account-admin-badge">ADMIN CONSOLE</span><button class="account-menu-action" onclick="App.exitAdminConsole()">Back to account</button>'
      : (hasAdminRole() ? '<button class="account-menu-action" onclick="App.openAdminConsole()">' + icon("grid", 16) + "<span>Admin console</span></button>" : "") +
        (runtime.preview
          ? '<button class="account-menu-action" onclick="App.openAuth(\'login\')">' + icon("user", 16) + "<span>Sign in</span></button><button class=\"account-menu-action\" onclick=\"App.openAuth('register')\">" + icon("arrow", 16) + "<span>Create account</span></button>"
          : '<button class="account-menu-action" onclick="App.signOut()">' + icon("logout", 16) + "<span>Sign out</span></button>");
    return '<details class="account-menu"><summary class="account-menu-trigger" aria-label="Open account menu">' + accountAvatar + '<span class="account-menu-label">Account</span>' + icon("chevron", 14) + '</summary><div class="account-menu-panel"><div class="account-menu-heading">' + accountAvatar + '<span><strong>' + esc(roleLabels[data.mode] || "Account") + '</strong><small>UNIVERY account</small></span></div><button class="account-menu-action account-campus-action" onclick="App.toggleCampus()">' + icon("pin", 16) + "<span>" + esc(campusName) + "</span></button>" +
      (data.mode === "admin" || runtime.preview ? "" : '<label class="account-role"><span>Switch role</span><select aria-label="Switch role" onchange="App.setMode(this.value)">' + availableModes().map((role) => '<option value="' + role + '"' + (data.mode === role ? " selected" : "") + ">" + esc(roleLabels[role]) + " mode</option>").join("") + "</select></label>") +
      '<button class="account-menu-action" onclick="App.openSupport()">' + icon("help", 16) + "<span>Help & support</span></button>" + accountActions + "</div></details>";
  }
  function renderHeader() {
    const selected = currentOrder();
    const notifCount = runtime.preview ? data.notifications.length : liveNotificationsState.notifications.filter((item) => !item.read_at).length;
    const cart = data.mode === "customer" ? '<button class="icon-btn cart-trigger" onclick="App.openCart()" aria-label="Open cart">' + icon("bag", 19) + (cartCount() ? '<span class="count-dot">' + cartCount() + "</span>" : "") + "</button>" : "";
    return '<header class="topbar"><div class="topbar-inner">' +
      '<button class="brand" onclick="App.setPage(\'home\')" aria-label="UNIVERY home"><span class="brand-mark"><span></span><span></span><span></span></span><span>univery</span></button>' +
      renderNav() +
      '<div class="top-actions"><button class="campus-select" onclick="App.toggleCampus()" aria-label="Change campus" title="Change campus">' + icon("pin", 16) + '<span><small>CAMPUS</small><strong>' + esc(data.campus.replace("University of Port Harcourt · ", "")) + "</strong></span></button>" +
      (data.mode === "customer" ? '<div class="header-search">' + icon("search", 18) + '<input id="global-search" aria-label="Search campus" placeholder="Food, groceries, errands…" value="' + esc(data.search) + '" oninput="App.searchFor(this.value)"></div>' : "") +
      '<button class="icon-btn notification-btn" onclick="App.setPage(\'activity\')" aria-label="Notifications">' + icon("bell", 19) + (notifCount ? '<span class="count-dot">' + notifCount + "</span>" : "") + "</button>" + cart +
      renderAccountMenu() + "</div></div></header>" +
      (data.mode === "customer" ? '<div class="mobile-search">' + icon("search", 18) + '<input id="global-search-mobile" aria-label="Search campus" placeholder="Find food, shops and more" value="' + esc(data.search) + '" oninput="App.searchFor(this.value)"></div>' : "") +
      (selected && data.mode === "customer" && !["COMPLETED", "CANCELLED", "REJECTED"].includes(selected.status) ? '<button class="live-order-strip" onclick="App.openOrder(\'' + selected.id + '\')"><span class="live-pulse"></span><span>Your order · ' + esc(statusLabel(selected.status)) + '</span><strong>Track ' + icon("arrow", 16) + "</strong></button>" : "");
  }
  function renderBottomNav() {
    const items = navItems[data.mode] || navItems.customer;
    if (data.mode !== "customer") return '<nav class="bottom-nav" aria-label="Mobile navigation">' + items.slice(0, 5).map((item) => '<button class="' + (data.page === item[0] ? "active" : "") + '" onclick="App.setPage(\'' + item[0] + '\')">' + icon(item[2], 20) + "<span>" + item[1] + "</span></button>").join("") + "</nav>";
    const currentPage = data.page === "order" ? "orders" : data.page;
    return '<nav class="bottom-nav" aria-label="Mobile navigation" data-customer-nav>' +
      items.slice(0, 5).map((item) => {
        const active = currentPage === item[0];
        return '<button type="button" class="' + (active ? "active" : "") + '"' + (active ? ' aria-current="page"' : '') +
          ' onclick="App.setPage(\'' + item[0] + '\')">' + icon(item[2], 20) + "<span>" + esc(item[1]) + "</span></button>";
      }).join("") + "</nav>";
  }
  function merchantCard(m) {
    const count = products.filter((p) => p.merchant === m.id).length;
    return '<button class="merchant-card" onclick="App.openMerchant(\'' + m.id + '\')"><div class="merchant-art ' + m.accent + '"><span class="merchant-monogram">' + esc(m.monogram) + '</span><span class="merchant-art-glyph">' + (m.glyph || ({ m1: "🍛", m2: "🌯", m3: "🧺", m4: "☕" })[m.id] || "🛍️") + '</span><span class="merchant-open"><i></i> Open</span></div><div class="merchant-meta"><div><h3>' + esc(m.name) + '</h3><p>' + esc(m.category) + '</p></div><span class="rating">★ ' + m.rating + '</span></div><div class="merchant-foot"><span>' + icon("clock", 14) + m.eta + '</span><span>Delivery ' + money(m.fee) + '</span><span>' + count + " items</span></div></button>";
  }
  function productCard(p) {
    const m = merchantOf(p.merchant);
    return '<article class="product-card"><button class="product-art ' + p.tone + '" onclick="App.openProduct(\'' + p.id + '\')" aria-label="View ' + esc(p.name) + '"><span>' + p.art + '</span>' + (p.tag ? '<small class="product-tag">' + esc(p.tag) + "</small>" : "") + '<span class="quick-add">' + icon("plus", 18) + "</span></button><div class=\"product-info\"><button class=\"product-name\" onclick=\"App.openProduct('" + p.id + "')\">" + esc(p.name) + "</button><span class=\"product-merchant\">" + esc(m ? m.name : "") + "</span><div class=\"product-price-row\"><strong>" + money(p.price) + "</strong><span>" + button(icon("plus", 15) + "<span>Add</span>", "App.addToCart('" + p.id + "')", "add-mini", ' aria-label="Add to cart"') + "</span></div></div></article>";
  }
  function categoryTiles() {
    return '<div class="category-grid">' + categories.filter((c) => liveServiceKeys.includes(c.key) && data.services.find((s) => s.key === c.key)?.enabled !== false).map((c) => '<button class="category-tile" onclick="App.chooseCategory(\'' + c.name + '\')"><span class="category-icon">' + c.icon + '</span><span>' + esc(c.name) + '</span></button>').join("") + "</div>";
  }
  function adminServiceRow(c) {
    if (!liveServiceKeys.includes(c.key)) return '<div class="service-toggle service-planned"><span>' + c.icon + " " + esc(c.name) + '</span><small>Planned</small></div>';
    return '<label class="service-toggle"><span>' + c.icon + ' ' + esc(c.name) + '</span><input type="checkbox" ' + (data.services.find((s) => s.key === c.key)?.enabled ? "checked" : "") + ' onchange="App.toggleService(\'' + c.key + '\',this.checked)"><i></i></label>';
  }
  function sectionTitle(title, action, label) {
    return '<div class="section-heading"><h2>' + title + "</h2>" + (action ? '<button class="text-link" onclick="' + action + '">' + (label || "See all") + icon("arrow", 16) + "</button>" : "") + "</div>";
  }
  function catalogLoading() {
    return '<main class="page-content"><section class="notice-card catalog-state" role="status"><span class="loading-mark" aria-hidden="true"></span><h1>Opening your campus</h1><p>Loading approved stores and available products.</p></section></main>';
  }
  function catalogFailure() {
    return '<main class="page-content"><section class="notice-card catalog-state" role="alert"><span class="eyebrow">CAMPUS CATALOG</span><h1>We could not load stores.</h1><p>' + esc(liveCatalog.error || "Try again in a moment.") + '</p><button class="btn btn-secondary" onclick="App.refreshCatalog()">Try again</button></section></main>';
  }
  function catalogEmpty() {
    return '<main class="page-content"><section class="empty-state catalog-state"><span class="eyebrow">' + esc(runtime.campusLabel || "YOUR CAMPUS") + '</span><h1>Good things are coming to your campus.</h1><p>We’re onboarding local stores right now. Approved stores and services will appear here as they join. Check again later to see approved listings.</p><div class="customer-empty-actions"><button class="btn btn-lime" onclick="App.refreshCatalog()">Check for stores</button><button class="text-link" onclick="App.setPage(\'profile\')">Become a merchant</button></div></section></main>';
  }
  function liveBusinessCard(business) {
    const count = liveCatalog.products.filter((product) => product.businessId === business.id).length;
    const mark = String(business.name || "U").trim().split(/\s+/u).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
    const coverImage = isSafeCloudinaryImageUrl(business.coverPath)
      ? '<img class="live-merchant-photo" src="' + esc(business.coverPath) + '" loading="lazy" decoding="async" alt="" onerror="this.remove()">'
      : "";
    const logoImage = isSafeCloudinaryImageUrl(business.logoPath)
      ? '<img src="' + esc(business.logoPath) + '" loading="lazy" decoding="async" alt="" onerror="this.remove()">'
      : "";
    const availability = business.isOpen === true ? "Open now" : business.isOpen === false ? "Closed" : "Hours unavailable";
    const availabilityStyle = business.isOpen === true ? " is-open" : " is-not-open";
    return '<button class="merchant-card live-merchant-card" onclick="App.openMerchant(\'' + esc(business.id) + '\')"><div class="merchant-art live-merchant-art">' + coverImage + '<span class="live-merchant-logo">' + logoImage + '<span class="merchant-monogram">' + esc(mark) + '</span></span><span class="merchant-open' + availabilityStyle + '"><i aria-hidden="true"></i> ' + availability + '</span></div><div class="merchant-meta"><div><h3>' + esc(business.name) + '</h3><p>' + esc(business.description || business.type || "Campus store") + (business.campusName ? " · " + esc(business.campusName) : "") + (business.distanceLabel ? " · " + esc(business.distanceLabel) : "") + '</p></div></div><div class="merchant-foot"><span>Delivery ' + esc(business.deliveryFee) + '</span><span>' + count + (count === 1 ? " item" : " items") + '</span></div></button>';
  }
  function liveProductCard(product) {
    const category = liveCatalog.categories.find((item) => item.id === product.categoryId);
    const isFavorite = liveFavoritesState.favorites.some(item => item.product_id === product.id);
    const fallback = '<span class="live-product-image-fallback" aria-hidden="true">' + icon("bag", 26) + '</span>';
    const imageMarkup = (isSafeCloudinaryImageUrl(product.imagePath)
      ? '<img class="live-product-photo" loading="lazy" decoding="async" alt="' + esc(product.name) + '" src="' + esc(product.imagePath) + '" onerror="this.remove()">'
      : "") + fallback;
    return '<article class="product-card live-product-card"><button class="product-art live-product-art" type="button" onclick="App.openProduct(\'' + esc(product.id) + '\')" aria-label="View ' + esc(product.name) + '">' + imageMarkup + '</button><div class="product-info"><button class="product-name-text live-product-name" type="button" onclick="App.openProduct(\'' + esc(product.id) + '\')">' + esc(product.name) + '</button><span class="product-merchant">' + esc(product.businessName) + (category ? " · " + esc(category.name) : "") + '</span><p class="live-product-description">' + esc(product.description || "") + '</p><div class="product-price-row"><strong>' + esc(product.price) + '</strong><button class="add-mini" type="button" onclick="App.addToCart(\'' + esc(product.id) + '\')" aria-label="Add ' + esc(product.name) + ' to bag" title="Add to your saved bag">' + icon("plus", 16) + '</button></div></div></article>';
  }
  function liveCatalogView() {
    const catalogIsLoading = liveCatalog.status === "loading" || liveCatalog.status === "idle";
    const catalogHasError = liveCatalog.status === "error";
    const isHome = data.page === "home";
    const query = data.search.trim().toLocaleLowerCase();
    const products = liveCatalog.products.filter((product) => {
      const category = liveCatalog.categories.find((item) => item.id === product.categoryId);
      const queryMatch = !query || (product.name + " " + product.description + " " + product.businessName + " " + (category?.name || "")).toLocaleLowerCase().includes(query);
      const categoryMatch = data.category === "All" || category?.name.toLocaleLowerCase() === data.category.toLocaleLowerCase();
      return queryMatch && categoryMatch;
    });
    const matchingBusinessIds = new Set(products.map((product) => product.businessId));
    const businesses = liveCatalog.businesses.filter((business) => {
      const queryMatch = !query || (business.name + " " + business.description + " " + business.type).toLocaleLowerCase().includes(query) || matchingBusinessIds.has(business.id);
      return queryMatch && (data.category === "All" || matchingBusinessIds.has(business.id));
    });
    const named = (a,b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id);
    businesses.sort((a,b) => (customerBrowse.storeSort === 'price' ? (a.deliveryFeeKobo || 0) - (b.deliveryFeeKobo || 0) : 0) || named(a,b));
    products.sort((a,b) => (customerBrowse.productSort === 'price' ? (a.priceKobo || 0) - (b.priceKobo || 0) : 0) || named(a,b));
    const storePage = paginateCustomer(businesses, 'stores', 6);
    const productPage = paginateCustomer(products, 'products', 8);
    const visibleBusinesses = storePage.items;
    const visibleProducts = productPage.items;
    const categoryNames = [...new Set(liveCatalog.categories.map((item) => item.name).filter((name) => typeof name === "string" && name.trim()))];
    const categoryIcon = (name) => ({Food:"🍲",Groceries:"🛒",Drinks:"🥤",Snacks:"🍪",Essentials:"🧴",Parcels:"📦",Laundry:"🧺",Errands:"🛵"})[name] || "⌕";
    const categoryTiles = categoryNames.slice(0,6).map((name) => '<button class="live-category-tile" type="button" aria-pressed="' + (data.category === name) + '" onclick="App.chooseCategory('+esc(JSON.stringify(name))+')"><span class="live-category-icon" aria-hidden="true">'+categoryIcon(name)+'</span><strong>'+esc(name)+'</strong></button>').join("");
    const filters = ["All", ...categoryNames].map((name) => pill(name, data.category === name, "App.chooseCategory(" + JSON.stringify(name) + ")")).join("");
    const exploreHero = '<section class="live-explore-heading"><span class="live-eyebrow"><i></i> YOUR CAMPUS, OPEN</span><h1>Explore your campus.</h1><p>Search approved stores and items available to your campus.</p></section>';
    const mapSection =
      '<section class="content-section live-map-section"><div class="live-section-heading"><div><span class="eyebrow">CAMPUS MAP</span><h2>Places around Choba</h2><p class="live-map-intro">Explore reviewed public landmarks and UNIVERY stores around UNIPORT, Choba, Alakahia and Umoku.</p></div></div><div class="live-campus-directory"><aside class="live-place-sidebar" aria-label="Campus places"><label class="live-place-search"><span aria-hidden="true">⌕</span><input id="campus-place-search" type="search" placeholder="Search places" autocomplete="off" aria-label="Search mapped places"></label><div class="live-place-legend" aria-label="Map pin legend"><span><i aria-hidden="true"></i>Public places</span><span><i class="business" aria-hidden="true"></i>UNIVERY stores</span></div><div class="live-place-categories" aria-label="Filter places">' + ["All","Academic","Library","Accommodation","Food","Groceries","Shops","Laundry","Transport","Services","Health","Sports","Worship","Landmarks","Businesses"].map((name,index)=>'<button type="button" class="live-place-filter'+(index===0?" active":"")+'" data-place-category="'+name.toLowerCase()+'" aria-pressed="'+(index===0?'true':'false')+'">'+name+'</button>').join("") + '</div><div id="campus-place-results" class="live-place-results" aria-live="polite"><p class="live-place-loading">Loading verified places and approved stores…</p></div></aside><div class="live-map-canvas"><div class="live-map-tools"><button id="campus-reset-map" class="live-map-reset" type="button" aria-label="Recenter on campus">Campus</button><button id="campus-locate-me" class="live-map-locate" type="button">Use my location</button></div><div id="campus-explore-map" class="live-order-map" role="application" aria-label="Interactive map of mapped places near Choba, UNIPORT, Alakahia and Umoku"></div><p id="campus-explore-map-summary" class="live-order-map-summary" role="status">Loading verified public places and approved UNIVERY stores…</p></div></div><p class="live-map-attribution-note">Public pins are source-reviewed directory entries; UNIVERY businesses are shown separately. Choose walking, bicycle, motorbike or bus directions inside UNIVERY, or open the destination in Google Maps. Place coverage is not exhaustive, and map visibility does not guarantee delivery availability.</p></section>';
    const businessMore = businesses.length > 1 ? '<label class="customer-sort">Sort stores<select id="store-sort" aria-label="Sort stores" onchange="App.sortCustomerResults(\'storeSort\',this.value)"><option value="name"' + (customerBrowse.storeSort === 'name' ? ' selected' : '') + '>Name: A–Z</option><option value="price"' + (customerBrowse.storeSort === 'price' ? ' selected' : '') + '>Lowest delivery fee</option></select></label>' : '';
    const businessSection = visibleBusinesses.length
      ? '<section class="content-section live-section" id="campus-stores"><div class="live-section-heading"><div><span class="eyebrow">REAL CAMPUS STORES</span><h2 id="campus-stores-heading" tabindex="-1">'+ (query ? "Stores matching your search" : "Around your campus") +'</h2></div><div class="live-section-meta">'+businessMore+'<span class="live-section-count">'+businesses.length+' '+(businesses.length===1?"store":"stores")+'</span></div></div><div class="merchant-grid">'+visibleBusinesses.map(liveBusinessCard).join("")+'</div>'+customerPagination('stores', storePage, 'Stores', 'campus-stores')+'</section>'
      : liveCatalog.businesses.length
        ? '<section class="content-section live-section" id="campus-stores"><div class="live-section-heading"><div><span class="eyebrow">CAMPUS MARKETPLACE</span><h2>No matching stores</h2></div></div><div class="live-empty-inline"><p>No approved stores match this search or category. Try changing your filters.</p><button class="btn btn-secondary" onclick="App.clearSearch()">Clear filters</button></div></section>'
        : liveCatalog.status === "ready"
        ? '<section class="content-section live-section" id="campus-stores"><div class="live-section-heading"><div><span class="eyebrow">CAMPUS MARKETPLACE</span><h2>Stores are joining UNIVERY</h2></div></div><section class="live-empty-card"><div class="live-empty-art" aria-hidden="true"><span class="live-empty-bag">U</span><i></i><i></i></div><div><h3>No approved stores here yet</h3><p>We’re welcoming campus merchants. Once stores are approved, you’ll find their menus and services right here.</p><div class="customer-empty-actions"><button class="btn btn-primary" onclick="App.refreshCatalog()">Check for stores</button><button class="text-link" onclick="App.setPage(\'profile\')">Register as a merchant <span aria-hidden="true">→</span></button></div></div></section></section>'
        : "";
    const productMore = products.length > 1 ? '<label class="customer-sort">Sort items<select id="product-sort" aria-label="Sort items" onchange="App.sortCustomerResults(\'productSort\',this.value)"><option value="name"' + (customerBrowse.productSort === 'name' ? ' selected' : '') + '>Name: A–Z</option><option value="price"' + (customerBrowse.productSort === 'price' ? ' selected' : '') + '>Lowest item price</option></select></label>' : '';
    const productSection = visibleProducts.length
      ? '<section class="content-section live-section" id="campus-products"><div class="live-section-heading"><div><span class="eyebrow">AVAILABLE NOW</span><h2 id="campus-products-heading" tabindex="-1">'+(query?"Products matching your search":"Available campus items")+'</h2></div><div class="live-section-meta">'+productMore+'<span class="live-section-count">'+products.length+' '+(products.length===1?"item":"items")+'</span></div></div><div class="product-grid">'+visibleProducts.map(liveProductCard).join("")+'</div>'+customerPagination('products', productPage, 'Items', 'campus-products')+'</section>'
      : (liveCatalog.products.length ? '<section class="content-section live-section"><div class="live-section-heading"><div><span class="eyebrow">MARKETPLACE</span><h2>No matching products</h2></div></div><div class="live-empty-inline"><p>Try a different category or search.</p><button class="btn btn-secondary" onclick="App.clearSearch()">Clear search</button></div></section>' : "");
    const address = liveAddressState.addresses.find(item => item.id === data.selectedAddress);
    const firstName = String(runtime.profile?.full_name || '').trim().split(/\s+/u)[0];
    const locationBand = '<section class="customer-location-band" aria-label="Delivery location"><button class="customer-location-choice" type="button" onclick="App.openAddresses()">' + icon('pin',20) + '<span><small>DELIVER TO</small><strong>' + esc(address?.label || 'Choose a delivery location') + '</strong><span>' + esc(address?.addressLine1 || runtime.campusLabel || 'Your campus') + '</span></span>' + icon('chevron',16) + '</button><span class="customer-coverage-note">Delivery availability and fees are checked at checkout.</span></section>';
    const activeOrders = (liveOrderState.activePage?.orders || liveOrderState.orders || []).filter(order => !terminalOrderStatuses.includes(order.status));
    const activeOrder = activeOrders[0];
    const orderSummary = activeOrder ? '<section class="customer-active-order"><span class="customer-order-symbol" aria-hidden="true">' + icon('bag',23) + '</span><div><small>YOUR CURRENT ORDER</small><h2>' + esc(customerOrderPresentation(activeOrder).label) + '</h2><p>' + esc(activeOrder.merchant_businesses?.name || 'Campus store') + ' · ' + money(Number(activeOrder.total_kobo || 0)/100) + '</p></div><button type="button" class="btn btn-primary" onclick="App.openLiveOrder(&quot;' + esc(activeOrder.id) + '&quot;)">' + (activeOrder.status === 'awaiting_payment' ? 'Review & pay' : 'View order') + icon('arrow',16) + '</button></section>' : '';
    const homeHero = isHome ? '<section class="customer-welcome"><div><span class="eyebrow">YOUR CAMPUS, DELIVERED</span><p class="customer-greeting">' + (firstName ? 'Hi, ' + esc(firstName) + '.' : 'Welcome to UNIVERY.') + '</p><h1>What do you need<br><em>on campus today?</em></h1><p>Food and essentials from your campus stores.</p></div><div class="customer-quick-actions"><button type="button" onclick="App.setPage(\'orders\')">' + icon('receipt',21) + '<span>My orders<small>Progress & history</small></span>' + icon('arrow',16) + '</button><button type="button" onclick="App.setPage(\'favorites\')">' + icon('heart',21) + '<span>Saved favourites<small>Your stores & items</small></span>' + icon('arrow',16) + '</button></div></section>' : exploreHero;
    const mapToggle = '<div class="customer-map-toggle"><div><strong>Find your way around campus</strong><p>Explore public places and campus stores.</p></div><button type="button" id="campus-map-toggle" class="btn btn-secondary" aria-expanded="' + customerBrowse.mapOpen + '" aria-controls="campus-map-panel" onclick="App.toggleCampusMap()">' + icon('pin',17) + (customerBrowse.mapOpen ? 'Hide campus map' : 'Open campus map') + '</button></div><div id="campus-map-panel">' + (customerBrowse.mapOpen ? mapSection.replace('<h2>Places around Choba</h2>', '<h2 id="campus-map-heading" tabindex="-1">Places around Choba</h2>') : '') + '</div>';
    const categorySection = isHome && categoryTiles
      ? '<section class="live-categories"><div class="live-section-heading"><div><span class="eyebrow">WHAT ARE YOU IN THE MOOD FOR?</span><h2>Shop by category</h2></div></div><div class="live-category-grid">'+categoryTiles+'</div></section>'
      : "";
    const filterSection = !isHome ? '<div class="live-filter-wrap"><div class="filter-row">'+filters+'</div></div>' : "";
    const catalogStatusSection = catalogIsLoading
      ? '<section class="content-section live-catalog-status" role="status"><span class="loading-mark" aria-hidden="true"></span><span>Loading approved stores and products…</span></section>'
      : catalogHasError
        ? '<section class="content-section live-catalog-status" role="alert"><strong>Store listings are temporarily unavailable.</strong><span>'+esc(liveCatalog.error || "The campus map is still available. Try reloading the store listings.")+'</span><button class="btn btn-secondary" onclick="App.refreshCatalog()">Retry listings</button></section>'
        : "";
    return '<main class="page-content live-marketplace'+(isHome?" live-marketplace-home":" live-marketplace-explore")+'">'+locationBand+homeHero+(isHome ? orderSummary : '')+categorySection+filterSection+catalogStatusSection+businessSection+productSection+mapToggle+'</main>';
  }
  function liveMerchantView() {
    if (liveCatalog.status === "loading" || liveCatalog.status === "idle") return catalogLoading();
    if (liveCatalog.status === "error") return catalogFailure();
    const business = liveCatalog.businesses.find((item) => item.id === data.activeMerchant);
    if (!business) return liveCatalogView();
    const allProducts = liveCatalog.products.filter((item) => item.businessId === business.id);
    const storeCategories = [...new Map(
      liveCatalog.categories
        .filter((item) => item.businessId === business.id)
        .map((item) => [item.name, item])
    ).values()];
    const storeQuery = data.storeSearch.trim().toLocaleLowerCase();
    const products = allProducts.filter((item) => {
      const category = liveCatalog.categories.find((categoryItem) => categoryItem.id === item.categoryId);
      const queryMatch = !storeQuery || (item.name + " " + item.description + " " + (category?.name || "")).toLocaleLowerCase().includes(storeQuery);
      const categoryMatch = data.storeCategory === "All" || category?.name === data.storeCategory;
      return queryMatch && categoryMatch;
    });
    const categoryFilters = ["All", ...storeCategories.map((item) => item.name)]
      .map((name) => pill(name, data.storeCategory === name, "App.filterStore(" + JSON.stringify(name) + ")"))
      .join("");
    const coverImage = isSafeCloudinaryImageUrl(business.coverPath)
      ? '<img class="live-store-cover" src="' + esc(business.coverPath) + '" loading="lazy" decoding="async" alt="" onerror="this.parentElement.classList.remove(\'has-cover\');this.remove()">'
      : "";
    const logoImage = isSafeCloudinaryImageUrl(business.logoPath)
      ? '<img src="' + esc(business.logoPath) + '" loading="lazy" decoding="async" alt="" onerror="this.remove()">'
      : "";
    const storeMark = String(business.name).split(/\s+/u).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
    const statusLabel = business.isOpen ? "Open now" : "Currently closed";
    const statusClass = business.isOpen ? "store-open" : "store-open store-closed";
    const operatingDays = [
      ["monday", "Mon"], ["tuesday", "Tue"], ["wednesday", "Wed"], ["thursday", "Thu"],
      ["friday", "Fri"], ["saturday", "Sat"], ["sunday", "Sun"]
    ];
    const validHours = business.operatingHours && operatingDays.every(([day]) => {
      const hours = business.operatingHours[day];
      return hours && typeof hours.closed === "boolean" &&
        (hours.closed || (typeof hours.open === "string" && typeof hours.close === "string"));
    });
    const openingHours = validHours
      ? '<details class="live-store-hours"><summary>Opening hours · local campus time</summary><dl>' + operatingDays.map(([day, label]) => {
        const hours = business.operatingHours[day];
        return '<div><dt>' + label + '</dt><dd>' + (hours.closed ? "Closed" : esc(hours.open) + "–" + esc(hours.close)) + '</dd></div>';
      }).join("") + '</dl></details>'
      : "";
    const breadcrumb = '<nav class="store-breadcrumb" aria-label="Store navigation"><button type="button" onclick="App.setPage(\'home\')">Home</button><span aria-hidden="true">/</span><button type="button" onclick="App.setPage(\'explore\')">Explore</button><span aria-hidden="true">/</span><strong>' + esc(business.name) + '</strong></nav>';
    const hero = '<div class="store-hero live-store-hero' + (coverImage ? ' has-cover' : '') + '">' + coverImage + '<div class="store-hero-mark"><span class="live-store-logo">' + logoImage + '<span>' + esc(storeMark) + '</span></span></div><div><span class="eyebrow">' + esc(business.publicAddress || runtime.campusLabel || "YOUR CAMPUS") + '</span><h1>' + esc(business.name) + '</h1><p>' + esc(business.description || business.type || "Campus store") + '</p><div class="store-stats"><span>Delivery ' + esc(business.deliveryFee) + '</span><span>' + allProducts.length + (allProducts.length === 1 ? " available item" : " available items") + '</span></div>'+openingHours+'</div><span class="' + statusClass + '"><i></i> ' + statusLabel + '</span></div>';
    const isStoreFavorite = liveFavoritesState.favorites.some(item => item.business_id === business.id);
    const favoriteStore = data.mode === "customer" && (runtime.roles || []).includes("customer") ? '<button type="button" class="btn btn-secondary" onclick="App.toggleFavorite(\'business\',\'' + esc(business.id) + '\')">' + (isStoreFavorite ? "♥ Saved store" : "♡ Save store") + '</button>' : "";
    const chat = data.mode === "customer" && (runtime.roles || []).includes("customer")
      ? '<div class="store-chat-cta"><button class="btn btn-secondary" onclick="App.startMerchantChat(\'' + esc(business.id) + '\')">Message this store</button><span>Ask the merchant about items before ordering.</span></div>'
      : "";
    const menuPage = paginateCustomer(products, 'menu', 12);
    const menuBody = products.length
      ? '<div class="product-grid">' + menuPage.items.map(liveProductCard).join("") + '</div>' + customerPagination('menu',menuPage,'Menu items','store-menu')
      : '<div class="empty-state store-empty-state"><h3>' + (allProducts.length ? "No matching items" : "No available products") + '</h3><p>' + (allProducts.length ? "Try another search or category." : "This store has no available products right now.") + '</p>' + (allProducts.length ? '<button class="btn btn-secondary" type="button" onclick="App.clearStoreFilters()">Clear store filters</button>' : "") + '</div>';
    const menu = '<section class="content-section live-store-menu" id="store-menu"><div class="store-menu-heading"><div><h2 id="store-menu-heading" tabindex="-1">Menu &amp; products</h2><p>Only available items are shown.</p></div><span>' + allProducts.length + ' items</span></div><div class="store-toolbar"><label class="store-search">' + icon("search", 17) + '<input id="store-search" type="search" aria-label="Search this store" placeholder="Search this menu" value="' + esc(data.storeSearch) + '" oninput="App.searchStore(this.value)"></label><div class="store-category-row" aria-label="Store categories">' + categoryFilters + '</div></div>' + menuBody + '</section>';
    return '<main class="page-content live-store-page">' + breadcrumb + hero + favoriteStore + chat + menu + '<p class="catalog-readonly-note">Add products to your bag and check out securely with Paystack.</p></main>';
  }


  async function refreshNotificationPreferences(force = false) {
    if (runtime.preview || !runtime.user?.id || !window.UNIVERY_SUPABASE) return;
    const userId = runtime.user.id;
    if (!force && notificationPreferencesState.userId === userId && notificationPreferencesState.status !== "idle") return;
    notificationPreferencesState = { status: "loading", userId, preferences: notificationPreferencesState.preferences, error: "" };
    try {
      const { data: row, error } = await window.UNIVERY_SUPABASE.from("notification_preferences")
        .select("order_updates,delivery_updates,promotions,referrals,chat_messages,email_enabled,quiet_hours_start,quiet_hours_end,timezone")
        .eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (runtime.user?.id !== userId) return;
      notificationPreferencesState = {
        status: "ready", userId, error: "",
        preferences: row || { order_updates: true, delivery_updates: true, promotions: false, referrals: true, chat_messages: true, email_enabled: true, quiet_hours_start: null, quiet_hours_end: null, timezone: "Africa/Lagos" }
      };
    } catch (error) {
      notificationPreferencesState = { status: "error", userId, preferences: null, error: safeCustomerError(error, "Could not load notification preferences.") };
    }
    if (data.page === "profile") render();
  }
  async function updateNotificationPreference(key, value) {
    const allowed = ["order_updates", "delivery_updates", "promotions", "referrals", "chat_messages", "email_enabled"];
    if (!allowed.includes(key) || !runtime.user?.id || !window.UNIVERY_SUPABASE) return;
    const current = notificationPreferencesState.preferences || {};
    const preferences = { ...current, [key]: Boolean(value) };
    notificationPreferencesState = { ...notificationPreferencesState, status: "saving", preferences };
    render();
    try {
      const { error } = await window.UNIVERY_SUPABASE.from("notification_preferences")
        .upsert({ user_id: runtime.user.id, ...preferences, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
      notificationPreferencesState = { ...notificationPreferencesState, status: "ready", preferences, error: "" };
      showToast("Notification preference saved.");
    } catch (error) {
      notificationPreferencesState = { ...notificationPreferencesState, status: "error", preferences: current, error: safeCustomerError(error, "Could not save this preference.") };
      showToast(notificationPreferencesState.error);
    }
    render();
  }
  async function saveQuietHours(event) {
    event.preventDefault();
    if (!runtime.user?.id || !window.UNIVERY_SUPABASE) return;
    const form = event.currentTarget, values = new FormData(form);
    const start = String(values.get("quiet_start") || ""), end = String(values.get("quiet_end") || "");
    if (Boolean(start) !== Boolean(end)) return showToast("Choose both quiet-hour times, or leave both blank.");
    try {
      const current = notificationPreferencesState.preferences || {};
      const { error } = await window.UNIVERY_SUPABASE.from("notification_preferences").upsert({
        user_id: runtime.user.id,
        order_updates: current.order_updates ?? true,
        delivery_updates: current.delivery_updates ?? true,
        promotions: current.promotions ?? false,
        referrals: current.referrals ?? true,
        chat_messages: current.chat_messages ?? true,
        email_enabled: current.email_enabled ?? true,
        quiet_hours_start: start || null, quiet_hours_end: end || null,
        timezone: "Africa/Lagos", updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (error) throw error;
      await refreshNotificationPreferences(true);
      showToast(start ? "Quiet hours saved." : "Quiet hours cleared.");
    } catch (error) { showToast(safeCustomerError(error, "Could not save quiet hours.")); }
  }
  function notificationPreferencesMarkup() {
    if (runtime.preview || !runtime.user?.id) return "";
    if (notificationPreferencesState.status === "idle" || notificationPreferencesState.userId !== runtime.user.id) void refreshNotificationPreferences();
    if (notificationPreferencesState.status === "loading" || notificationPreferencesState.status === "idle") return '<div class="settings-section"><h3>Notification preferences</h3><p class="muted">Loading your preferences…</p></div>';
    if (notificationPreferencesState.status === "error" && !notificationPreferencesState.preferences) return '<div class="settings-section"><h3>Notification preferences</h3><p class="muted">' + esc(notificationPreferencesState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshNotificationPreferences()">Try again</button></div>';
    const p = notificationPreferencesState.preferences || {};
    const rows = [["email_enabled","Email updates","Account and service emails"],["order_updates","Order updates","Changes to your order status"],["delivery_updates","Delivery updates","Rider and handoff progress"],["chat_messages","Chat messages","New customer, merchant or rider messages"],["referrals","Referral updates","Referral qualification and reward changes"],["promotions","Promotions","Optional offers and campus campaigns"]];
    return '<div class="settings-section notification-preferences"><h3>Notification preferences</h3><p class="muted">Choose which updates you want to receive. Essential account and security notices may still be sent.</p>' + rows.map(([key,label,description]) => '<label class="notification-preference-row"><span><strong>' + label + '</strong><small>' + description + '</small></span><input type="checkbox" ' + (p[key] ? "checked" : "") + ' onchange="App.updateNotificationPreference(&quot;' + key + '&quot;,this.checked)" aria-label="' + label + '"></label>').join("") + '<form class="quiet-hours-form" onsubmit="App.saveQuietHours(event)"><strong>Quiet hours · Africa/Lagos</strong><div><label>From<input type="time" name="quiet_start" value="' + esc(p.quiet_hours_start || "") + '"></label><label>Until<input type="time" name="quiet_end" value="' + esc(p.quiet_hours_end || "") + '"></label><button class="btn btn-secondary" type="submit">Save hours</button></div><small>Leave both blank to turn quiet hours off. Essential account and security notices may still be delivered.</small></form>' + (notificationPreferencesState.status === "saving" ? '<small class="muted">Saving…</small>' : "") + '</div>';
  }

  async function refreshFavorites(force = false) {
    if (runtime.preview || !runtime.user?.id || !window.UNIVERY_SUPABASE) return;
    const userId = runtime.user.id;
    if (!force && liveFavoritesState.userId === userId && liveFavoritesState.status !== "idle") return;
    liveFavoritesState = { ...liveFavoritesState, status: "loading", error: "", userId };
    try {
      const client = window.UNIVERY_SUPABASE;
      const { data: rows, error } = await client.from("user_favorites").select("id,product_id,business_id,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const favorites = rows || [];
      const productIds = [...new Set(favorites.map(row => row.product_id).filter(Boolean))];
      const businessIds = [...new Set(favorites.map(row => row.business_id).filter(Boolean))];
      const [productsResult, businessesResult] = await Promise.all([
        productIds.length ? client.from("products").select("id,name,price_kobo,image_path,is_available,business_id").in("id", productIds) : Promise.resolve({ data: [], error: null }),
        businessIds.length ? client.from("merchant_businesses").select("id,name,slug,logo_path,is_open,status").in("id", businessIds) : Promise.resolve({ data: [], error: null })
      ]);
      if (productsResult.error) throw productsResult.error;
      if (businessesResult.error) throw businessesResult.error;
      const products = new Map((productsResult.data || []).map(row => [row.id, row]));
      const businesses = new Map((businessesResult.data || []).map(row => [row.id, row]));
      if (runtime.user?.id !== userId) return;
      liveFavoritesState = { status: "ready", userId, error: "", favorites: favorites.map(row => ({ ...row, product: products.get(row.product_id) || null, business: businesses.get(row.business_id) || null })) };
    } catch (error) {
      liveFavoritesState = { status: "error", userId, favorites: [], error: safeCustomerError(error, "Could not load your saved items.") };
    }
  }
  async function toggleFavorite(kind, id) {
    if (runtime.preview || !runtime.user?.id || !window.UNIVERY_SUPABASE) return showToast("Saved items are available to signed-in customers.");
    const field = kind === "business" ? "business_id" : "product_id";
    if (!["business_id", "product_id"].includes(field) || !id) return;
    const existing = liveFavoritesState.favorites.find(row => row[field] === id);
    try {
      const client = window.UNIVERY_SUPABASE;
      if (existing) {
        const { error } = await client.from("user_favorites").delete().eq("id", existing.id).eq("user_id", runtime.user.id);
        if (error) throw error;
      } else {
        const { error } = await client.from("user_favorites").insert({ user_id: runtime.user.id, [field]: id });
        if (error) throw error;
      }
      await refreshFavorites(true);
      if (["favorites", "product", "merchant"].includes(data.page)) render();
      showToast(existing ? "Removed from saved items." : "Added to saved items.");
    } catch (error) { showToast(safeCustomerError(error, "Could not update saved items.")); }
  }
  function pageFavorites() {
    if (liveFavoritesState.status === "idle" || liveFavoritesState.userId !== runtime.user?.id) void refreshFavorites(true);
    if (liveFavoritesState.status === "loading" || liveFavoritesState.status === "idle") return '<main class="page-content"><div class="empty-state"><h3>Loading your saved items…</h3></div></main>';
    if (liveFavoritesState.status === "error") return '<main class="page-content"><div class="notice-card"><p>' + esc(liveFavoritesState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshFavorites()">Try again</button></div></main>';
    const cards = liveFavoritesState.favorites.map(row => {
      const item = row.product || row.business;
      if (!item) return "";
      const isProduct = Boolean(row.product);
      const imagePath = isProduct ? item.image_path : item.logo_path;
      const image = isSafeCloudinaryImageUrl(imagePath);
      const title = item.name || "Saved item";
      const subtitle = isProduct ? money(Number(item.price_kobo || 0) / 100) : (item.is_open ? "Open now" : "Currently closed");
      const kind = isProduct ? "product" : "business";
      return '<article class="favorite-row"><div class="favorite-thumb">' + (image ? '<img src="' + esc(imagePath) + '" alt="" loading="lazy">' : '<span>U</span>') + '</div><div class="favorite-copy"><strong>' + esc(title) + '</strong><small>' + esc(subtitle) + '</small></div><button class="btn btn-secondary" onclick="App.toggleFavorite(\'' + kind + '\',\'' + esc(item.id) + '\')">Remove</button></article>';
    }).join("");
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">YOUR SHORTLIST</span><h1>Saved items</h1><p>Stores and products you want to find again.</p></div><button class="btn btn-secondary" onclick="App.setPage(\'explore\')">Explore stores</button></div>' + (cards || '<div class="empty-state"><span class="empty-illustration">♡</span><h3>Nothing saved yet</h3><p>Save a store or product and it will appear here.</p><button class="btn btn-lime" onclick="App.setPage(\'explore\')">Explore campus</button></div>') + '</main>';
  }


  async function refreshProductReviews(productId, force = false) {
    if (!productId || !window.UNIVERY_SUPABASE) return;
    const current = liveProductReviews.get(productId);
    if (!force && current && current.status !== "idle") return;
    liveProductReviews.set(productId, { status: "loading", reviews: [], error: "" });
    try {
      const { data: reviews, error } = await window.UNIVERY_SUPABASE.from("product_reviews")
        .select("id,user_id,rating,title,body,status,merchant_reply,created_at")
        .eq("product_id", productId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      liveProductReviews.set(productId, { status: "ready", reviews: reviews || [], error: "" });
    } catch (error) {
      liveProductReviews.set(productId, { status: "error", reviews: [], error: safeCustomerError(error, "Reviews are temporarily unavailable.") });
    }
    if (data.page === "product" && data.activeProduct === productId) render();
  }
  async function submitProductReview(event, productId, businessId) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!runtime.user?.id || !(runtime.roles || []).includes("customer") || !window.UNIVERY_SUPABASE) return showToast("Sign in with a customer account to review a product.");
    const values = new FormData(form);
    const rating = Number(values.get("rating"));
    const title = String(values.get("title") || "").trim().slice(0, 100);
    const body = String(values.get("body") || "").trim().slice(0, 1200);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !body) return showToast("Choose a rating and write your review.");
    try {
      const client = window.UNIVERY_SUPABASE;
      const { data: purchases, error: purchaseError } = await client.from("order_items")
        .select("order_id,orders!inner(customer_id,status)")
        .eq("product_id", productId).eq("orders.customer_id", runtime.user.id)
        .in("orders.status", ["delivered", "completed"]).limit(20);
      if (purchaseError) throw purchaseError;
      if (!purchases?.length) return showToast("Only customers with a completed delivery can review this product.");
      const orderIds = purchases.map(row => row.order_id);
      const { data: prior, error: priorError } = await client.from("product_reviews")
        .select("id,order_id").eq("product_id", productId).eq("user_id", runtime.user.id).in("order_id", orderIds);
      if (priorError) throw priorError;
      const usedOrderIds = new Set((prior || []).map(row => row.order_id));
      const eligiblePurchase = purchases.find(row => !usedOrderIds.has(row.order_id));
      if (!eligiblePurchase) return showToast("You have already reviewed this product for every completed purchase.");
      const { error } = await client.from("product_reviews").insert({
        product_id: productId, business_id: businessId, user_id: runtime.user.id,
        order_id: eligiblePurchase.order_id, rating, title: title || null, body, status: "pending"
      });
      if (error) throw error;
      form.reset();
      showToast("Review submitted. It will appear publicly after moderation.");
      await refreshProductReviews(productId, true);
    } catch (error) { showToast(safeCustomerError(error, "Could not submit your review.")); }
  }
  function productReviewsMarkup(product, business) {
    const state = liveProductReviews.get(product.id) || { status: "idle", reviews: [], error: "" };
    if (state.status === "idle") void refreshProductReviews(product.id);
    const rows = state.reviews || [];
    const average = rows.filter(row => row.status === "published").reduce((sum, row, _, all) => sum + Number(row.rating || 0) / all.length, 0);
    const reviewRows = rows.map(row => '<article class="product-review-row"><div class="product-review-rating" aria-label="' + Number(row.rating) + ' out of 5 stars">' + "★".repeat(Number(row.rating)) + "☆".repeat(5 - Number(row.rating)) + '</div><strong>' + esc(row.title || "Customer review") + '</strong><p>' + esc(row.body || "") + '</p><small>' + (row.status === "published" ? "Verified customer review" : "Your review · awaiting moderation") + ' · ' + esc(fmtTime(row.created_at)) + '</small>' + (row.status === "published" && row.merchant_reply ? '<div class="product-review-merchant-reply"><strong>Store reply</strong><p>' + esc(row.merchant_reply) + '</p></div>' : '') + '</article>').join("");
    const reviewForm = runtime.user?.id && (runtime.roles || []).includes("customer")
      ? '<form class="product-review-form" onsubmit="App.submitProductReview(event,&quot;' + esc(product.id) + '&quot;,&quot;' + esc(business.id) + '&quot;)"><h3>Review this product</h3><p>Reviews are accepted only after a completed delivery and are moderated before publication.</p><label>Rating<select name="rating" required><option value="">Choose a rating</option><option value="5">★★★★★ · Excellent</option><option value="4">★★★★ · Good</option><option value="3">★★★ · Okay</option><option value="2">★★ · Poor</option><option value="1">★ · Very poor</option></select></label><label>Review title<input name="title" maxlength="100" placeholder="Summarize your experience"></label><label>Your review<textarea name="body" maxlength="1200" required placeholder="What should other students know?"></textarea></label><button class="btn btn-lime" type="submit">Submit review</button></form>'
      : '<p class="muted">Sign in with a customer account to review a product after delivery.</p>';
    return '<section class="product-reviews-section"><div class="page-intro"><div><span class="eyebrow">CUSTOMER FEEDBACK</span><h2>Reviews</h2><p>' + (rows.filter(row => row.status === "published").length ? average.toFixed(1) + ' / 5 from published reviews' : 'No published reviews yet') + '</p></div></div>' + (state.status === "loading" || state.status === "idle" ? '<p class="muted">Loading reviews…</p>' : state.status === "error" ? '<p class="muted">' + esc(state.error) + '</p>' : reviewRows || '<p class="muted">Be the first to share a verified experience after your delivery.</p>') + reviewForm + '</section>';
  }

  function liveProductView() {
    if (liveCatalog.status === "loading" || liveCatalog.status === "idle") return catalogLoading();
    if (liveCatalog.status === "error") return catalogFailure();
    const product = liveCatalog.products.find((item) => item.id === data.activeProduct);
    if (!product) return liveCatalogView();
    const business = liveCatalog.businesses.find((item) => item.id === product.businessId);
    if (!business) return liveCatalogView();
    const category = liveCatalog.categories.find((item) => item.id === product.categoryId);
    const isFavorite = liveFavoritesState.favorites.some(item => item.product_id === product.id);
    const imageMarkup = isSafeCloudinaryImageUrl(product.imagePath)
      ? '<img src="' + esc(product.imagePath) + '" alt="' + esc(product.name) + '" onerror="this.classList.add(\'image-error\');this.remove()">'
      : '<span class="live-product-detail-fallback">' + esc((category?.name || "Campus item").slice(0, 1).toUpperCase()) + '</span>';
    return '<main class="page-content live-product-page"><nav class="store-breadcrumb" aria-label="Product navigation"><button type="button" onclick="App.setPage(\'home\')">Home</button><span aria-hidden="true">/</span><button type="button" onclick="App.openMerchant(\'' + esc(business.id) + '\')">' + esc(business.name) + '</button><span aria-hidden="true">/</span><strong>' + esc(product.name) + '</strong></nav><section class="live-product-detail"><div class="live-product-detail-media">' + imageMarkup + '<span class="live-product-availability"><i></i> Available now</span></div><div class="live-product-detail-copy"><span class="eyebrow">' + esc(category?.name || "Campus item") + '</span><h1>' + esc(product.name) + '</h1><button class="live-product-store-link" type="button" onclick="App.openMerchant(\'' + esc(business.id) + '\')">' + esc(business.name) + '<span>' + icon("arrow", 15) + '</span></button><p>' + esc(product.description || "Available from this approved campus store.") + '</p><div class="live-product-detail-price"><small>Price</small><strong>' + esc(product.price) + '</strong></div><div class="live-product-detail-actions"><button class="btn btn-lime btn-full" type="button" onclick="App.addToCart(\'' + esc(product.id) + '\')">' + icon("bag", 17) + ' Add to bag</button><button class="btn btn-secondary" type="button" onclick="App.openMerchant(\'' + esc(business.id) + '\')">View store</button><button class="btn btn-secondary" type="button" onclick="App.toggleFavorite(\'product\',\'' + esc(product.id) + '\')">' + (isFavorite ? "♥ Saved" : "♡ Save item") + '</button></div><div class="live-product-detail-meta"><span><small>Delivery</small><strong>' + esc(business.deliveryFee) + '</strong></span><span><small>Status</small><strong>' + (business.isOpen ? "Store open" : "Store closed") + '</strong></span></div></div></section>' + productReviewsMarkup(product, business) + '</main>';
  }
  function pageProduct() {
    const product = productOf(data.activeProduct);
    if (!product) return pageHome();
    const merchant = merchantOf(product.merchant);
    return '<main class="page-content live-product-page"><nav class="store-breadcrumb" aria-label="Product navigation"><button type="button" onclick="App.setPage(\'home\')">Home</button><span aria-hidden="true">/</span><button type="button" onclick="App.openMerchant(\'' + esc(product.merchant) + '\')">' + esc(merchant?.name || "Store") + '</button><span aria-hidden="true">/</span><strong>' + esc(product.name) + '</strong></nav><section class="live-product-detail"><div class="live-product-detail-media product-art ' + esc(product.tone) + '"><span class="live-product-detail-fallback">' + esc(product.art) + '</span><span class="live-product-availability"><i></i> Sample availability</span></div><div class="live-product-detail-copy"><span class="eyebrow">' + esc(product.category) + '</span><h1>' + esc(product.name) + '</h1><button class="live-product-store-link" type="button" onclick="App.openMerchant(\'' + esc(product.merchant) + '\')">' + esc(merchant?.name || "Store") + '<span>' + icon("arrow", 15) + '</span></button><p>' + esc(product.detail) + '</p><div class="live-product-detail-price"><small>Sample price</small><strong>' + money(product.price) + '</strong></div><div class="live-product-detail-actions"><button class="btn btn-lime btn-full" type="button" onclick="App.addToCart(\'' + esc(product.id) + '\')">' + icon("bag", 17) + ' Add to sample bag</button><button class="btn btn-secondary" type="button" onclick="App.openMerchant(\'' + esc(product.merchant) + '\')">View store</button></div></div></section></main>';
  }
  function connectedFeatureNotice(title, description) {
    return '<main class="page-content"><section class="notice-card"><span class="eyebrow">' + esc(runtime.campusLabel || "UNIVERY") + '</span><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></section></main>';
  }
  function connectedRoleNotice() {
    const role = roleLabels[data.mode] || "Partner";
    const application = (runtime.applications || []).find((item) => item.role === (data.mode === "ambassador" ? "influencer" : data.mode));
    if (data.mode === "rider") {
      return '<main class="page-content"><section class="notice-card"><span class="eyebrow">RIDER ACCESS</span><h1>Your rider workspace is being connected.</h1><p>Your account has an approved rider role. You can optionally share live GPS while this screen is open so operations can see your latest location. Your location is not shared until you tap the button and grant browser permission.</p><div class="toolbar"><button class="btn btn-lime" onclick="App.toggleRiderLocationSharing()">' + (riderLocationSharing ? "Stop location sharing" : "Share my live location") + '</button><span class="muted">' + (riderLocationSharing ? "Location sharing is active in this open session." : "Location sharing is off.") + '</span></div><p class="muted">Live rider orders, pickup verification and earnings are still being connected.</p><button class="btn btn-secondary" onclick="App.setMode(\'customer\')">Return to customer browse</button></section></main>';
    }
    return '<main class="page-content"><section class="notice-card"><span class="eyebrow">' + esc(role.toUpperCase()) + " ACCESS" + '</span><h1>' + esc(role) + ' workspace is being connected.</h1><p>Your account has this approved role' + (application ? ". Application status: " + esc(application.status) + "." : ".") + ' Live ' + esc(role.toLowerCase()) + ' orders, inventory and earnings are not enabled yet.</p><button class="btn btn-secondary" onclick="App.setMode(\'customer\')">Return to customer browse</button></section></main>';
  }
  function distanceBetweenKm(from, to) {
    const valid = (point) => point && Number.isFinite(Number(point.latitude)) && Number.isFinite(Number(point.longitude));
    if (!valid(from) || !valid(to)) return null;
    const radians = (degrees) => degrees * Math.PI / 180;
    const dLat = radians(Number(to.latitude) - Number(from.latitude));
    const dLon = radians(Number(to.longitude) - Number(from.longitude));
    const lat1 = radians(Number(from.latitude));
    const lat2 = radians(Number(to.latitude));
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  async function getCustomerLocation() {
    if (customerLocation || customerLocationRequested || typeof navigator === "undefined" || !navigator.geolocation) return customerLocation;
    customerLocationRequested = true;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          customerLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          resolve(customerLocation);
        },
        () => resolve(null),
        { enableHighAccuracy: false, maximumAge: 120000, timeout: 4500 }
      );
    });
  }
  async function refreshLiveCatalog() {
    if (runtime.preview) return;
    const universityId = runtime.profile?.university_id;
    if (!universityId || !window.UNIVERY_CATALOG?.listUniversityCatalog) {
      liveCatalog = { ...liveCatalog, status: "error", error: "Your university marketplace is not available for this account." };
      render();
      return;
    }
    const userId = runtime.user?.id;
    liveCatalog = { ...liveCatalog, status: "loading", error: "" };
    render();
    try {
      const result = await window.UNIVERY_CATALOG.listUniversityCatalog(universityId);
      if (runtime.preview || runtime.user?.id !== userId || runtime.profile?.university_id !== universityId) return;
      const location = await getCustomerLocation();
      const businesses = (result.businesses || []).map((business) => {
        const distanceKm = location ? distanceBetweenKm(location, business) : null;
        return { ...business, distanceKm, distanceLabel: distanceKm == null ? "" : (distanceKm < 1 ? Math.round(distanceKm * 1000) + " m away" : distanceKm.toFixed(1) + " km away") };
      }).sort((left, right) => {
        if (left.distanceKm == null && right.distanceKm == null) return left.name.localeCompare(right.name);
        if (left.distanceKm == null) return 1;
        if (right.distanceKm == null) return -1;
        return left.distanceKm - right.distanceKm;
      });
      liveCatalog = { ...result, businesses, status: "ready", error: "" };
      // Rebuild store-scoped bags after catalogue arrival, including when a
      // visitor opened the bag while the initial catalogue was still loading.
      void refreshCustomerData(true);
    } catch (error) {
      if (runtime.preview || runtime.user?.id !== userId) return;
      liveCatalog = { ...liveCatalog, status: "error", error: safeCustomerError(error, "We could not load the marketplace.") };
    }
    render();
  }
  async function loadCustomerOrderPages(service, userId) {
    const [activePage, historyPage, selected] = await Promise.all([
      service.listOrderPage({ userId, scope: 'active', page: customerBrowse.activeOrders, pageSize: 6 }),
      service.listOrderPage({ userId, scope: 'history', page: customerBrowse.historyOrders, pageSize: 6 }),
      data.page === 'order' && data.selectedOrder ? service.listOrders({ userId, orderId: data.selectedOrder, limit: 1 }) : []
    ]);
    const orders = [...new Map([...activePage.orders, ...historyPage.orders, ...selected].map(order => [order.id, order])).values()];
    return { orders, activePage, historyPage };
  }
  async function refreshCustomerData(force = false) {
    if (runtime.preview || !(runtime.roles || []).includes("customer")) return;
    const service = window.UNIVERY_CUSTOMER_COMMERCE;
    const userId = runtime.user?.id;
    const campusId = runtime.profile?.campus_id;
    if (!service || !userId || !campusId) return;
    const loadKey = userId + ":" + campusId;
    if (!force && commerceLoadKey === loadKey && liveAddressState.status !== "idle" && liveCartState.status !== "idle") return;
    // A customer can change addresses while the same campus is refreshing.
    // Only the most recent request may publish its cart or delivery fees.
    const revision = ++commerceRevision;
    commerceLoadKey = loadKey;
    if (liveAddressState.status === "idle" || force) liveAddressState = { ...liveAddressState, status: "loading", error: "" };
    if (liveCartState.status === "idle" || force) liveCartState = { ...liveCartState, status: "loading", error: "" };
    if (liveOrderState.status === "idle" || force) liveOrderState = { ...liveOrderState, status: "loading", error: "" };
    render();
    const [addressesResult, cartsResult, ordersResult, refundsResult] = await Promise.allSettled([
      service.listAddresses({ userId, campusId }),
      service.listCarts({ userId, businessIds: liveCatalog.businesses.map((business) => business.id) }),
      loadCustomerOrderPages(service, userId),
      service.listMyRefundRequests({ userId })
    ]);
    if (runtime.preview || runtime.user?.id !== userId || runtime.profile?.campus_id !== campusId || commerceLoadKey !== loadKey || revision !== commerceRevision) return;
    liveAddressState = addressesResult.status === "fulfilled"
      ? { status: "ready", addresses: addressesResult.value, error: "" }
      : { status: "error", addresses: [], error: addressesResult.reason?.message || "Could not load your saved delivery locations." };
    liveCartState = cartsResult.status === "fulfilled"
      ? { status: "ready", carts: cartsResult.value, quotes: {}, error: "" }
      : { status: "error", carts: [], quotes: {}, error: cartsResult.reason?.message || "Could not load your bag." };
    liveOrderState = ordersResult.status === "fulfilled"
      ? { status: "ready", ...ordersResult.value, error: "" }
      : { status: "error", orders: [], error: safeCustomerError(ordersResult.reason, "Could not load your orders. Please retry.") };
    if (ordersResult.status === "fulfilled") {
      customerBrowse.activeOrders = ordersResult.value.activePage.page;
      customerBrowse.historyOrders = ordersResult.value.historyPage.page;
    }
    liveRefundState = refundsResult.status === "fulfilled"
      ? { status: "ready", refunds: refundsResult.value, error: "" }
      : { status: "error", refunds: [], error: refundsResult.reason?.message || "Could not load refund updates." };
    if (!data.selectedAddress || !liveAddressState.addresses.some((address) => address.id === data.selectedAddress)) {
      data.selectedAddress = liveAddressState.addresses.find((address) => address.isDefault)?.id || liveAddressState.addresses[0]?.id || null;
    }
    if (liveCartState.status === "ready" && data.selectedAddress && service.quoteDelivery) {
      const quotePairs = await Promise.all(liveCartState.carts.map(async (cart) => {
        try {
          const quote = await service.quoteDelivery({ userId, cartId: cart.id, addressId: data.selectedAddress });
          return [cart.id, quote];
        } catch (_) {
          return [cart.id, { eligible: false, error: "Delivery is not available at this pin yet. The store must have an accurate GPS pin and your address must be inside an active UNIVERY delivery zone." }];
        }
      }));
      if (runtime.preview || runtime.user?.id !== userId || runtime.profile?.campus_id !== campusId || commerceLoadKey !== loadKey || revision !== commerceRevision) return;
      liveCartState = { ...liveCartState, quotes: Object.fromEntries(quotePairs) };
    }
    render();
  }
  function stopCustomerOrderRealtime() {
    if (customerOrderRefreshTimer !== null) window.clearTimeout(customerOrderRefreshTimer);
    customerOrderRefreshTimer = null;
    if (customerOrdersChannel && window.UNIVERY_SUPABASE) {
      void window.UNIVERY_SUPABASE.removeChannel(customerOrdersChannel);
    }
    customerOrdersChannel = null;
    customerOrdersChannelUser = null;
  }
  function syncCustomerOrderRealtime() {
    const userId = runtime.user?.id;
    const client = window.UNIVERY_SUPABASE;
    if (!client || !userId || !(runtime.roles || []).includes("customer")) {
      stopCustomerOrderRealtime();
      return;
    }
    if (customerOrdersChannelUser === userId && customerOrdersChannel) return;
    stopCustomerOrderRealtime();
    customerOrdersChannelUser = userId;
    customerOrdersChannel = client.channel("univery-customer-orders-" + userId)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "orders",
        filter: "customer_id=eq." + userId
      }, () => {
        if (customerOrderRefreshTimer !== null) window.clearTimeout(customerOrderRefreshTimer);
        customerOrderRefreshTimer = window.setTimeout(() => {
          customerOrderRefreshTimer = null;
          if (runtime.user?.id === userId && (runtime.roles || []).includes("customer")) {
            void refreshCustomerData(true);
          }
        }, 300);
      })
      .subscribe();
  }
  function pageHome() {
    const topPicks = [products[0], products[3], products[9], products[6]];
    return '<main class="page-content home-page"><section class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> CAMPUS LIFE, MADE EASIER</span><h1>Good things<br>are <em>on the way.</em></h1><p>Meals, little essentials and campus errands. Right where you need them.</p><button class="btn btn-lime" onclick="App.setPage(\'explore\')">Explore your campus ' + icon("arrow", 17) + "</button><div class=\"hero-note\"><span class=\"hero-note-icon\">✦</span><span>Made for UNIPORT<br><strong>Delivered around Choba</strong></span></div></div><div class=\"hero-visual\"><div class=\"hero-orbit orbit-one\"></div><div class=\"hero-orbit orbit-two\"></div><div class=\"hero-bag\"><span class=\"bag-handle\"></span><b>U</b><small>ON CAMPUS</small></div><span class=\"hero-float float-top\">🌯</span><span class=\"hero-float float-bottom\">🥤</span><div class=\"hero-stamp\">LOCAL<br>FAVOURITE <span>✦</span></div></div></section>" +
      '<section class="content-section category-section">' + sectionTitle("What are you in the mood for?") + categoryTiles() + "</section>" +
      '<section class="content-section">' + sectionTitle("Around your campus", "App.setPage(\'explore\')", "All places") + '<div class="merchant-grid">' + merchants.slice(0, 3).map(merchantCard).join("") + "</div></section>" +
      (runtime.preview ? '<section class="content-section campus-services-section">' + sectionTitle("Campus services", "App.setPage(\'explore\')", "Explore services") + '<div class="merchant-grid">' + merchants.filter(m=>m.service).map(merchantCard).join("") + "</div></section>" : "") +
      '<section class="content-section popular-section">' + sectionTitle("A few campus favourites", "App.setPage(\'explore\')", "See menu") + '<div class="product-grid">' + topPicks.map(productCard).join("") + "</div></section>" +
      '<section class="campus-promo"><div><span class="eyebrow">THE CAMPUS LOOP</span><h2>Good food.<br>Good neighbours.</h2><p>Order from the people who make campus feel like home.</p><button class="btn btn-light" onclick="App.setPage(\'explore\')">Find your next favourite ' + icon("arrow", 16) + "</button></div><div class=\"promo-art\"><span>🥘</span><span>🥤</span><span>🥡</span><b>CH<br>OBA</b></div></section></main>";
  }
  function filteredProducts() {
    const query = data.search.trim().toLowerCase();
    return products.filter((p) => {
      const merchant = merchantOf(p.merchant);
      const matchesQuery = !query || (p.name + " " + p.detail + " " + merchant.name + " " + merchant.category).toLowerCase().includes(query);
      const matchesCategory = data.category === "All" || (p.category ? p.category === data.category : data.category === "Food" ? ["m1","m2"].includes(p.merchant) : true);
      return matchesQuery && matchesCategory;
    });
  }
  function pageExplore() {
    const query = data.search.trim().toLowerCase();
    const foundMerchants = merchants.filter((m) => (!query || (m.name + " " + m.category).toLowerCase().includes(query)) && (data.category === "All" || m.category.toLowerCase().includes(data.category.toLowerCase()) || products.some(p=>p.merchant===m.id&&p.category===data.category)));
    const foundProducts = filteredProducts();
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">YOUR CAMPUS, OPEN</span><h1>Explore</h1><p>Find a good meal, a quick shop or a new local favourite.</p></div><span class="intro-location">' + icon("pin", 16) + " UNIPORT · Choba</span></div><div class=\"filter-row\">" + [ "All", "Food", "Groceries", "Drinks", "Snacks", "Essentials", ...(runtime.preview ? ["Laundry", "Errands"] : []) ].map((cat) => pill(cat, data.category === cat, "App.chooseCategory('" + cat + "')")).join("") + "</div>" +
      (foundMerchants.length ? '<section class="content-section">' + sectionTitle(query ? "Places matching “" + esc(data.search) + "”" : "Campus favourites") + '<div class="merchant-grid">' + foundMerchants.map(merchantCard).join("") + "</div></section>" : "") +
      '<section class="content-section">' + sectionTitle(query ? "Menu results" : "Popular right now") + (foundProducts.length ? '<div class="product-grid">' + foundProducts.map(productCard).join("") + "</div>" : '<div class="empty-state"><span>⌕</span><h3>Nothing found yet</h3><p>Try a different search or browse another category.</p><button class="btn btn-secondary" onclick="App.clearSearch()">Clear search</button></div>') + "</section></main>";
  }
  function pageMerchant() {
    const id = data.activeMerchant || "m1";
    const m = merchantOf(id);
    if (!m) return pageExplore();
    const menu = products.filter((p) => p.merchant === id);
    return '<main class="page-content"><button class="back-link" onclick="App.setPage(\'explore\')">← Back to explore</button><div class="store-hero ' + m.accent + '"><div class="store-hero-mark">' + esc(m.monogram) + '</div><div><span class="eyebrow">UNIPORT · CHOBA</span><h1>' + esc(m.name) + '</h1><p>' + esc(m.category) + '</p><div class="store-stats"><span>★ ' + m.rating + '</span><span>' + icon("clock", 15) + " " + m.eta + '</span><span>Delivery ' + money(m.fee) + "</span></div></div><span class=\"store-open\"><i></i> Open now</span></div>" +
      '<section class="content-section"><div class="store-menu-heading"><div><h2>On the menu</h2><p>Made fresh by your campus neighbours.</p></div><span>' + menu.length + " items</span></div><div class=\"product-grid\">" + menu.map(productCard).join("") + "</div></section></main>";
  }
  function orderCard(order) {
    const merchant = merchantOf(order.merchantId);
    const active = !["COMPLETED", "CANCELLED", "REJECTED"].includes(order.status);
    return '<article class="order-card"><div class="order-card-main"><div class="order-symbol ' + (active ? "live" : "") + '">' + (merchant ? esc(merchant.monogram) : "U") + '</div><div class="order-card-copy"><div class="order-card-heading"><strong>' + esc(merchant ? merchant.name : "Campus delivery") + '</strong><span class="status-pill status-' + order.status.toLowerCase() + '">' + esc(statusLabel(order.status)) + '</span></div><p>' + order.items.reduce((s, r) => s + r.qty, 0) + " items · " + money(order.total) + " · " + fmtTime(order.createdAt) + '</p><div class="order-card-items">' + order.items.map((r) => esc(productOf(r.productId)?.name || "Item") + " × " + r.qty).join(" · ") + '</div></div></div><button class="btn btn-secondary order-view" onclick="App.openOrder(\'' + order.id + '\')">' + (active ? "Track order " : "View details ") + icon("arrow", 15) + "</button></article>";
  }
  async function requestRefund(orderId) {
    const reason = window.prompt("Why are you requesting a refund? (At least 5 characters)");
    if (!reason || reason.trim().length < 5) return;
    if (!window.confirm("Submit a refund review request for this cancelled, paid order?")) return;
    try {
      const service = window.UNIVERY_CUSTOMER_COMMERCE;
      await service.requestRefund({ userId: runtime.user?.id, orderId, reason });
      await refreshCustomerData(true);
      showToast("Refund request submitted for review.");
    } catch (error) {
      showToast(safeCustomerError(error, "Could not submit your refund request."));
    }
  }
  async function reorderOrder(orderId) {
    if (!runtime.user?.id || !(runtime.roles || []).includes("customer") || !window.UNIVERY_CUSTOMER_COMMERCE) return showToast("Sign in with a customer account to reorder.");
    const order = (liveOrderState.orders || []).find(row => row.id === orderId);
    if (!order || !["delivered", "completed"].includes(order.status)) return showToast("Only completed orders can be reordered.");
    const items = order.order_items || [];
    const store = liveCatalog.businesses.find(row => row.id === order.business_id);
    if (!items.length || !store || !store.isOpen) return showToast("This store is closed or the original items are unavailable.");
    const productsById = new Map(liveCatalog.products.map(row => [row.id, row]));
    const unavailable = items.filter(item => {
      const product = productsById.get(item.product_id);
      return !product || product.isAvailable !== true || product.businessId !== order.business_id;
    });
    if (unavailable.length) return showToast("Some original items are no longer available. Add available items from the store instead.");
    try {
      for (const item of items) {
        await window.UNIVERY_CUSTOMER_COMMERCE.addCartItem({
          userId: runtime.user.id, businessId: order.business_id,
          productId: item.product_id, quantity: Number(item.quantity || 1)
        });
      }
      await refreshCustomerData(true);
      data.drawer = "cart";
      render();
      showToast("Your previous items were added to your bag. Check prices and delivery before checkout.");
    } catch (error) {
      await refreshCustomerData(true);
      showToast(safeCustomerError(error, "Could not reorder this purchase. Check your bag before trying again."));
    }
  }
  function customerOrderPresentation(order) {
    const statuses = {
      awaiting_payment: ["Awaiting payment", "Complete your payment.", "action"],
      placed: ["Order placed", "Your order is placed.", "active"],
      merchant_accepted: ["Accepted by the store", "The store accepted your order.", "active"],
      preparing: ["Preparing", "Your order is being prepared.", "active"],
      ready_for_pickup: ["Ready for pickup", "Ready for pickup.", "active"],
      rider_assigned: ["Rider assigned", "A rider has been assigned.", "active"],
      picked_up: ["Picked up", "Your order has been picked up.", "active"],
      in_transit: ["On the way", "Your order is on the way.", "active"],
      arriving: ["Arriving", "Your rider is arriving.", "active"],
      delivery_pending_confirmation: ["Awaiting your confirmation", "Confirm you received your order.", "action"],
      delivered: ["Delivered", "Your order was delivered.", "complete"],
      completed: ["Completed", "Your order is complete.", "complete"],
      cancelled: ["Cancelled", "Your order was cancelled.", "terminal"],
      rejected: ["Rejected", "Your order was not accepted.", "terminal"]
    };
    const [label, heading, tone] = Object.hasOwn(statuses, order.status)
      ? statuses[order.status] : [String(order.status || "Status unavailable").replace(/_/g, " "), "Order details", "neutral"];
    return { label, heading, tone };
  }
  function customerOrderBadge(order) {
    const { label, tone } = customerOrderPresentation(order);
    return '<span class="status-pill customer-order-status customer-status-' + tone + '"><span aria-hidden="true">' +
      (tone === "complete" ? "✓" : tone === "action" ? "!" : tone === "terminal" ? "×" : "•") +
      '</span>' + esc(label) + '</span>';
  }
  function paymentRecoveryControls(order) {
    if (["paid", "refunded"].includes(order.payment_status)) return "";
    const check = '<button class="btn btn-secondary btn-full" onclick="App.checkOrderPayment(&quot;' + esc(order.id) + '&quot;)">Already paid? Check status</button>';
    if (order.status !== "awaiting_payment") return check;
    return '<button class="btn btn-lime btn-full" onclick="App.payExistingOrder(&quot;' + esc(order.id) + '&quot;)">Continue payment</button>' + check + '<button class="btn btn-secondary btn-full" onclick="App.cancelPendingOrder(&quot;' + esc(order.id) + '&quot;)">Cancel unpaid order</button>';
  }
  function liveOrderCard(order) {
    const merchant = order.merchant_businesses || {};
    const items = order.order_items || [];
    const unpaid = !["paid", "refunded"].includes(order.payment_status);
    const existingRefund = (liveRefundState.refunds || []).find(r => r.order_id === order.id && r.status !== "rejected");
    const refundAction = order.status === "cancelled" && order.payment_status === "paid" && !existingRefund ? '<button class="btn btn-secondary" onclick="App.requestRefund(&quot;' + esc(order.id) + '&quot;)">Request refund review</button>' : "";
    const reorderAction = ["delivered", "completed"].includes(order.status) ? '<button class="btn btn-secondary order-view" onclick="App.reorderOrder(&quot;' + esc(order.id) + '&quot;)">Order again</button>' : "";
    const actions = unpaid && order.status === "awaiting_payment"
      ? '<div class="order-card-actions"><button class="btn btn-lime order-view" onclick="App.payExistingOrder(&quot;' + esc(order.id) + '&quot;)">Continue payment · ' + money(Number(order.total_kobo || 0) / 100) + '</button><button class="text-link" onclick="App.cancelPendingOrder(&quot;' + esc(order.id) + '&quot;)">Cancel order</button></div>'
      : order.status === "delivery_pending_confirmation"
        ? '<div class="order-card-actions"><button class="btn btn-lime order-view" onclick="App.confirmDelivery(&quot;' + esc(order.id) + '&quot;)">Confirm I received it</button><small>Only confirm if the rider handed you the order.</small></div>'
        : '<button class="btn btn-secondary order-view" onclick="App.openLiveOrder(&quot;' + esc(order.id) + '&quot;)">Track order ' + icon("arrow", 15) + '</button>' + refundAction;
    return '<article class="order-card"><div class="order-card-main"><div class="order-symbol ' + (unpaid ? "" : "live") + '">U</div><div class="order-card-copy"><div class="order-card-heading"><strong>' + esc(merchant.name || "Campus delivery") + '</strong>' + customerOrderBadge(order) + '</div><p>' + items.reduce((sum, item) => sum + Number(item.quantity || 0), 0) + ' items · ' + money(Number(order.total_kobo || 0) / 100) + ' · ' + fmtTime(order.created_at) + '</p><div class="order-card-items">' + items.map((item) => esc(item.product_name) + ' × ' + item.quantity).join(" · ") + '</div>' + (unpaid ? '<small class="payment-note">Payment not confirmed yet. Fulfilment is locked.</small>' : '') + '</div></div>' + '<div class="order-card-controls">' + actions + (unpaid ? '<button class="btn btn-secondary" onclick="App.checkOrderPayment(&quot;' + esc(order.id) + '&quot;)">Already paid? Check status</button>' : '') + reorderAction + '</div></article>';
  }
  function refundStatusSection() {
    if (liveRefundState.status === "loading" || liveRefundState.status === "idle") return '<section class="content-section"><div class="empty-state"><h3>Loading refund updates…</h3></div></section>';
    if (liveRefundState.status === "error") return '<section class="content-section"><div class="notice-card"><h3>Refund updates</h3><p>' + esc(liveRefundState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshCustomerData(true)">Retry</button></div></section>';
    const refunds = liveRefundState.refunds || [];
    if (!refunds.length) return '';
    const labels = { requested: "Submitted · awaiting review", under_review: "Under review", approved: "Approved", rejected: "Declined", processing: "Refund processing", refunded: "Refund completed" };
    return '<section class="content-section"><div class="section-title"><div><h2>Refund updates</h2><p>Refund status and resolution details.</p></div></div><div class="order-list">' + refunds.map(r => '<article class="order-card"><div class="order-card-top"><strong>' + money(Number(r.amount_kobo||0)/100) + '</strong><span class="order-status">' + esc(labels[r.status]||r.status) + '</span></div><p>' + esc(r.reason||"Refund request") + '</p><small>Order · ' + esc(String(r.order_id||"").slice(0,8)) + ' · ' + esc(new Date(r.created_at).toLocaleDateString()) + '</small>' + (r.resolution_note ? '<p class="order-note">' + esc(r.resolution_note) + '</p>' : '') + (r.provider_reference ? '<small>Reference · ' + esc(r.provider_reference) + '</small>' : '') + '</article>').join('') + '</div></section>';
  }
  function pageOrders() {
    if (!runtime.preview) {
      if (liveOrderState.status === "loading" || liveOrderState.status === "idle") return '<main class="page-content"><div class="empty-state"><h3>Loading your orders…</h3></div></main>';
      if (liveOrderState.status === "error") return '<main class="page-content"><div class="notice-card"><p>' + esc(liveOrderState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshCustomerData(true)">Try again</button></div></main>';
      const activePage = liveOrderState.activePage;
      const historyPage = liveOrderState.historyPage;
      const activeLive = activePage?.orders || [];
      const pastLive = historyPage?.orders || [];
      const pager = (key, result, label, target) => result ? customerPagination(key, pageWindow(result.total, result.page, result.pageSize), label, target) : '';
      return '<main class="page-content customer-orders-page"><div class="page-intro"><div><span class="eyebrow">YOUR ORDERS</span><h1>Orders</h1><p>Track what’s on the way. Find what you loved.</p></div><button class="btn btn-secondary" onclick="App.setPage(\'explore\')">Explore campus ' + icon("arrow",15) + '</button></div>' +
        (activeLive.length ? '<section class="content-section" id="active-orders"><div class="section-heading"><h2 id="active-orders-heading" tabindex="-1">In progress</h2><span class="customer-order-count">' + activePage.total + ' orders</span></div><div class="order-list">' + activeLive.map(liveOrderCard).join('') + '</div>' + pager('activeOrders', activePage, 'Active orders', 'active-orders') + '</section>' : '<section class="empty-state orders-empty"><h2>Nothing on the way right now</h2><p>Your active orders will appear here, with payment and delivery updates.</p><button class="btn btn-lime" onclick="App.setPage(\'explore\')">Find something on campus ' + icon('arrow',16) + '</button></section>') +
        (pastLive.length ? '<section class="content-section" id="order-history"><div class="section-heading"><h2 id="order-history-heading" tabindex="-1">Order history</h2><span class="customer-order-count">' + historyPage.total + ' orders</span></div><div class="order-list">' + pastLive.map(liveOrderCard).join('') + '</div>' + pager('historyOrders', historyPage, 'Past orders', 'order-history') + '</section>' : '<section class="customer-history-empty"><h2>Order history</h2><p>Completed, cancelled and declined orders will appear here.</p></section>') + refundStatusSection() + '</main>';
    }
    const active = data.orders.filter((o) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status));
    const past = data.orders.filter((o) => ["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status));
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">YOUR ORDERS</span><h1>Orders</h1><p>Pick up where you left off.</p></div><button class="btn btn-secondary" onclick="App.setPage(\'explore\')">Explore campus ' + icon("arrow", 15) + "</button></div>" +
      (active.length ? '<section class="content-section">' + sectionTitle("On the move · " + active.length) + '<div class="order-list">' + active.map(orderCard).join("") + "</div></section>" : '<div class="empty-state orders-empty"><span class="empty-illustration">🥡</span><h3>Your next good thing starts here</h3><p>When you place an order, you can follow every step right here.</p><button class="btn btn-lime" onclick="App.setPage(\'explore\')">Explore campus ' + icon("arrow", 16) + "</button></div>") +
      (past.length ? '<section class="content-section">' + sectionTitle("Order history") + '<div class="order-list">' + past.map(orderCard).join("") + "</div></section>" : "") + "</main>";
  }
  function pageActivity() {
    if (!runtime.preview) {
      if (liveNotificationsState.status === "idle") void refreshNotifications();
      if (liveNotificationsState.status === "loading" || liveNotificationsState.status === "idle") return '<main class="page-content"><div class="empty-state"><h3>Loading your activity…</h3></div></main>';
      if (liveNotificationsState.status === "error") return '<main class="page-content"><div class="notice-card"><p>' + esc(liveNotificationsState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshNotifications()">Try again</button></div></main>';
      const items = liveNotificationsState.notifications || [];
      return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">UPDATES</span><h1>Activity</h1><p>Real order and delivery updates from UNIVERY.</p></div>' + (items.some(item => !item.read_at) ? button("Mark all read", "App.clearNotifications()", "btn-secondary") : "") + '</div>' +
        (items.length ? '<div class="activity-list">' + items.map((n) => '<article class="activity-row ' + (n.read_at ? "is-read" : "is-unread") + '"><span class="activity-icon">' + icon(n.kind === "rider_assigned" || n.kind === "delivery_assigned" ? "bike" : "receipt", 18) + '</span><div><strong>' + esc(n.title) + '</strong><p>' + esc(n.body) + '</p><small>' + fmtTime(n.created_at) + '</small>' + (n.entity_type === "support_ticket" && n.entity_id ? '<button class="text-link" onclick="App.openSupportCase(&quot;' + esc(n.entity_id) + '&quot;)">View support case</button>' : '') + '</div>' + (!n.read_at ? '<button class="text-link" onclick="App.markNotificationRead(\'' + esc(n.id) + '\')">Mark read</button>' : '<i></i>') + '</article>').join("") + '</div>' : '<div class="empty-state"><span>✦</span><h3>All quiet here</h3><p>Order and delivery updates will appear here.</p></div>') + '</main>';
    }
    const items = data.notifications.length ? data.notifications : [];
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">UPDATES</span><h1>Activity</h1><p>Order updates and campus news, all in one place.</p></div>' + (items.length ? button("Mark all read", "App.clearNotifications()", "btn-secondary") : "") + "</div>" +
      (items.length ? '<div class="activity-list">' + items.map((n) => '<article class="activity-row"><span class="activity-icon">' + icon(n.icon || "receipt", 18) + '</span><div><strong>' + esc(n.title) + '</strong><p>' + esc(n.body) + '</p><small>' + fmtTime(n.at) + "</small></div><i></i></article>").join("") + "</div>" : '<div class="empty-state"><span>✦</span><h3>All quiet here</h3><p>Order updates and useful notes will show up here.</p></div>') + "</main>";
  }
  function activeTimeline(order) {
    const steps = [
      ["PLACED", "Order placed", "We’ve sent your order to the merchant."],
      ["MERCHANT_ACCEPTED", "Accepted by the merchant", "Your order is in good hands."],
      ["PREPARING", "Being prepared", "Freshly made for you."],
      ["READY_FOR_PICKUP", "Ready for pickup", "A rider is heading to collect it."],
      ["PICKED_UP", "Picked up", "Your order is on its way."],
      ["DELIVERED", "Delivered", "Enjoy. Thanks for ordering with UNIVERY."]
    ];
    const rank = { PLACED: 0, MERCHANT_ACCEPTED: 1, PREPARING: 2, READY_FOR_PICKUP: 3, RIDER_ASSIGNED: 3, RIDER_ARRIVING: 3, PICKED_UP: 4, IN_TRANSIT: 4, ARRIVING: 4, DELIVERED: 5, COMPLETED: 5 };
    const current = rank[order.status] == null ? 0 : rank[order.status];
    return '<div class="timeline">' + steps.map((step, index) => '<div class="timeline-step ' + (index < current ? "done" : index === current ? "current" : "") + '"><span class="timeline-dot">' + (index < current ? icon("check", 13) : "") + '</span><div><strong>' + step[1] + '</strong><p>' + (index === current ? step[2] : index < current ? (order.history.find((h) => h.status === step[0]) ? fmtTime(order.history.find((h) => h.status === step[0]).at) : "Complete") : "Up next") + "</p></div></div>").join("") + "</div>";
  }
  function liveOrderDetail() {
    const order = (liveOrderState.orders || []).find((item) => item.id === data.selectedOrder);
    if (!order) return pageOrders();
    const merchant = order.merchant_businesses || {};
    const address = order.delivery_address_snapshot || {};
    const presentation = customerOrderPresentation(order);
    const steps = [
      ["awaiting_payment", "Awaiting payment"], ["placed", "Order placed"], ["merchant_accepted", "Store accepted"],
      ["preparing", "Preparing"], ["ready_for_pickup", "Ready for pickup"], ["rider_assigned", "Rider assigned"],
      ["picked_up", "Picked up"], ["in_transit", "On the way"], ["delivery_pending_confirmation", "Confirm receipt"], ["delivered", "Delivered"], ["completed", "Completed"]
    ];
    const events = order.order_events || [];
    const currentIndex = steps.findIndex(([status]) => status === (order.status === "arriving" ? "in_transit" : order.status));
    const timeline = steps.map(([status, label], index) => {
      const event = events.find((row) => row.to_status === status);
      const current = index === currentIndex;
      const complete = Boolean(event) || (currentIndex >= 0 && index < currentIndex);
      const stateClass = current ? "current" : complete ? "done" : "";
      const description = event ? fmtTime(event.created_at) : current ? "Current status" : complete ? "Earlier stage" : "Up next";
      if (currentIndex < 0 && !event) return "";
      return '<div class="timeline-step ' + stateClass + '"' + (current ? ' aria-current="step"' : '') + '><span class="timeline-dot">' + (complete && !current ? icon("check", 13) : "") + '</span><div><strong>' + label + '</strong><p>' + description + '</p></div></div>';
    }).join("");
    const items = order.order_items || [];
    const paid = order.payment_status === "paid";
    const riderIdentity = order.rider_public_identity || null;
    const riderPhotoUrl = riderIdentity?.avatar_path && window.UNIVERY_SUPABASE
      ? window.UNIVERY_SUPABASE.storage.from("avatars").getPublicUrl(riderIdentity.avatar_path).data.publicUrl
      : "";
    const riderVehicle = riderIdentity
      ? [riderIdentity.vehicle_color, riderIdentity.vehicle_make_model, riderIdentity.vehicle_type].filter(Boolean).join(" · ")
      : "";
    const riderCard = order.assigned_rider_id
      ? '<div class="detail-panel rider-card"><div class="rider-avatar">' + (riderPhotoUrl
        ? '<img src="' + esc(riderPhotoUrl) + '" alt="' + esc(riderIdentity?.first_name || "Assigned rider") + ' profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%">'
        : esc((riderIdentity?.first_name || "U").charAt(0).toUpperCase())) + '</div><div class="rider-copy"><small>YOUR ASSIGNED RIDER</small><strong>' + esc(riderIdentity?.first_name || "UNIVERY rider") + '</strong><span>' + esc(riderVehicle || (riderIdentity ? "Verified rider" : "Rider assigned · loading identity details")) + '</span></div></div>'
      : "";
    const handoverAction = paid && ["rider_assigned","picked_up","in_transit","arriving","delivery_pending_confirmation"].includes(order.status) ? '<button class="btn btn-secondary" onclick="window.UNIVERY_REPORT_HANDOVER?.(&quot;' + esc(order.id) + '&quot;)">Report a handover problem</button>' : "";
    const locationNote = ["delivered", "completed", "cancelled", "rejected"].includes(order.status)
      ? "Live rider tracking has ended for this order."
      : order.assigned_rider_id && ["rider_assigned", "picked_up", "in_transit", "arriving"].includes(order.status)
        ? "A rider has been assigned. Check the device-update time below. A shared position is not continuous tracking or a guaranteed arrival time."
        : "A recent device-shared location can appear after rider assignment. Order progress remains available when location updates are missing.";
    return '<main class="page-content"><button class="back-link" onclick="App.setPage(\'orders\')">← Back to orders</button><div class="order-detail-heading"><div><span class="eyebrow">ORDER ' + esc(order.id.slice(0, 8).toUpperCase()) + '</span><h1>' + presentation.heading + '</h1><p>' + esc(merchant.name || "Campus store") + " · " + fmtTime(order.created_at) + '</p></div>' + customerOrderBadge(order) + '</div>' + riderCard +
      '<div class="order-detail-layout"><section class="detail-main"><div class="detail-panel tracking-panel"><div class="tracking-content"><div class="tracking-title"><div><span class="eyebrow">ORDER PROGRESS</span><h2>' + esc(presentation.label) + '</h2></div></div><div class="timeline">' + timeline + '</div>' + (paid && order.assigned_rider_id && ["rider_assigned","picked_up","in_transit","arriving","delivery_pending_confirmation"].includes(order.status) ? '<div class=\"delivery-code-card\"><span class=\"code-lock\">' + icon("shield",18) + '</span><div><small>DELIVERY VERIFICATION</small><p>Only share your PIN with the assigned rider at handoff.</p><button class=\"btn btn-secondary\" onclick=\"App.showDeliveryCode(&quot;' + esc(order.id) + '&quot;)\">Reveal delivery PIN</button></div></div>' : '') + '</div><div class="live-order-map-shell"><div class="live-order-map" id="order-map-' + esc(order.id) + '" role="img" aria-label="Map showing store pickup, delivery location and rider location"></div><p class="live-order-map-summary" id="order-map-' + esc(order.id) + '-summary">Loading campus map…</p><div class="live-rider-freshness" id="order-map-' + esc(order.id) + '-rider-status"><strong role="status" aria-live="polite">Checking rider location availability…</strong><small></small></div></div><p class="customer-tracking-note">' + esc(locationNote) + '</p></div>' +
      '<div class="detail-panel"><div class="panel-title"><h2>Items</h2><span>' + items.reduce((sum, item) => sum + Number(item.quantity || 0), 0) + ' items</span></div>' + items.map((item) => '<div class="receipt-line"><span>' + esc(item.product_name) + ' <small>× ' + item.quantity + '</small></span><strong>' + money(Number(item.line_total_kobo || 0) / 100) + '</strong></div>').join("") + '<div class="receipt-line"><span>Delivery fee</span><strong>' + money(Number(order.delivery_fee_kobo || 0) / 100) + '</strong></div><div class="receipt-line"><span>UNIVERY service fee</span><strong>' + money(Number(order.service_fee_kobo || 0) / 100) + '</strong></div><div class="receipt-line"><span>VAT</span><strong>' + money(Number(order.service_fee_vat_kobo || 0) / 100) + '</strong></div><div class="receipt-line receipt-total"><span>Total</span><strong>' + money(Number(order.total_kobo || 0) / 100) + '</strong></div><small class="payment-note">' + (order.payment_status === "refunded" ? "Payment refunded" : paid ? "Payment confirmed" : "Payment pending · fulfilment locked") + '</small>' + paymentRecoveryControls(order) + '</div></section>' +
      '<aside class="detail-side"><div class="detail-panel delivery-address"><div class="panel-title"><h2>Delivery to</h2>' + icon("pin", 18) + '</div><strong>' + esc(address.label || "Campus address") + '</strong><p>' + esc([address.address_line1, address.address_line2].filter(Boolean).join(" · ")) + '</p><small>' + esc(address.delivery_instructions || "") + '</small></div><div class="detail-panel"><div class="panel-title"><h2>Pickup from</h2>' + icon("store", 18) + '</div><strong>' + esc(merchant.name || "Campus store") + '</strong><p>' + esc(merchant.public_address || "Store pickup location not added yet") + '</p></div><div class="detail-panel help-panel"><span class="help-mark">' + icon("help", 20) + '</span><h3>Need a hand?</h3><p>Tell us what happened and we’ll look into it.</p><button class="text-link" onclick="App.openSupport(\'' + esc(order.id) + '\')">Get help with this order ' + icon("arrow", 15) + '</button>' + handoverAction + '</div></aside></div></main>';
  }
  function pageOrderDetail() {
    if (!runtime.preview) return liveOrderDetail();
    const o = currentOrder();
    if (!o) return pageOrders();
    const m = merchantOf(o.merchantId);
    const active = !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status);
    return '<main class="page-content"><button class="back-link" onclick="App.setPage(\'orders\')">← Back to orders</button><div class="order-detail-heading"><div><span class="eyebrow">ORDER ' + esc(o.id) + '</span><h1>' + (active ? "It’s on the way." : "Order details") + '</h1><p>' + esc(m ? m.name : "Campus delivery") + " · " + fmtTime(o.createdAt) + '</p></div><span class="status-pill status-' + o.status.toLowerCase() + '">' + esc(statusLabel(o.status)) + "</span></div>" +
      '<div class="order-detail-layout"><section class="detail-main"><div class="detail-panel tracking-panel"><div class="tracking-map"><div class="map-grid"></div><div class="map-campus-label">UNIPORT · CHOBA</div><div class="map-road road-a"></div><div class="map-road road-b"></div><span class="map-pin merchant-pin">⌂</span><span class="map-pin customer-pin">●</span><div class="map-route"></div><div class="map-note">' + (o.status === "DELIVERED" || o.status === "COMPLETED" ? "Delivered to you" : esc(statusLabel(o.status))) + "</div></div><div class=\"tracking-content\"><div class=\"tracking-title\"><div><span class=\"eyebrow\">ORDER PROGRESS</span><h2>" + (active ? "Coming to you" : "Thanks for ordering") + "</h2></div><span class=\"eta-badge\">" + icon("clock", 15) + (active ? "About 25 min" : "Completed") + "</span></div>" + activeTimeline(o) +
      (active && o.deliveryCode ? '<div class="delivery-code-card"><span class="code-lock">' + icon("check", 18) + '</span><div><small>YOUR DELIVERY CODE</small><strong>' + esc(o.deliveryCode) + '</strong><p>Share this with your rider at the door.</p></div></div>' : "") + "</div></div>" +
      '<div class="detail-panel rider-card"><div class="rider-avatar">U</div><div class="rider-copy"><small>' + (o.riderId ? "YOUR RIDER" : "RIDER ASSIGNMENT") + '</small><strong>' + (o.riderId ? "Chidi · UNIVERY rider" : (o.status === "PLACED" || o.status === "MERCHANT_ACCEPTED" || o.status === "PREPARING" ? "We’ll assign a rider when your order is ready." : "Finding an available rider")) + '</strong><span>' + (o.riderId ? "Verified rider · Choba campus" : "No action needed — we’ll keep you updated.") + '</span></div>' + (o.riderId ? '<button class="btn btn-secondary" onclick="App.showToast(\'Calling is available when the phone service is connected.\')">Contact rider</button>' : "") + "</div>" +
      '<div class="detail-panel"><div class="panel-title"><h2>Items</h2><span>' + o.items.reduce((s, r) => s + r.qty, 0) + " items</span></div>" + o.items.map((r) => '<div class="receipt-line"><span>' + esc(productOf(r.productId)?.name || "Item") + " <small>× " + r.qty + '</small></span><strong>' + money(r.qty * (productOf(r.productId)?.price || 0)) + "</strong></div>").join("") + '<div class="receipt-line"><span>Delivery fee</span><strong>' + money(o.deliveryFee) + '</strong></div><div class="receipt-line"><span>Service fee</span><strong>' + money(o.serviceFee) + '</strong></div><div class="receipt-line receipt-total"><span>Total paid</span><strong>' + money(o.total) + "</strong></div><small class=\"payment-note\">Demo checkout · " + esc(o.paymentMethod) + "</small></div></section>" +
      '<aside class="detail-side"><div class="detail-panel delivery-address"><div class="panel-title"><h2>Delivery to</h2>' + icon("pin", 18) + '</div><strong>' + esc(o.addressLabel) + '</strong><p>' + esc(o.addressDetail) + '</p><small>' + esc(o.phone) + '</small></div><div class="detail-panel help-panel"><span class="help-mark">' + icon("help", 20) + '</span><h3>Need a hand?</h3><p>Tell us what happened and we’ll look into it.</p><button class="text-link" onclick="App.openSupport(\'' + o.id + '\')">Get help with this order ' + icon("arrow", 15) + "</button></div></aside></div></main>";
  }
  async function refreshPushStatus() {
    if (runtime.preview || !window.UNIVERY_PUSH?.getStatus) return;
    const requestedUser = runtime.user?.id;
    pushStatus = { ...pushStatus, loading: true };
    render();
    try {
      // Refresh an already-authorized browser token without prompting again.
      if (window.UNIVERY_PUSH.refresh) await window.UNIVERY_PUSH.refresh().catch(() => {});
      const result = await window.UNIVERY_PUSH.getStatus();
      if (runtime.user?.id !== requestedUser) return;
      pushStatus = { ...result, loading: false, enabled: result.enabled === true, count: Number(result.count || 0) };
    } catch (_) {
      if (runtime.user?.id !== requestedUser) return;
      pushStatus = { loading: false, enabled: false, count: 0, statusUnavailable: true };
    }
    render();
  }
  async function togglePushNotifications() {
    if (runtime.preview || !window.UNIVERY_PUSH) return showToast("Sign in to manage notifications.");
    if (pushStatus.statusUnavailable) return refreshPushStatus();
    try {
      pushStatus = { ...pushStatus, loading: true };
      render();
      if (pushStatus.enabled) {
        await window.UNIVERY_PUSH.unsubscribe();
        pushStatus = { loading: false, enabled: false, count: 0 };
        showToast("Push notifications disabled on this device.");
      } else {
        const result = await window.UNIVERY_PUSH.subscribe();
        if (!result.enabled) throw new Error(result.permission === "denied" ? "Notifications are blocked in your browser settings." : "Notifications could not be enabled on this device.");
        const status = await window.UNIVERY_PUSH.getStatus();
        pushStatus = { ...status, loading: false };
        showToast(status.deliveryEnabled ? "Push sending is available on this device." : "Device registered. Push sending is not available yet.");
      }
    } catch (error) {
      pushStatus = { loading: false, enabled: false, count: 0 };
      showToast(safeCustomerError(error, "Could not update notification settings."));
    }
    render();
  }
  async function uploadProfilePhoto(input) {
    const file = input?.files?.[0]; if (!file) return;
    if (!window.UNIVERY_UPLOAD_AVATAR) { showToast("Photo uploads are not ready. Refresh and try again."); input.value = ""; return; }
    try { await window.UNIVERY_UPLOAD_AVATAR(file); showToast("Profile photo updated."); }
    catch (error) { showToast(safeCustomerError(error, "Could not update your photo.")); }
    finally { if (input) input.value = ""; }
  }
  function pageProfile() {
    const address = runtime.preview
      ? byId(data.addresses, data.selectedAddress)
      : liveAddressState.addresses.find((item) => item.id === data.selectedAddress);
    const profile = runtime.profile || {};
    const name = profile.full_name || (runtime.user?.email ? runtime.user.email.split("@")[0] : "Preview account");
    const approvedModes = availableModes().map((mode) => roleLabels[mode]).join(" · ");
    const applications = runtime.applications || [];
    const applyRoles = [{ key: "merchant", name: "Merchant" }, { key: "rider", name: "Rider" }, { key: "influencer", name: "Campus ambassador" }];
    const applicationPanel = runtime.preview ? "" : '<section class="detail-panel role-applications"><span class="eyebrow">PARTNER ACCESS</span><h2>Join the campus network</h2><p>Applications are reviewed by UNIVERY operations. Access is added only after approval.</p>' + applyRoles.filter((role) => !(runtime.roles || []).includes(role.key)).map((role) => {
      const pendingApplication = applications.find((application) => application.role === role.key && application.status === "pending");
      const pending = Boolean(pendingApplication);
      const identitySetupUnavailable = role.key === "merchant" && runtime.identityVerificationAvailable === false;
      const riderSetupUnavailable = role.key === "rider" && runtime.riderApplicationAvailable === false;
      const needsIdentity = role.key === "merchant" && pending && !pendingApplication.identity_document_path;
      const needsRiderVerification = role.key === "rider" && pending
        && (!pendingApplication.rider_identity_document_path || !pendingApplication.rider_face_photo_path || !pendingApplication.rider_vehicle_photo_path);
      const action = "App.applyForRole(\'" + role.key + "\')";
      const actionControl = identitySetupUnavailable || riderSetupUnavailable
        ? '<button class="btn btn-secondary" type="button" disabled>Verification setup unavailable</button>'
        : needsIdentity
        ? '<button class="btn btn-secondary" onclick="Partner.applicationForm(\'merchant\')">Upload required ID</button>'
        : role.key === "rider"
        ? needsRiderVerification
          ? '<button class="btn btn-secondary" onclick="Partner.applicationForm(\'rider\')">Complete verification</button>'
          : pending ? '<span class="status-pill">PENDING</span>' : '<button class="btn btn-secondary" onclick="Partner.applicationForm(\'rider\')">Apply</button>'
        : pending ? '<span class="status-pill">PENDING</span>' : '<button class="btn btn-secondary" onclick="' + action + '">Apply</button>';
      const description = identitySetupUnavailable || riderSetupUnavailable
        ? role.key === "rider"
          ? "Rider applications are temporarily unavailable. Please check back soon."
          : "Merchant verification is temporarily unavailable. Please check back soon."
        : needsIdentity ? "Identity document required before review"
        : needsRiderVerification ? "Complete required identity and photo verification"
        : pending ? "Under review" : "Request access to this mode";
      return '<div class="role-application-row"><span><strong>' + role.name + '</strong><small>' + description + '</small></span>' + actionControl + '</div>';
    }).join("") + '</section>';
    const avatarPath = profile.avatar_path || "";
    const avatarUrl = avatarPath && window.UNIVERY_SUPABASE ? window.UNIVERY_SUPABASE.storage.from("avatars").getPublicUrl(avatarPath).data.publicUrl : "";
    const profileCard = '<section class="profile-card"><div class="profile-avatar profile-avatar-photo">' + (avatarUrl ? '<img src="' + esc(avatarUrl) + '" alt="' + esc(name) + ' profile photo">' : esc(name.charAt(0).toUpperCase())) + '</div><div class="profile-card-copy"><h2>' + esc(name) + '</h2><p>' + esc(approvedModes || "Customer") + (runtime.user?.email ? " · " + esc(runtime.user.email) : "") + '</p>' + (!runtime.preview ? '<label class="profile-photo-change" for="profile-photo-upload">Change photo</label><input id="profile-photo-upload" type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="App.uploadProfilePhoto(this)">' : '') + '</div>' + (runtime.preview ? '<span class="session-chip preview-chip">PREVIEW</span>' : "") + '</section>';
    const addressLabel = address ? [address.addressLine1, address.addressLine2].filter(Boolean).join(" · ") : "Add a delivery point";
    const installSetting = runtime.preview ? "" : '<div class="settings-section install-app-section"><h3>Get the app</h3><button type="button" onclick="App.installApp()">' + icon("arrow", 18) + '<span><strong>Install UNIVERY</strong><small>Add UNIVERY to your home screen for quicker access</small></span>' + icon("chevron", 16) + '</button></div>';
    const settings = '<section class="settings-list"><div class="settings-section"><h3>Campus & delivery</h3><button onclick="App.toggleCampus()">' + icon("pin", 18) + '<span><strong>University and campus</strong><small>' + esc(data.campus) + '</small></span>' + icon("chevron", 16) + '</button><button onclick="App.addAddress()">' + icon("store", 18) + '<span><strong>Saved addresses</strong><small>' + esc(addressLabel) + '</small></span>' + icon("plus", 17) + '</button></div>' +
      notificationPreferencesMarkup() + '<div class="settings-section"><h3>Preferences</h3><button onclick="App.setPage(\'favorites\')">' + icon("heart", 18) + '<span><strong>Saved items</strong><small>Stores and products you bookmarked</small></span>' + icon("chevron", 16) + '</button>' + appearanceSetting() + '<button onclick="App.togglePushNotifications()">' + icon("bell", 18) + '<span><strong>Push alerts</strong><small>' + (pushStatus.loading ? "Checking…" : pushStatus.statusUnavailable ? "Status unavailable · tap to retry" : pushStatus.enabled ? (pushStatus.deliveryEnabled ? "On this device · sender available" : "Registered · sending unavailable") : "Off on this device") + '</small></span>' + (pushStatus.enabled ? '<span class="toggle-on"></span>' : icon("chevron", 16)) + '</button><button onclick="App.openSecuritySettings()">' + icon("user", 18) + '<span><strong>Security & privacy</strong><small>Account access and data controls</small></span>' + icon("chevron", 16) + '</button></div>' +
      installSetting + '<div class="settings-section"><h3>More</h3><button onclick="App.openSupport()">' + icon("help", 18) + '<span><strong>Help & support</strong><small>We’re here when you need us</small></span>' + icon("chevron", 16) + '</button></div></section>';
    const techLearningPanel = '<section class="detail-panel tech-learning-panel"><span class="eyebrow">GROW YOUR SKILLS</span><h2>Learn a tech skill</h2><p>Interested in cybersecurity, programming or another technology skill? Tell us what you want to learn and our team will follow up.</p><button type="button" class="btn btn-lime" onclick="App.openTechSkillForm()">Explore learning options ' + icon("arrow", 16) + '</button></section>';
    const techLearningDialog = '<dialog class="tech-learning-dialog" id="tech-skill-dialog" aria-labelledby="tech-skill-title"><form class="tech-learning-form" onsubmit="App.sendTechSkillRequest(event)"><div class="tech-learning-heading"><div><span class="eyebrow">UNIVERY LEARNING</span><h2 id="tech-skill-title">What would you like to learn?</h2><p>Complete this short form. WhatsApp will open with your application ready to send.</p></div><button type="button" class="tech-learning-close" onclick="App.closeTechSkillForm()" aria-label="Close">×</button></div><label for="tech-skill-name">Your name</label><input id="tech-skill-name" name="name" type="text" autocomplete="name" maxlength="80" required placeholder="Enter your name"><label for="tech-skill-contact">Your phone or email</label><input id="tech-skill-contact" name="contact" type="text" maxlength="120" required placeholder="How can we reach you?"><label for="tech-skill-choice">Choose a skill</label><select id="tech-skill-choice" name="skill" required><option value="">Select a learning path</option><option>Cybersecurity & ethical hacking</option><option>Web development</option><option>Software development & programming</option><option>Data analysis</option><option>Networking & ICT</option><option>Roblox development</option><option>Data annotation</option><option>UI/UX design</option><option>Cloud computing & DevOps</option><option>Other tech skill</option></select><label for="tech-skill-level">Current experience</label><select id="tech-skill-level" name="level" required><option value="">Choose your level</option><option>Complete beginner</option><option>Basic knowledge</option><option>Intermediate</option><option>Advanced</option></select><label for="tech-skill-goal">What do you want to achieve? (optional)</label><textarea id="tech-skill-goal" name="goal" rows="3" maxlength="600" placeholder="Tell us what you hope to learn or build"></textarea><div class="tech-learning-actions"><button type="button" class="btn btn-secondary" onclick="App.closeTechSkillForm()">Cancel</button><button type="submit" class="btn btn-lime">Continue to WhatsApp ' + icon("arrow", 16) + '</button></div><small>Your details are shared with UNIVERY only when you choose to send the WhatsApp message.</small></form></dialog>';
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">YOUR ACCOUNT</span><h1>Profile</h1><p>Personal details and preferences.</p></div></div><div class="profile-layout">' + profileCard + settings + techLearningPanel + applicationPanel + '</div>' + techLearningDialog + '</main>';
  }  function riderOrders() {
    return data.orders.filter((o) => ["READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_ARRIVING", "PICKED_UP", "IN_TRANSIT", "ARRIVING"].includes(o.status));
  }
  function pageRiderHome() {
    const jobs = riderOrders();
    const completed = data.orders.filter((o) => ["DELIVERED", "COMPLETED"].includes(o.status) && o.riderId === "demo-rider");
    return '<main class="page-content"><div class="rider-welcome"><div><span class="eyebrow">RIDER MODE · UNIPORT</span><h1>Good morning, Chidi.</h1><p>One campus at a time. You’ve got this.</p></div><div class="online-status"><i></i> Available</div></div><div class="rider-stat-grid"><div class="rider-stat-card"><span>Today’s deliveries</span><strong>' + completed.length + '</strong><small>Completed on this device</small></div><div class="rider-stat-card"><span>Today’s earnings</span><strong>' + money(completed.length * 600) + '</strong><small>Demo estimate · local records</small></div><div class="rider-stat-card"><span>Your rating</span><strong>—</strong><small>Ratings start after deliveries</small></div></div><section class="content-section"><div class="section-heading"><h2>' + (jobs.length ? "Your deliveries" : "Ready when you are") + '</h2><span class="section-caption">Choba campus</span></div>' + (jobs.length ? '<div class="rider-job-list">' + jobs.map((o) => riderJobCard(o)).join("") + '</div>' : '<div class="empty-state compact-empty"><span class="empty-illustration">🛵</span><h3>No deliveries to claim yet</h3><p>New orders appear once the merchant marks them ready.</p></div>') + "</section></main>";
  }
  function riderJobCard(o) {
    const m = merchantOf(o.merchantId);
    const isAssigned = o.riderId === "demo-rider";
    return '<article class="rider-job-card"><div class="job-top"><div class="job-number"><span class="eyebrow">DELIVERY · ' + esc(o.id) + '</span><span class="status-pill">' + esc(statusLabel(o.status)) + '</span></div><strong>' + money(o.deliveryFee + 600) + '</strong></div><div class="job-route"><div class="route-point"><span class="route-dot pickup"></span><div><small>PICK UP</small><strong>' + esc(m ? m.name : "Merchant") + '</strong><span>UNIPORT · Choba</span></div></div><div class="route-point"><span class="route-dot drop"></span><div><small>DROP OFF</small><strong>' + esc(o.addressLabel) + '</strong><span>' + esc(o.addressDetail) + '</span></div></div></div>' +
      (isAssigned ? riderActionBlock(o) : button("Accept delivery · " + money(o.deliveryFee + 600), "App.assignRider('" + o.id + "')", "btn btn-lime btn-full")) + "</article>";
  }
  function riderActionBlock(o) {
    if (o.status === "RIDER_ASSIGNED" || o.status === "RIDER_ARRIVING") return '<div class="verify-box"><label for="pickup-' + o.id + '">Enter merchant pickup code</label><p>Ask the merchant to show the code for this order.</p><div class="code-input-row"><input id="pickup-' + o.id + '" inputmode="numeric" maxlength="6" placeholder="6-digit code"><button class="btn btn-lime" onclick="App.verifyPickup(\'' + o.id + '\')">Verify pickup</button></div></div>';
    if (o.status === "PICKED_UP" || o.status === "IN_TRANSIT" || o.status === "ARRIVING") return '<div class="verify-box"><label for="delivery-' + o.id + '">Enter customer delivery code</label><p>Ask the customer for their one-time code at handoff.</p><div class="code-input-row"><input id="delivery-' + o.id + '" inputmode="numeric" maxlength="6" placeholder="6-digit code"><button class="btn btn-lime" onclick="App.verifyDelivery(\'' + o.id + '\')">Complete delivery</button></div></div>';
    return "";
  }
  function pageDeliveries() {
    const jobs = riderOrders();
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">RIDER MODE</span><h1>Deliveries</h1><p>Available orders and your active runs.</p></div></div>' + (jobs.length ? '<div class="rider-job-list">' + jobs.map(riderJobCard).join("") + "</div>" : '<div class="empty-state"><span class="empty-illustration">🛵</span><h3>No deliveries right now</h3><p>Check back when a merchant gets an order ready.</p></div>') + "</main>";
  }
  function pageEarnings() {
    if (data.mode === "merchant") {
      const merchantOrders = data.orders.filter((o) => o.merchantId === "m1");
      const total = merchantOrders.filter((o) => ["DELIVERED", "COMPLETED"].includes(o.status)).reduce((s, o) => s + o.subtotal, 0);
      return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">MERCHANT MODE</span><h1>Earnings</h1><p>Sales and settlement records from orders on this device.</p></div></div><div class="earning-hero"><span>Completed order sales</span><strong>' + money(total) + '</strong><small>Demo ledger · settlement is not connected</small></div><div class="detail-panel"><h2>Recent orders</h2>' + (merchantOrders.length ? merchantOrders.map((o) => '<div class="receipt-line"><span>' + esc(o.id) + ' <small>· ' + esc(statusLabel(o.status)) + '</small></span><strong>' + money(o.subtotal) + "</strong></div>").join("") : '<p class="muted">Completed sales will appear when orders are fulfilled.</p>') + "</div></main>";
    }
    const completed = data.orders.filter((o) => o.riderId === "demo-rider" && ["DELIVERED", "COMPLETED"].includes(o.status));
    const total = completed.length * 600;
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">RIDER MODE</span><h1>Earnings</h1><p>Your delivery ledger in this demo.</p></div></div><div class="earning-hero"><span>Completed delivery earnings</span><strong>' + money(total) + '</strong><small>' + completed.length + ' deliveries · demo rate shown for illustration</small></div><div class="detail-panel"><h2>Recent deliveries</h2>' + (completed.length ? completed.map((o) => '<div class="receipt-line"><span>' + esc(o.id) + ' <small>· ' + fmtTime(o.createdAt) + '</small></span><strong>' + money(600) + "</strong></div>").join("") : '<p class="muted">Complete a delivery to start your ledger.</p>') + "</div></main>";
  }
  function pageMerchantOverview() {
    const orders = data.orders.filter((o) => o.merchantId === "m1");
    const incoming = orders.filter((o) => ["PLACED", "MERCHANT_ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"].includes(o.status));
    const completed = orders.filter((o) => ["DELIVERED", "COMPLETED"].includes(o.status));
    const today = new Date().toDateString();
    const todayCount = orders.filter((o) => new Date(o.createdAt).toDateString() === today).length;
    return '<main class="page-content"><div class="merchant-welcome"><div><span class="eyebrow">MERCHANT MODE · UNIPORT</span><h1>The Trench Kitchen</h1><p>Good morning. Here’s what’s happening at your store.</p></div><button class="store-toggle" onclick="App.toggleStore()"><i></i> Open for orders <span class="toggle-switch"></span></button></div><div class="merchant-kpis"><div class="kpi-card"><span>Orders today</span><strong>' + todayCount + '</strong><small>Since midnight</small></div><div class="kpi-card"><span>In progress</span><strong>' + incoming.length + '</strong><small>Need your attention</small></div><div class="kpi-card"><span>Completed</span><strong>' + completed.length + '</strong><small>All time on this device</small></div><div class="kpi-card"><span>Sales</span><strong>' + money(completed.reduce((s, o) => s + o.subtotal, 0)) + '</strong><small>Completed orders only</small></div></div><section class="content-section"><div class="section-heading"><h2>Orders to action</h2><button class="text-link" onclick="App.setPage(\'orders\')">View orders ' + icon("arrow", 16) + "</button></div>" + (incoming.length ? '<div class="merchant-order-list">' + incoming.map(merchantOrderCard).join("") + '</div>' : '<div class="empty-state compact-empty"><span class="empty-illustration">🍲</span><h3>Orders will show up here</h3><p>When a customer orders from you, we’ll keep the next step clear.</p><button class="btn btn-secondary" onclick="App.setMode(\'customer\')">Preview customer shop</button></div>') + "</section></main>";
  }
  function merchantOrderCard(o) {
    const action = o.status === "PLACED" ? button("Accept order", "App.advanceMerchant('" + o.id + "','MERCHANT_ACCEPTED')", "btn btn-lime") :
      o.status === "MERCHANT_ACCEPTED" ? button("Start preparing", "App.advanceMerchant('" + o.id + "','PREPARING')", "btn btn-lime") :
      o.status === "PREPARING" ? button("Mark ready for pickup", "App.advanceMerchant('" + o.id + "','READY_FOR_PICKUP')", "btn btn-lime") :
      o.status === "READY_FOR_PICKUP" || o.status === "RIDER_ASSIGNED" ? '<div class="pickup-code-display"><small>PICKUP CODE · SHARE WITH RIDER</small><strong>' + esc(o.pickupCode || "Assigning…") + '</strong><span>' + (o.riderId ? "Rider assigned · waiting for collection" : "Waiting for a rider to accept") + "</span></div>" : "";
    const itemRows = o.items.map((r) =>
      '<div><span>' + r.qty + "× " + esc(productOf(r.productId)?.name || "Item") +
      '</span><small>' + esc(r.note || "") + "</small></div>"
    ).join("");
    return '<article class="merchant-order-card">' +
      '<div class="merchant-order-head"><div><span class="eyebrow">' + esc(o.id) + " · " + fmtTime(o.createdAt) +
      '</span><h3>' + o.items.reduce((s, r) => s + r.qty, 0) + " items · " + money(o.total) +
      '</h3></div><span class="status-pill status-' + o.status.toLowerCase() + '">' + esc(statusLabel(o.status)) +
      '</span></div><div class="merchant-order-lines">' + itemRows +
      '</div><div class="merchant-order-foot"><span>' + esc(o.addressLabel) + ' · ' + esc(o.addressDetail) +
      '</span>' + action + "</div></article>";
  }
  function pageProducts() {
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">MERCHANT MODE</span><h1>Products</h1><p>Manage the menu customers see in this demo.</p></div>' + button(icon("plus", 17) + " Add product", "App.showToast('Product creation will connect to your merchant account in the production build.')", "btn btn-lime") + "</div><div class=\"detail-panel inventory-panel\">" + products.filter((p) => p.merchant === "m1").map((p) => '<div class="inventory-row"><span class="inventory-art ' + p.tone + '">' + p.art + '</span><div><strong>' + esc(p.name) + '</strong><small>' + esc(p.detail) + '</small></div><strong>' + money(p.price) + '</strong><button class="inventory-switch" onclick="App.showToast(\'Inventory updates require an approved merchant account.\')"><i></i> In stock</button></div>').join("") + "</div></main>";
  }
  function pageStore() {
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">MERCHANT MODE</span><h1>Your store</h1><p>Details shown to customers across UNIPORT.</p></div>' + button("Edit store", "App.showToast('Store editing will connect to your approved merchant account.')", "btn btn-secondary") + "</div><div class=\"store-settings-card\"><div class=\"store-settings-cover sun\"><span class=\"merchant-monogram\">TK</span><span class=\"merchant-art-glyph\">🍛</span></div><div class=\"store-settings-content\"><div><h2>The Trench Kitchen</h2><p>Nigerian · Rice & grills · UNIPORT Choba</p></div><span class=\"status-pill\">OPEN</span><div class=\"store-settings-facts\"><span>Operating hours<strong>10:00 am – 9:00 pm</strong></span><span>Minimum order<strong>₦1,500</strong></span><span>Delivery fee<strong>₦350</strong></span><span>Preparation time<strong>20–30 min</strong></span></div></div></div></main>";
  }
  function pageAdminOverview() {
    const orders = data.orders;
    const paid = orders.reduce((s, o) => s + o.total, 0);
    const completed = orders.filter((o) => ["DELIVERED", "COMPLETED"].includes(o.status)).length;
    const active = orders.filter((o) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status)).length;
    const placedToday = orders.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString()).length;
    return '<main class="page-content"><div class="admin-welcome"><div><span class="eyebrow">OPERATIONS · UNIPORT</span><h1>Campus overview</h1><p>Live records created in this local demo.</p></div><span class="demo-mode-badge"><i></i> LOCAL DEMO DATA</span></div><div class="admin-kpis"><div class="admin-kpi"><span>Orders today</span><strong>' + placedToday + '</strong><small>From this device</small></div><div class="admin-kpi"><span>In progress</span><strong>' + active + '</strong><small>Active orders</small></div><div class="admin-kpi"><span>Completed</span><strong>' + completed + '</strong><small>Successful deliveries</small></div><div class="admin-kpi"><span>Order value</span><strong>' + money(paid) + '</strong><small>All orders · demo checkout</small></div></div><div class="admin-content-grid"><section><div class="section-heading"><h2>Recent orders</h2><button class="text-link" onclick="App.setPage(\'orders\')">All orders ' + icon("arrow", 15) + "</button></div>" + (orders.length ? '<div class="admin-order-list">' + orders.slice().reverse().slice(0, 5).map((o) => '<button class="admin-order-row" onclick="App.openOrder(\'' + o.id + '\')"><span class="admin-order-id">' + esc(o.id) + '</span><span>' + esc(runtime.preview ? merchantName(o.merchantId) : o.merchant_businesses?.name || "Campus store") + '</span><span>' + fmtTime(o.createdAt) + '</span><span class="status-pill status-' + o.status.toLowerCase() + '">' + esc(statusLabel(o.status)) + '</span><strong>' + money(o.total) + '</strong></button>').join("") + '</div>' : '<div class="empty-state compact-empty"><span class="empty-illustration">◫</span><h3>No orders yet</h3><p>Order activity will appear here as it happens.</p></div>') + '</section><aside class="campus-admin-panel"><div class="panel-title"><div><span class="eyebrow">CAMPUS CONFIG</span><h2>UNIPORT · Choba</h2></div>' + icon("pin", 18) + "</div><p>Configure available demo categories. Planned services cannot be enabled here.</p>" + categories.map(adminServiceRow).join("") + "</aside></div></main>";
  }
  function pageAdminOrders() {
    const orders = data.orders.slice().reverse();
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">OPERATIONS</span><h1>Orders</h1><p>Review campus order activity and status history.</p></div></div>' + (orders.length ? '<div class="admin-order-table"><div class="admin-table-head"><span>ORDER</span><span>MERCHANT</span><span>CREATED</span><span>STATUS</span><span>VALUE</span></div>' + orders.map((o) => '<button class="admin-order-row" onclick="App.openOrder(\'' + o.id + '\')"><span class="admin-order-id">' + esc(o.id) + '</span><span>' + esc(runtime.preview ? merchantName(o.merchantId) : o.merchant_businesses?.name || "Campus store") + '</span><span>' + fmtTime(o.createdAt) + '</span><span class="status-pill status-' + o.status.toLowerCase() + '">' + esc(statusLabel(o.status)) + '</span><strong>' + money(o.total) + "</strong></button>").join("") + "</div>" : '<div class="empty-state"><h3>No orders to review</h3><p>Orders placed on this device will appear in operations.</p></div>') + "</main>";
  }
  function pageAdminCampus() {
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">OPERATIONS</span><h1>Campus setup</h1><p>Availability and operating settings for the selected campus.</p></div><span class="status-pill">ACTIVE CAMPUS</span></div><div class="campus-config-grid"><section class="detail-panel"><span class="eyebrow">CAMPUS PROFILE</span><h2>University of Port Harcourt</h2><p>Choba campus · Rivers State, Nigeria</p><div class="config-facts"><div><small>Currency</small><strong>Nigerian Naira (NGN)</strong></div><div><small>Campus status</small><strong>Operating · Demo</strong></div><div><small>Customer service hours</small><strong>8:00 am – 10:00 pm</strong></div><div><small>Delivery zones</small><strong>Choba campus locations</strong></div></div></section><section class="detail-panel"><span class="eyebrow">SERVICE CATEGORIES</span><h2>What customers can order</h2><p>Changes update customer category discovery locally. Planned services are not available in this demo.</p>' + categories.map(adminServiceRow).join("") + "</section></div></main>";
  }
  function pageAdminPeople() {
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">OPERATIONS</span><h1>People & partners</h1><p>Approved demo marketplace roles and campus partners.</p></div></div><div class="people-grid">' + [
      ["Merchant partners", "4", "Stores represented in the customer demo", "store"],
      ["Rider accounts", "1", "Local rider profile for the delivery flow", "bike"],
      ["Campus ambassadors", "1", "Referral dashboard available in demo mode", "spark"],
      ["Customer accounts", "1", "Local profile · no sign-in required", "users"]
    ].map((r) => '<article class="people-card"><span>' + icon(r[3], 20) + '</span><strong>' + r[1] + '</strong><h3>' + r[0] + '</h3><p>' + r[2] + "</p></article>").join("") + "</div><div class=\"notice-card\"><strong>Role access in production</strong><p>This demo lets you switch roles locally to explore each workflow. Production roles, onboarding reviews, permissions and admin MFA must be enforced by the backend before launch.</p></div></main>";
  }
  async function refreshAmbassadorData(force = false) {
    if (runtime.preview || !(runtime.roles || []).includes("influencer") || !window.UNIVERY_REFERRALS) return;
    const userId = runtime.user?.id;
    if (!userId) return;
    if (!force && ambassadorLoadUser === userId && ambassadorState.status !== "idle") return;
    ambassadorLoadUser = userId;
    ambassadorState = { status: "loading", dashboard: ambassadorState.dashboard, error: "" };
    render();
    try {
      await window.UNIVERY_REFERRALS.createOrGetCode();
      const dashboard = await window.UNIVERY_REFERRALS.dashboard();
      if (runtime.user?.id !== userId) return;
      ambassadorState = { status: "ready", dashboard, error: "" };
    } catch (error) {
      ambassadorState = { status: "error", dashboard: null, error: safeCustomerError(error, "Could not load referral data.") };
    }
    render();
  }
  function pageAmbassador() {
    if (runtime.preview) {
      const referred = data.orders.filter((o) => o.referralCode === data.ambassadorCode);
      return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">CAMPUS AMBASSADOR</span><h1>Your campus circle</h1><p>Share UNIVERY with people who make campus feel like home.</p></div></div><div class="referral-hero"><div><span class="eyebrow">YOUR REFERRAL CODE</span><h2>' + esc(data.ambassadorCode) + '</h2><p>Friends can add this at checkout when referrals are enabled.</p><button class="btn btn-lime" onclick="App.copyReferral()">Copy referral link ' + icon("arrow", 16) + '</button></div><div class="referral-stamp">UNI<br><span>✦</span></div></div><div class="rider-stat-grid referral-stats"><div class="rider-stat-card"><span>Referred orders</span><strong>' + referred.length + '</strong><small>Attributed on this device</small></div><div class="rider-stat-card"><span>Eligible commission</span><strong>' + money(0) + '</strong><small>Commission rules not configured</small></div><div class="rider-stat-card"><span>Campaigns</span><strong>0</strong><small>No active campaign configured</small></div></div><div class="notice-card"><strong>Referral attribution</strong><p>Referral rewards are disabled in this demo.</p></div></main>';
    }
    if (ambassadorState.status === "idle") void refreshAmbassadorData();
    if (ambassadorState.status === "loading" || ambassadorState.status === "idle") return '<main class="page-content"><div class="empty-state"><h3>Loading your ambassador dashboard…</h3></div></main>';
    if (ambassadorState.status === "error") return '<main class="page-content"><div class="notice-card"><p>' + esc(ambassadorState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshAmbassadorData()">Try again</button></div></main>';
    const d = ambassadorState.dashboard || {};
    const code = d.code || "—";
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">CAMPUS AMBASSADOR</span><h1>Your campus circle</h1><p>Share your verified referral link and follow eligible sign-ups.</p></div></div><div class="referral-hero"><div><span class="eyebrow">YOUR REFERRAL CODE</span><h2>' + esc(code) + '</h2><p>' + (d.active ? "Your referral code is active." : "Your referral code is currently inactive.") + '</p><div class="ambassador-share-actions"><button class="btn btn-lime" onclick="App.copyReferral()">Copy customer invite ' + icon("arrow", 16) + '</button><button class="btn btn-secondary" onclick="App.copyReferral(\'merchant\')">Invite a merchant</button><button class="btn btn-secondary" onclick="App.copyReferral(\'rider\')">Invite a rider</button></div></div><div class="referral-stamp">UNI<br><span>✦</span></div></div><div class="rider-stat-grid referral-stats"><div class="rider-stat-card"><span>Total referrals</span><strong>' + Number(d.total || 0) + '</strong><small>Recorded sign-ups</small></div><div class="rider-stat-card"><span>Qualified</span><strong>' + Number(d.qualified || 0) + '</strong><small>Confirmed by referral ledger</small></div><div class="rider-stat-card"><span>Paid rewards</span><strong>' + money(Number(d.paidKobo || 0) / 100) + '</strong><small>Marked paid in the referral ledger</small></div></div><div class="detail-panel ambassador-referral-breakdown"><div class="panel-title"><h2>Referral breakdown</h2><span>By account type</span></div><div class="receipt-line"><span>Customers</span><strong>' + Number(d.byRole?.customer || 0) + '</strong></div><div class="receipt-line"><span>Merchants</span><strong>' + Number(d.byRole?.merchant || 0) + '</strong></div><div class="receipt-line"><span>Riders</span><strong>' + Number(d.byRole?.rider || 0) + '</strong></div></div><div class="notice-card"><strong>Reward qualification rules</strong><p>Rewards remain subject to admin approval, five active initial users and 25 successful referrals. Referred users must use UNIVERY at least once. This dashboard reports referral-ledger statuses; it does not independently verify those activity thresholds or promise a payout.</p><p>' + Number(d.pending || 0) + ' referrals are pending. Qualified rewards recorded: ' + money(Number(d.qualifiedKobo || 0) / 100) + '. Only paid records count as paid earnings.</p></div></main>';
  }
  async function refreshAmbassadorCampaigns(force = false) {
    if (runtime.preview || !runtime.user?.id || !window.UNIVERY_SUPABASE) return;
    const userId = runtime.user.id;
    if (!force && ambassadorCampaignState.userId === userId && ambassadorCampaignState.status !== "idle") return;
    ambassadorCampaignState = { status: "loading", campaigns: ambassadorCampaignState.campaigns, error: "", userId };
    try {
      const { data: campaignRows, error } = await window.UNIVERY_SUPABASE.rpc("ambassador_list_my_campaigns");
      if (error) throw error;
      if (runtime.user?.id !== userId) return;
      ambassadorCampaignState = { status: "ready", campaigns: campaignRows || [], error: "", userId };
    } catch (error) {
      ambassadorCampaignState = { status: "error", campaigns: [], error: safeCustomerError(error, "Could not load campaigns."), userId };
    }
    if (data.page === "campaigns") render();
  }
  function pageAmbassadorCampaigns() {
    if (runtime.preview) return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">AMBASSADOR MODE</span><h1>Campaigns</h1><p>Campus campaigns approved for your account.</p></div></div><div class="empty-state"><span class="empty-illustration">✦</span><h3>No campaigns are running</h3><p>Approved campaigns and their terms will appear here.</p></div></main>';
    if (ambassadorCampaignState.status === "idle") void refreshAmbassadorCampaigns();
    if (ambassadorCampaignState.status === "loading" || ambassadorCampaignState.status === "idle") return '<main class="page-content"><div class="empty-state"><h3>Loading campus campaigns…</h3></div></main>';
    if (ambassadorCampaignState.status === "error") return '<main class="page-content"><div class="notice-card"><p>' + esc(ambassadorCampaignState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshAmbassadorCampaigns()">Try again</button></div></main>';
    const campaigns = ambassadorCampaignState.campaigns || [];
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">AMBASSADOR MODE</span><h1>Campaigns</h1><p>Active opportunities available to your campus.</p></div><button class="btn btn-secondary" onclick="App.refreshAmbassadorCampaigns()">Refresh</button></div>' +
      (campaigns.length ? '<div class="ambassador-campaign-grid">' + campaigns.map(row => '<article class="detail-panel ambassador-campaign-card"><span class="eyebrow">' + esc(row.campus_name || "ALL CAMPUSES") + '</span><h2>' + esc(row.name) + '</h2><p>' + esc(row.description) + '</p><div class="ambassador-campaign-meta"><span>Reward reference</span><strong>' + money(Number(row.reward_kobo || 0) / 100) + '</strong></div><small>Ends ' + fmtTime(row.ends_at) + '</small><p class="muted">Campaign terms apply. Rewards are subject to verified referral qualification and admin approval; this display does not create a payout.</p></article>').join("") + '</div>' : '<div class="empty-state"><span class="empty-illustration">✦</span><h3>No active campaigns</h3><p>There are no active campaigns assigned to your campus right now.</p></div>') + '</main>';
  }
  function pageAmbassadorReferrals() {
    if (runtime.preview) {
      const referred = data.orders.filter((o) => o.referralCode === data.ambassadorCode);
      return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">AMBASSADOR MODE</span><h1>Referrals</h1><p>Orders attributed to your referral code.</p></div></div>' + (referred.length ? '<div class="order-list">' + referred.map(orderCard).join("") + "</div>" : '<div class="empty-state"><span class="empty-illustration">↗</span><h3>Your first referral is still out there</h3><p>Share your code to get started.</p></div>') + "</main>";
    }
    if (ambassadorState.status !== "ready") return pageAmbassador();
    const referrals = ambassadorState.dashboard?.referrals || [];
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">AMBASSADOR MODE</span><h1>Referrals</h1><p>Verified sign-ups attributed to your referral code.</p></div><button class="btn btn-secondary" onclick="App.copyReferral()">Copy invite link</button></div>' +
      (referrals.length ? '<div class="detail-panel"><div class="panel-title"><h2>Referral activity</h2><span>' + referrals.length + ' records</span></div>' + referrals.map(row => '<div class="receipt-line"><span><strong>' + esc(({customer:"Customer",merchant:"Merchant",rider:"Rider"}[row.referred_role] || row.referred_role)) + '</strong><small> · ' + fmtTime(row.created_at) + '</small></span><span><strong>' + esc(String(row.status || "pending").replaceAll("_"," ")) + '</strong><small>' + money(Number(row.reward_kobo || 0) / 100) + '</small></span></div>').join("") + '</div>' : '<div class="empty-state"><span class="empty-illustration">↗</span><h3>No referrals yet</h3><p>Share your referral link. Eligible sign-ups will appear here.</p><button class="btn btn-lime" onclick="App.copyReferral()">Copy invite link</button></div>') + '</main>';
  }
  function pageAmbassadorEarnings() {
    if (runtime.preview) return pageEarnings();
    if (ambassadorState.status !== "ready") return pageAmbassador();
    const d = ambassadorState.dashboard || {};
    const paid = (d.referrals || []).filter(row => row.status === "paid");
    return '<main class="page-content"><div class="page-intro"><div><span class="eyebrow">AMBASSADOR MODE</span><h1>Earnings</h1><p>Rewards recorded against eligible referrals.</p></div></div><div class="rider-stat-grid referral-stats"><div class="rider-stat-card"><span>Paid</span><strong>' + money(Number(d.paidKobo || 0) / 100) + '</strong><small>Marked paid in the ledger</small></div><div class="rider-stat-card"><span>Qualified</span><strong>' + money(Number(d.qualifiedKobo || 0) / 100) + '</strong><small>Awaiting payout</small></div><div class="rider-stat-card"><span>Pending referrals</span><strong>' + Number(d.pending || 0) + '</strong><small>Not yet qualified</small></div></div><div class="detail-panel"><div class="panel-title"><h2>Paid rewards</h2></div>' + (paid.length ? paid.map(row => '<div class="receipt-line"><span>Referral · ' + fmtTime(row.paid_at || row.created_at) + '</span><strong>' + money(Number(row.reward_kobo || 0) / 100) + '</strong></div>').join("") : '<p class="muted">No referral rewards have been marked paid yet.</p>') + '</div></main>';
  }
  function chatContextLabel(conversation) {
    if (conversation.conversation_type === "support") return "Official UNIVERY customer support";
    if (conversation.order_id) {
      const roles = [...new Set((conversation.participants || []).filter((p) => p.user_id !== runtime.user?.id).map((p) => p.participant_role))];
      const labels = roles.map((role) => ({ customer: "Customer", merchant: "Store", rider: "Rider", admin: "UNIVERY Support" }[role] || "Member"));
      return "Order " + String(conversation.order_id).slice(0, 8).toUpperCase() + (labels.length ? " · " + labels.join(" + ") : " · Order chat");
    }
    return "Private conversation with " + (conversation.businessName || "this store");
  }
  function chatRoleLabel(conversation) {
    if (conversation.conversation_type === "support") return "UNIVERY Support";
    const mine = (conversation.participants || []).find((p) => p.user_id === runtime.user?.id);
    const others = (conversation.participants || []).filter((p) => p.user_id !== runtime.user?.id);
    if (!others.length) return "Your conversation";
    if (conversation.order_id) {
      if (mine?.participant_role === "rider") return "Customer & Store";
      if (mine?.participant_role === "merchant") return "Customer & Rider";
      return conversation.businessName || "Store & Rider";
    }
    if (conversation.businessName) return conversation.businessName;
    return ({ customer: "Customer", merchant: "Merchant", rider: "Rider", admin: "UNIVERY Support" }[others[0].participant_role] || "UNIVERY user");
  }
  function renderChatPage() {
    if (runtime.preview) return connectedFeatureNotice("UNIVERY Connect", "Live conversations are available to signed-in customers, merchants and riders on connected orders.");
    if (chatState.status === "idle") void loadChatConversations();
    const active = chatState.conversations.find((item) => item.id === chatState.activeId);
    const unreadFor = (item) => {
      const latest = item.latest;
      return !!(latest && latest.sender_id !== runtime.user?.id && (!item.myReadAt || new Date(latest.created_at) > new Date(item.myReadAt)));
    };
    const unreadTotal = chatState.conversations.filter(unreadFor).length;
    const list = chatState.conversations.length
      ? chatState.conversations.map((item) => {
          const latest = item.latest;
          const unread = unreadFor(item);
          const searchText = [chatRoleLabel(item), chatContextLabel(item), latest?.body || ""].join(" ").toLowerCase();
          return '<button class="chat-conversation ' + (item.id === chatState.activeId ? "active" : "") + '" data-chat-search="' + esc(searchText) + '" data-chat-unread="' + (unread ? "true" : "false") + '" onclick="App.openChat(\'' + item.id + '\')"><span class="chat-avatar">' + esc(chatRoleLabel(item)[0]) + '</span><span class="chat-conversation-copy"><strong>' + esc(chatRoleLabel(item)) + '</strong><small>' + esc(chatContextLabel(item)) + '</small><span>' + esc(latest?.body || "Start the conversation") + '</span></span><span class="chat-conversation-meta">' + (latest ? '<small>' + esc(new Date(latest.created_at).toLocaleTimeString("en-NG",{hour:"numeric",minute:"2-digit"})) + '</small>' : '') + (unread ? '<i class="chat-unread" aria-label="Unread message"></i>' : '') + '</span></button>';
        }).join("")
      : '<div class="chat-empty chat-list-empty"><span>✉</span><strong>No conversations yet</strong><p>Open a store and choose Message this store, or start an order to create a conversation.</p><button class="btn btn-secondary" onclick="App.setPage(\'explore\')">Explore stores</button></div>';
    const messages = chatState.messages.map((m, index) => {
      const own = m.sender_id === runtime.user?.id;
      const others = (active?.participants || []).filter((p) => p.user_id !== runtime.user?.id);
      const seen = own && others.length > 0 && others.every((p) => p.last_read_at && new Date(p.last_read_at) >= new Date(m.created_at));
      const currentDay = new Date(m.created_at).toLocaleDateString("en-NG",{weekday:"long",day:"numeric",month:"short",year:"numeric"});
      const divider = !index || new Date(chatState.messages[index-1].created_at).toDateString() !== new Date(m.created_at).toDateString()
        ? '<div class="chat-day-divider"><span>' + esc(currentDay) + '</span></div>' : "";
      return divider + '<div class="chat-message-row ' + (own ? "mine" : "theirs") + '"><div class="chat-bubble">' + (active?.conversation_type === "support" ? '<small class="chat-sender-label">' + (own ? "You" : "UNIVERY Support") + '</small>' : '') + '<p>' + esc(m.body) + '</p><time>' + esc(new Date(m.created_at).toLocaleTimeString("en-NG",{hour:"numeric",minute:"2-digit"})) + (own ? '<span class="chat-receipt ' + (seen ? "seen" : "") + '" aria-label="' + (seen ? "Read" : "Sent") + '">' + (seen ? "✓✓" : "✓") + '</span>' : '') + '</time></div></div>';
    }).join("");
    const thread = active
      ? '<section class="chat-thread"><header class="chat-thread-head"><button class="chat-back" onclick="App.backToChats()" aria-label="Back to chats">←</button><span class="chat-avatar">' + (active.conversation_type === 'support' ? 'U' : esc(chatRoleLabel(active)[0])) + '</span><span class="chat-thread-person"><strong>' + (active.conversation_type === 'support' ? 'UNIVERY Support Team' : esc(chatRoleLabel(active))) + '</strong><small>' + (active.conversation_type === 'support' ? 'Admin team replies here' : esc(chatContextLabel(active))) + '</small></span><span class="chat-live-label"><i></i> Connected</span></header><div class="chat-messages" id="chat-messages" aria-live="polite">' + (messages || '<div class="chat-empty compact"><span>👋</span><strong>Say hello</strong><p>Your messages stay in this conversation.</p></div>') + '</div><div class="chat-emoji-tray" id="chat-emoji-tray" hidden>' + ["🙂","😂","😍","👍","🙏","❤️","🎉","😅","🔥","👌","🥳","😊"].map((emoji) => '<button type="button" onclick="App.insertChatEmoji(\'' + emoji + '\')">' + emoji + '</button>').join("") + '</div><form class="chat-compose" onsubmit="App.sendChatMessage(event)"><button class="chat-emoji-toggle" type="button" onclick="App.toggleChatEmoji()" aria-label="Choose emoji">☺</button><input id="chat-message-input" name="message" maxlength="4000" autocomplete="off" placeholder="Message…" aria-label="Message" required><button type="submit" aria-label="Send message">➤</button></form></section>'
      : '<section class="chat-thread chat-thread-placeholder"><div class="chat-empty"><span>💬</span><strong>Your messages, all in one place</strong><p>Choose a conversation to continue chatting. New order conversations will appear here automatically.</p></div></section>';
    return '<main class="page-content chat-page"><div class="page-heading"><div><span class="eyebrow">UNIVERY CONNECT</span><h1>Messages</h1><p>Stay connected with campus stores and your delivery team.</p></div><span class="chat-secure-pill">🔒 Private campus chats</span></div><div class="chat-layout ' + (active ? "has-active" : "") + '"><aside class="chat-sidebar"><div class="chat-sidebar-head"><strong>Chats</strong><span>' + chatState.conversations.length + '</span></div><label class="chat-search"><span>⌕</span><input type="search" placeholder="Search conversations" value="' + esc(chatState.query) + '" oninput="App.filterChatList(this.value)" aria-label="Search conversations"></label><div class="chat-filter-tabs"><button class="' + (chatState.filter === "all" ? "active" : "") + '" onclick="App.setChatFilter(\'all\')">All <span>' + chatState.conversations.length + '</span></button><button class="' + (chatState.filter === "unread" ? "active" : "") + '" onclick="App.setChatFilter(\'unread\')">Unread <span>' + unreadTotal + '</span></button></div><div class="chat-conversation-list" id="chat-conversation-list">' + (chatState.status === "loading" ? '<div class="chat-loading">Loading your conversations…</div>' : list) + '<div class="chat-empty chat-filter-empty" id="chat-filter-empty" hidden><strong>No matching chats</strong><p>Try another name or switch to All.</p></div></div>' + (chatState.error ? '<div class="chat-error">' + esc(chatState.error) + '</div>' : '') + '</aside>' + thread + '</div></main>';
  }
  function filterChatList(value) {
    chatState.query = String(value || "").toLowerCase().trim();
    applyChatListFilter();
  }
  function setChatFilter(filter) {
    chatState.filter = filter === "unread" ? "unread" : "all";
    render(); applyChatListFilter();
  }
  function applyChatListFilter() {
    const rows = Array.from(document.querySelectorAll(".chat-conversation"));
    let visible = 0;
    rows.forEach((row) => {
      const matchesText = !chatState.query || (row.dataset.chatSearch || "").includes(chatState.query);
      const matchesFilter = chatState.filter !== "unread" || row.dataset.chatUnread === "true";
      row.hidden = !(matchesText && matchesFilter);
      if (!row.hidden) visible++;
    });
    const empty = document.getElementById("chat-filter-empty");
    if (empty) empty.hidden = visible > 0 || rows.length === 0;
    document.querySelectorAll(".chat-filter-tabs button").forEach((button, index) => button.classList.toggle("active", (index === 0 && chatState.filter === "all") || (index === 1 && chatState.filter === "unread")));
  }
  function toggleChatEmoji() {
    const tray = document.getElementById("chat-emoji-tray");
    if (tray) tray.hidden = !tray.hidden;
  }
  function insertChatEmoji(emoji) {
    const input = document.getElementById("chat-message-input");
    if (!input) return;
    input.value = (input.value || "") + emoji;
    input.focus();
  }
  async function startMerchantChat(businessId) {
    const client = window.UNIVERY_SUPABASE;
    const userId = runtime.user?.id;
    if (!client || !userId || !(runtime.roles || []).includes("customer")) return showToast("Sign in with an approved customer account to message a store.");
    const business = liveCatalog.businesses.find((item) => item.id === businessId);
    if (!business) return showToast("This store is no longer available.");
    try {
      const { data: conversationId, error } = await client.rpc("start_merchant_chat", { p_business_id: businessId });
      if (error) throw error;
      if (typeof conversationId !== "string" || !conversationId) throw Error("The store conversation could not be created.");
      data.page = "messages";
      chatState.status = "idle";
      const loaded = await loadChatConversations();
      if (!loaded) throw Error(chatState.error || "Could not load your conversations.");
      if (!chatState.conversations.some((item) => item.id === conversationId)) {
        throw Error("The store conversation was created but could not be loaded. Please try again.");
      }
      if (!await openChat(conversationId)) {
        throw Error(chatState.error || "Could not open the store conversation.");
      }
    } catch (error) {
      showToast(safeCustomerError(error, "Could not start a conversation with this store."));
    }
  }
  async function loadChatConversations() {
    const client = window.UNIVERY_SUPABASE;
    if (!client || !runtime.user?.id) { chatState = { ...chatState, status: "error", error: "Please sign in to use UNIVERY Connect." }; render(); return false; }
    if (chatState.status === "loading") return false;
    chatState.status = "loading"; chatState.error = "";
    render();
    try {
      let supportWarning = "";
      if ((runtime.roles || []).includes("customer")) {
        const { error: supportError } = await client.rpc("start_customer_support_chat");
        if (supportError) supportWarning = "UNIVERY Support is temporarily unavailable: " + (supportError.message || "could not start a support conversation.");
      }
      const { data: conversations, error } = await client.from("chat_conversations").select("id,order_id,business_id,conversation_type,updated_at").order("updated_at", { ascending: false }).limit(50);
      if (error) throw error;
      const ids = (conversations || []).map((x) => x.id);
      if (!ids.length) {
        chatState = { ...chatState, status: "ready", error: supportWarning, conversations: [], messages: [] };
        ensureChatRealtime(); render(); return true;
      }
      const [p,m] = await Promise.all([
        client.from("chat_participants").select("conversation_id,user_id,participant_role,last_read_at").in("conversation_id", ids),
        client.from("chat_messages").select("id,conversation_id,sender_id,body,created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(250)
      ]);
      if (p.error) throw p.error;
      if (m.error) throw m.error;
      const participants = p.data || [], allMessages = m.data || [];
      const storeNames = new Map((liveCatalog.businesses || []).map((b) => [b.id, b.name]));
      chatState.conversations = (conversations || []).map((item) => {
        const members = participants.filter((x) => x.conversation_id === item.id);
        const mine = members.find((x) => x.user_id === runtime.user.id);
        return { ...item, businessName: item.business_id ? (storeNames.get(item.business_id) || "Campus store") : null, participants: members, myReadAt: mine?.last_read_at || null, latest: allMessages.find((x) => x.conversation_id === item.id) || null };
      });
      chatState.status = "ready"; chatState.error = supportWarning;
      if (chatState.activeId && !ids.includes(chatState.activeId)) { chatState.activeId = null; chatState.messages = []; }
      ensureChatRealtime();
      render();
      applyChatListFilter();
      return true;
    } catch (error) {
      chatState.status = "error"; chatState.error = safeCustomerError(error, "Could not load conversations."); render(); return false;
    }
  }
  function ensureChatRealtime() {
    const client = window.UNIVERY_SUPABASE, userId = runtime.user?.id;
    if (!client || !userId || chatState.channel) return;
    chatState.channel = client.channel("univery-chat-user-" + userId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        const message = payload.new;
        if (!message?.conversation_id) return;
        const known = chatState.conversations.some((x) => x.id === message.conversation_id);
        if (!known) { void loadChatConversations(); return; }
        if (chatState.activeId === message.conversation_id && !chatState.messages.some((m) => m.id === message.id)) {
          chatState.messages.push(message);
          if (message.sender_id !== userId && data.page === "messages") void markChatRead(message.conversation_id);
        }
        chatState.conversations = chatState.conversations.map((x) => x.id === message.conversation_id ? { ...x, latest: message, updated_at: message.created_at } : x).sort((a,b) => new Date(b.updated_at)-new Date(a.updated_at));
        if (data.page === "messages") render();
        const box = document.getElementById("chat-messages"); if (box && chatState.activeId === message.conversation_id) box.scrollTop = box.scrollHeight;
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_participants" }, (payload) => {
        const row = payload.new;
        if (!row?.conversation_id) return;
        chatState.conversations = chatState.conversations.map((x) => x.id === row.conversation_id ? {
          ...x, myReadAt: row.user_id === userId ? row.last_read_at : x.myReadAt,
          participants: (x.participants || []).map((p) => p.user_id === row.user_id ? { ...p, last_read_at: row.last_read_at } : p)
        } : x);
        if (data.page === "messages") render();
      })
      .subscribe();
  }
  async function markChatRead(id) {
    const client = window.UNIVERY_SUPABASE, userId = runtime.user?.id;
    if (!client || !userId || !id) return;
    const readAt = new Date().toISOString();
    const { error } = await client.from("chat_participants").update({ last_read_at: readAt }).eq("conversation_id", id).eq("user_id", userId);
    if (error) return;
    chatState.conversations = chatState.conversations.map((x) => x.id === id ? {
      ...x, myReadAt: readAt, participants: (x.participants || []).map((p) => p.user_id === userId ? { ...p, last_read_at: readAt } : p)
    } : x);
  }
  async function openChat(id) {
    const client = window.UNIVERY_SUPABASE;
    const conversation = chatState.conversations.find((item) => item.id === id);
    if (!client || !conversation) return false;
    chatState.activeId = id; chatState.messages = []; render();
    try {
      const { data: messages, error } = await client.from("chat_messages").select("id,conversation_id,sender_id,body,created_at").eq("conversation_id", id).order("created_at", { ascending: true }).limit(200);
      if (error) throw error;
      chatState.messages = messages || [];
      await markChatRead(id);
      ensureChatRealtime();
      render();
      applyChatListFilter();
      const box = document.getElementById("chat-messages"); if (box) box.scrollTop = box.scrollHeight;
      document.getElementById("chat-message-input")?.focus({ preventScroll: true });
      return true;
    } catch (error) { chatState.error = safeCustomerError(error, "Could not open this conversation."); render(); return false; }
  }
  function backToChats() {
    chatState.activeId = null; chatState.messages = []; render(); applyChatListFilter();
  }
  async function sendChatMessage(event) {
    event.preventDefault();
    const input = document.getElementById("chat-message-input");
    const body = String(input?.value || "").trim();
    const id = chatState.activeId;
    if (!body || !id || !runtime.user?.id) return;
    if (body.length > 4000) return showToast("Messages must be 4,000 characters or fewer.");
    const { data: message, error } = await window.UNIVERY_SUPABASE.from("chat_messages").insert({ conversation_id: id, sender_id: runtime.user.id, body }).select("id,conversation_id,sender_id,body,created_at").single();
    if (error) return showToast(safeCustomerError(error, "Message could not be sent."));
    if (!chatState.messages.some((m) => m.id === message.id)) chatState.messages.push(message);
    chatState.conversations = chatState.conversations.map((x) => x.id === id ? { ...x, latest: message, updated_at: message.created_at } : x).sort((a,b) => new Date(b.updated_at)-new Date(a.updated_at));
    render();
    const box = document.getElementById("chat-messages"); if (box) box.scrollTop = box.scrollHeight;
    document.getElementById("chat-message-input")?.focus({ preventScroll: true });
    applyChatListFilter();
  }
  function rememberNavigation() {
    if (!window.history?.pushState) return;
    const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    window.history.pushState({ ...previous, univery: { mode: data.mode, page: data.page } }, "");
  }
  function restoreNavigation(event) {
    const route = event.state?.univery;
    if (!route || !availableModes().includes(route.mode)) return;
    const pages = {
      customer: ["home", "explore", "merchant", "product", "orders", "order", "messages", "activity", "favorites", "profile"],
      merchant: ["overview", "orders", "messages", "products", "store", "earnings", "reviews", "zones", "help", "activity"],
      rider: ["overview", "home", "deliveries", "messages", "earnings", "activity", "profile", "help"],
      ambassador: ["overview", "campaigns", "referrals", "messages", "earnings", "profile", "activity"],
      admin: ["overview", "orders", "campus", "people"]
    };
    if (!pages[route.mode]?.includes(route.page)) return;
    data.mode = route.mode;
    data.page = route.page;
    data.drawer = "";
    persist();
    render();
  }
  function renderPage() {
    if (!runtime.preview && data.mode !== "admin" && data.page === "activity") return pageActivity();
    if (!runtime.preview && (data.mode === "merchant" || data.mode === "rider") && data.page !== "messages" && window.UNIVERY_PARTNER_WORKSPACE) return window.UNIVERY_PARTNER_WORKSPACE.render(data.mode, data.page);
    if (!runtime.preview && data.page === "messages" && data.mode !== "admin") return renderChatPage();
    if (!runtime.preview && data.mode === "admin") return pageAdminUnavailable();
    if (data.mode === "ambassador" && (runtime.preview || (runtime.roles || []).includes("influencer"))) {
      const pages = { campaigns: pageAmbassadorCampaigns, referrals: pageAmbassadorReferrals,
        earnings: pageAmbassadorEarnings, profile: pageProfile };
      return Object.hasOwn(pages, data.page) ? pages[data.page]() : pageAmbassador();
    }
    if (!runtime.preview && data.mode !== "customer") return connectedRoleNotice();
    if (!runtime.preview && data.mode === "customer") {
      if (data.page === "merchant") return liveMerchantView();
      if (data.page === "product") return liveProductView();
      if (data.page === "orders") return pageOrders();
      if (data.page === "order") return pageOrderDetail();
      if (data.page === "activity") return pageActivity();
      if (data.page === "favorites") return pageFavorites();
      if (data.page === "profile") return pageProfile();
      return liveCatalogView();
    }
    if (data.mode === "admin" && !runtime.preview) return pageAdminUnavailable();
    if (data.mode === "customer") {
      return ({ home: pageHome, explore: pageExplore, merchant: pageMerchant, product: pageProduct, orders: pageOrders, order: pageOrderDetail, messages: renderChatPage, activity: pageActivity, profile: pageProfile })[data.page]?.() || pageHome();
    }
    if (data.mode === "rider") return ({ overview: pageRiderHome, home: pageRiderHome, deliveries: pageDeliveries, messages: renderChatPage, earnings: pageEarnings, activity: pageActivity, profile: pageProfile })[data.page]?.() || pageRiderHome();
    if (data.mode === "merchant") return ({ overview: pageMerchantOverview, orders: pageMerchantOverview, messages: renderChatPage, products: pageProducts, store: pageStore, earnings: pageEarnings })[data.page]?.() || pageMerchantOverview();
    if (data.mode === "admin") return ({ overview: pageAdminOverview, orders: pageAdminOrders, campus: pageAdminCampus, people: pageAdminPeople })[data.page]?.() || pageAdminOverview();
    return connectedRoleNotice();
  }
  function pageAdminUnavailable() {
    return '<main class="page-content"><section class="notice-card"><span class="eyebrow">SECURE ADMIN ACCESS</span><h1>Operations tools are not connected yet</h1><p>This account has an approved administrator role. Live user, order, finance, and campus operations screens are not available in this release, so local preview records are hidden.</p><button class="btn btn-secondary" onclick="App.exitAdminConsole()">Return to your account</button></section></main>';
  }
  function renderDrawer() {
    if (!data.drawer) return "";
    if (data.drawer === "cart") return renderCartDrawer();
    if (data.drawer === "addresses") return renderAddressDrawer();
    if (data.drawer === "support") return renderSupportDrawer();
    if (data.drawer === "security") return renderSecurityDrawer();
    return "";
  }
  function renderCartDrawer() {
    if (!runtime.preview) return renderCustomerCartDrawer();
    const items = data.cart;
    const totals = cartTotals();
    const address = byId(data.addresses, data.selectedAddress);
    return '<div class="drawer-backdrop" onclick="App.closeDrawer()"></div><aside class="drawer cart-drawer" role="dialog" aria-modal="true" aria-label="Your cart"><div class="drawer-head"><div><span class="eyebrow">YOUR ORDER</span><h2>Bag <span>(' + cartCount() + ")</span></h2></div><button class=\"icon-btn\" onclick=\"App.closeDrawer()\" aria-label=\"Close cart\">" + icon("close", 20) + "</button></div>" +
      (items.length ? '<div class="cart-items">' + items.map((row) => {
        const p = productOf(row.productId);
        return p ? '<article class="cart-item"><span class="cart-item-art ' + p.tone + '">' + p.art + '</span><div class="cart-item-copy"><strong>' + esc(p.name) + '</strong><small>' + esc(merchantName(p.merchant)) + '</small><span>' + money(p.price) + "</span></div><div class=\"qty-control\"><button onclick=\"App.changeQty('" + p.id + "',-1)\" aria-label=\"Decrease quantity\">" + icon("minus", 14) + "</button><strong>" + row.qty + '</strong><button onclick="App.changeQty(\'' + p.id + '\',1)" aria-label="Increase quantity">' + icon("plus", 14) + "</button></div></article>" : "";
      }).join("") + '</div><div class="cart-checkout"><div class="cart-address"><span>' + icon("pin", 17) + '</span><div><small>DELIVER TO</small><strong>' + esc(address ? address.label : "Add an address") + '</strong><p>' + esc(address ? address.detail : "A campus location is required") + '</p></div><button onclick="App.addAddress()">Edit</button></div><div class="payment-choice"><span>DEMO PAYMENT METHOD</span><select id="payment-method"><option>Card · demo checkout</option><option>Bank transfer · demo checkout</option></select></div><div class="cart-totals"><div><span>Items</span><strong>' + money(totals.subtotal) + '</strong></div><div><span>Delivery</span><strong>' + money(totals.delivery) + '</strong></div><div><span>Service fee</span><strong>' + money(totals.service) + '</strong></div><div class="total-line"><span>Total</span><strong>' + money(totals.total) + '</strong></div></div><button class="btn btn-lime checkout-btn" onclick="App.checkout()" ' + (address ? "" : "disabled") + '>Place demo order · ' + money(totals.total) + '</button><p class="demo-disclaimer">No real payment will be collected. A production payment provider is not connected.</p></div>' : '<div class="empty-state drawer-empty"><span class="empty-illustration">🛍️</span><h3>Your bag is taking a breather</h3><p>Add something from a campus store and it’ll be here.</p><button class="btn btn-lime" onclick="App.closeDrawer();App.setPage(\'explore\')">Explore campus</button></div>') +
      "</aside>";
  }
  function renderCustomerCartDrawer() {
    const count = cartCount();
    const address = liveAddressState.addresses.find((item) => item.id === data.selectedAddress);
    const carts = liveCartState.carts;
    const cartContents = carts.map((cart) => {
      const store = liveCatalog.businesses.find((business) => business.id === cart.businessId);
      const items = cart.items.map((item) => {
        const product = liveCatalog.products.find((row) => row.id === item.productId);
        const name = product?.name || "Unavailable product";
        const price = product ? '<span>' + esc(product.price) + '</span>' : '<span class="cart-item-unavailable">This product is no longer available</span>';
        const thumb = product && isSafeCloudinaryImageUrl(product.imagePath)
          ? '<span class="cart-item-art live-cart-art has-photo"><img src="' + esc(product.imagePath) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' + icon("bag", 22) + '</span>'
          : '<span class="cart-item-art live-cart-art" aria-hidden="true">' + icon("bag", 22) + '</span>';
        return '<article class="cart-item">' + thumb + '<div class="cart-item-copy"><strong>' + esc(name) + '</strong><small>' + esc(store?.name || "Campus store") + '</small>' + price + '</div><div class="qty-control"><button type="button" onclick="App.changeQty(\'' + esc(item.id) + '\',-1,\'' + esc(cart.id) + '\')" aria-label="Decrease ' + esc(name) + ' quantity">' + icon("minus", 14) + '</button><strong>' + item.quantity + '</strong><button type="button" onclick="App.changeQty(\'' + esc(item.id) + '\',1,\'' + esc(cart.id) + '\')" aria-label="Increase ' + esc(name) + ' quantity">' + icon("plus", 14) + '</button></div></article>';
      }).join("");
      const subtotal = cart.items.reduce((sum, item) => {
        const product = liveCatalog.products.find((row) => row.id === item.productId);
        return sum + (product ? Number(product.priceKobo || 0) * Number(item.quantity || 0) : 0);
      }, 0);
      const quote = liveCartState.quotes?.[cart.id];
      const deliveryFee = quote?.eligible === true ? Number(quote.delivery_fee_kobo) : null;
      const serviceFee = subtotal < 1000000 ? 5000 : 10000;
      const serviceFeeVat = Math.round(serviceFee * 0.075);
      const total = deliveryFee == null ? null : subtotal + deliveryFee + serviceFee + serviceFeeVat;
      const canCheckout = Boolean(address && quote?.eligible === true && subtotal > 0 && cart.items.every((item) => liveCatalog.products.some((product) => product.id === item.productId && product.businessId === cart.businessId)));
      const readinessNote = !address ? "Choose a delivery location above to continue."
        : !cart.items.every((item) => liveCatalog.products.some((product) => product.id === item.productId && product.businessId === cart.businessId)) ? "Remove unavailable items before checking out."
        : !subtotal ? "Add an available item before checking out."
        : quote?.eligible !== true ? (quote?.error || "Waiting for a delivery quote. Check your delivery location.")
        : "";
      const deliveryLabel = deliveryFee == null ? "Not yet quoted" : money(deliveryFee / 100);
      const totalLabel = total == null ? "Unavailable" : money(total / 100);
      const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
      return '<section class="live-cart-store"><div class="panel-title"><h3>' + esc(store?.name || "Campus store") + '</h3><span>' + itemCount + (itemCount === 1 ? ' item' : ' items') + '</span></div>' + (items || '<p class="cart-item-unavailable">This store bag is empty.</p>') + '<div class="cart-totals"><div><span>Items</span><strong>' + money(subtotal / 100) + '</strong></div><div><span>Delivery · ' + esc(quote?.distance_km != null ? Number(quote.distance_km).toFixed(2) + ' km direct' : 'service coverage') + '</span><strong>' + deliveryLabel + '</strong></div><div><span>UNIVERY service fee</span><strong>' + money(serviceFee / 100) + '</strong></div><div><span>VAT (7.5%)</span><strong>' + money(serviceFeeVat / 100) + '</strong></div><div class="total-line"><span>Total</span><strong>' + totalLabel + '</strong></div></div>' + (readinessNote ? '<p class="notice-card customer-checkout-note" role="status">' + esc(readinessNote) + '</p>' : '') + '<button class="btn btn-lime checkout-btn" type="button" onclick="App.checkoutCart(\'' + esc(cart.id) + '\')" ' + (canCheckout ? '' : 'disabled') + '>' + (canCheckout ? 'Continue to checkout · ' + totalLabel : !address ? 'Delivery location required' : quote?.eligible !== true ? 'Delivery quote required' : 'Checkout unavailable') + '</button></section>';
    }).join("");
    const body = liveCartState.status === "loading" || liveCartState.status === "idle"
      ? '<div class="empty-state drawer-empty"><h3>Loading your bag</h3><p>Your saved items are being loaded securely.</p></div>'
      : liveCartState.status === "error"
        ? '<div class="notice-card" role="alert"><h3>We could not load your bag</h3><p>' + esc(liveCartState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshCustomerData(true)">Try again</button></div>'
        : count ? '<div class="cart-items live-cart-items">' + cartContents + '</div>'
          : '<div class="empty-state drawer-empty"><span class="empty-illustration">' + icon("bag", 24) + '</span><h3>Your bag is empty</h3><p>Add a product from a live campus store. Your bag will be saved to your account.</p><button class="btn btn-lime" onclick="App.closeDrawer();App.setPage(\'explore\')">Explore campus</button></div>';
    const delivery = count && liveCartState.status === "ready" ? '<div class="cart-checkout live-cart-summary"><div class="cart-address"><span>' + icon("pin", 17) + '</span><div><small>DELIVERY LOCATION</small><strong>' + esc(address ? address.label : "No location selected") + '</strong><p>' + esc(address ? [address.addressLine1, address.addressLine2].filter(Boolean).join(" · ") : "Add a campus delivery location") + '</p></div><button type="button" onclick="App.openAddresses()">' + (address ? "Change" : "Add location") + '</button></div><p class="demo-disclaimer">Paystack checkout · Test mode. Review each store total and check out separately.</p></div>' : "";
    return '<div class="drawer-backdrop" onclick="App.closeDrawer()"></div><aside class="drawer cart-drawer customer-cart-drawer" role="dialog" aria-modal="true" aria-label="Your bag"><div class="drawer-head"><div><span class="eyebrow">YOUR CAMPUS PICKS</span><h2>Your bag <span>(' + count + ')</span></h2></div><button class="icon-btn" onclick="App.closeDrawer()" aria-label="Close bag">' + icon("close", 20) + '</button></div>' + delivery + body + '</aside>';
  }
  function renderAddressDrawer() {
    const addresses = liveAddressState.addresses;
    const rows = addresses.map((address) => '<article class="saved-address-card"><div><strong>' + esc(address.label) + (address.isDefault ? ' <span class="status-pill">DEFAULT</span>' : '') + '</strong><p>' + esc([address.addressLine1, address.addressLine2].filter(Boolean).join(" · ")) + '</p>' + (address.deliveryInstructions ? '<small>' + esc(address.deliveryInstructions) + '</small>' : '') + '</div><div class="saved-address-actions"><button class="btn btn-secondary" type="button" onclick="App.selectAddress(\'' + esc(address.id) + '\')"' + (data.selectedAddress === address.id ? ' disabled aria-pressed="true"' : '') + '>' + (data.selectedAddress === address.id ? 'Selected' : 'Use') + '</button><button class="text-link" type="button" onclick="App.editAddress(\'' + esc(address.id) + '\')">Edit</button><button class="text-link" type="button" onclick="App.removeAddress(\'' + esc(address.id) + '\')" aria-label="Remove ' + esc(address.label) + '">Remove</button></div></article>').join("");
    const list = liveAddressState.status === "loading" || liveAddressState.status === "idle"
      ? '<p class="address-state">Loading your saved locations…</p>'
      : liveAddressState.status === "error"
        ? '<div class="notice-card" role="alert"><p>' + esc(liveAddressState.error) + '</p><button class="btn btn-secondary" onclick="App.refreshCustomerData(true)">Try again</button></div>'
        : rows || '<div class="empty-state compact-empty"><h3>No saved locations</h3><p>Add a hostel, residence or other delivery point on this campus.</p></div>';
    const editingAddress = addresses.find((address) => address.id === editingAddressId) || null;
    return '<div class="drawer-backdrop" onclick="App.closeDrawer()"></div><aside class="drawer address-drawer" role="dialog" aria-modal="true" aria-label="Saved campus delivery locations"><div class="drawer-head"><div><span class="eyebrow">YOUR CAMPUS</span><h2>Delivery locations</h2></div><button class="icon-btn" onclick="App.closeDrawer()" aria-label="Close locations">' + icon("close", 20) + '</button></div><p class="support-intro">These private locations are saved to your account for this campus. Allow GPS access when saving so UNIVERY can calculate delivery distance and check service coverage. Your pin is shared with the assigned rider only for an active delivery.</p><div class="saved-address-list">' + list + '</div><form class="support-form address-form" onsubmit="App.saveAddress(event)"><h3>' + (editingAddress ? 'Edit location' : 'Add a location') + '</h3><label>Location name<input name="label" required minlength="2" maxlength="80" placeholder="Hostel, residence or gate" value="' + esc(editingAddress?.label || '') + '"></label><label>Campus address<input name="addressLine1" required minlength="2" maxlength="300" placeholder="Building, hostel and room" value="' + esc(editingAddress?.addressLine1 || '') + '"></label><label>More details <span>(optional)</span><input name="addressLine2" maxlength="300" placeholder="Landmark or nearby gate" value="' + esc(editingAddress?.addressLine2 || '') + '"></label><label>Delivery instructions <span>(optional)</span><textarea name="deliveryInstructions" rows="3" maxlength="1000" placeholder="Helpful directions for finding you">' + esc(editingAddress?.deliveryInstructions || '') + '</textarea></label><button class="btn btn-lime btn-full" type="submit"' + (liveAddressState.status === "saving" ? ' disabled' : '') + '>' + (editingAddress ? 'Save changes' : 'Save delivery location') + '</button>' + (editingAddress ? '<button class="btn btn-secondary btn-full" type="button" onclick="App.cancelAddressEdit()">Cancel</button>' : '') + '</form></aside>';
  }
  function renderSecurityDrawer() {
    const email = runtime.user?.email || "";
    return '<div class="drawer-backdrop" onclick="App.closeDrawer()"></div><aside class="drawer support-drawer security-drawer" role="dialog" aria-modal="true" aria-label="Account security"><div class="drawer-head"><div><span class="eyebrow">ACCOUNT PROTECTION</span><h2>Security & privacy</h2></div><button class="icon-btn" onclick="App.closeDrawer()" aria-label="Close security settings">' + icon("close", 20) + '</button></div><p class="support-intro">Manage your sign-in details. Email changes require confirmation before they take effect.</p><form class="support-form" onsubmit="App.changeAccountPassword(event)"><h3>Change password</h3><label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required placeholder="At least 8 characters"></label><label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="72" required placeholder="Enter it again"></label><button class="btn btn-lime btn-full" type="submit">Update password</button></form><form class="support-form" onsubmit="App.changeAccountEmail(event)"><h3>Change email address</h3><label>Current email<input value="' + esc(email) + '" disabled></label><label>New email<input name="email" type="email" autocomplete="email" required placeholder="new-address@example.com"></label><button class="btn btn-secondary btn-full" type="submit">Send email change confirmation</button></form><div class="security-session-actions"><h3>Other sessions</h3><p class="support-intro">Sign out other devices while keeping this device signed in.</p><button class="btn btn-secondary btn-full" type="button" onclick="App.signOutOtherSessions()">Sign out other sessions</button></div></aside>';
  }
  function renderSupportDrawer() {
    const o = data.supportOrder ? byId(runtime.preview ? data.orders : liveOrderState.orders, data.supportOrder) : null;
    return '<div class="drawer-backdrop" onclick="App.closeDrawer()"></div>' +
      '<aside class="drawer support-drawer" role="dialog" aria-modal="true" aria-label="UNIVERY support">' +
      '<div class="drawer-head"><div><span class="eyebrow">WE’RE HERE TO HELP</span><h2>Contact support</h2></div>' +
      '<button class="icon-btn" onclick="App.closeDrawer()" aria-label="Close support">' + icon("close", 20) + '</button></div>' +
      '<p class="support-intro">Tell us what’s going on. We’ll keep your request attached to the right order.</p>' +
      (o ? '<div class="support-order-ref">ORDER ' + esc(o.id) + ' · ' + esc(runtime.preview ? merchantName(o.merchantId) : o.merchant_businesses?.name || "Campus store") + '</div>' : '') +
      (!runtime.preview ? '<div id="support-case-history"></div><h3 class="support-case-create-heading">Create a new case</h3>' : '') +
      '<form class="support-form" onsubmit="App.submitSupport(event)" oninput="App.updateSupportDraft(event)">' +
      '<label>Contact preference <span>(optional)</span><input id="support-create-contact" name="contact" maxlength="120" value="' + esc(supportDraft.contact) + '" placeholder="Use my account contact details"></label>' +
      '<label>What happened?<select id="support-create-topic" name="topic">' + ["Missing or incorrect item","Delivery issue","Payment question","Something else"].map(topic=>'<option' + (supportDraft.topic===topic?' selected':'') + '>' + topic + '</option>').join('') + '</select></label>' +
      '<label>Tell us a little more<textarea id="support-create-message" name="message" required maxlength="3800" rows="4" placeholder="Include the details that will help us look into it.">' + esc(supportDraft.message) + '</textarea></label>' +
      '<button class="btn btn-lime btn-full">Send support request</button></form>' +
      '<small class="demo-disclaimer">' + (runtime.preview ? 'Requests are saved in this demo on this device only.' : 'Your request is sent securely to UNIVERY support.') + '</small></aside>';
  }  function render() {
    const supportScroll = document.querySelector(".support-drawer")?.scrollTop || 0;
    const activeId = document.activeElement && document.activeElement.id;
    const start = activeId && document.activeElement.selectionStart;
    const host = document.getElementById("app");
    const releaseBanner = runtime.preview
      ? '<div class="release-banner preview-banner"><strong>Sample marketplace</strong><span>Browse sample stores and listings. No real orders or payments.</span><div class="preview-actions"><button type="button" onclick="App.openAuth(\'login\')">Sign in</button><button type="button" class="preview-signup" onclick="App.openAuth(\'register\')">Create account</button></div></div>'
      : "";
    host.innerHTML = renderHeader() + releaseBanner + '<div class="app-shell' + (data.mode === 'customer' ? ' customer-app-shell' : '') + '"><div class="main-column">' + renderPage() + '<footer class="footer-note"><span>UNIVERY · Campus life, made easier</span><span>' + esc(data.campus) + '</span></footer></div></div>' + renderBottomNav() + renderDrawer() + (data.toast ? '<div class="toast-message" role="status">' + icon("check", 17) + esc(data.toast) + "</div>" : "");
    if (activeId) {
      const input = document.getElementById(activeId);
      if (input) {
        input.focus();
        try { input.setSelectionRange(start, start); } catch (_) {}
      }
    }
    const mapOrder = !runtime.preview && data.page === "order" && data.mode === "customer"
      ? (liveOrderState.orders || []).find((item) => item.id === data.selectedOrder)
      : null;
    const orderMapNode = mapOrder ? document.getElementById("order-map-" + mapOrder.id) : null;
    const campusMapNode = !runtime.preview && ["home", "explore"].includes(data.page)
      ? document.getElementById("campus-explore-map")
      : null;
    const mapNode = orderMapNode || campusMapNode;
    if (mapNode && window.UNIVERY_MAP && mapNode !== liveMapNode) {
      if (liveMapCleanup) liveMapCleanup();
      liveMapNode = mapNode;
      liveMapCleanup = null;
      const mount = orderMapNode
        ? window.UNIVERY_MAP.mountOrderMap(mapNode.id, mapOrder)
        : window.UNIVERY_MAP.mountCampusMap(mapNode.id, liveCatalog.businesses, runtime.campusLabel);
      void mount.then((cleanup) => {
        if (liveMapNode === mapNode) liveMapCleanup = cleanup;
        else if (typeof cleanup === "function") cleanup();
      }).catch((error) => {
        console.error("[campus-map] Map initialization failed", {
          name: error?.name || "Error",
          message: error && typeof error.message === "string" ? error.message : String(error),
          code: error?.code || null,
          status: error?.status || null
        });
        const summary = document.getElementById(mapNode.id + "-summary");
        // A Leaflet setup exception must not leave the customer with an empty map.
        // Replace the failed map instance with the MapLibre compatibility renderer.
        if (mapNode.isConnected) {
          if (window.UNIVERY_MAP?.mountCampusMapFallback) {
            void window.UNIVERY_MAP.mountCampusMapFallback(mapNode.id, liveCatalog.businesses || [])
              .catch((fallbackError) => {
                console.error("[campus-map] Compatibility map failed", {
                  name: fallbackError?.name || "Error",
                  code: fallbackError?.code || null
                });
                if (summary) summary.textContent = "The campus map couldn't load. Please refresh and try again.";
              });
          } else if (summary) {
            summary.textContent = "The campus map couldn't load. Please refresh and try again.";
          }
        } else if (summary) {
          summary.textContent = "The map couldn't finish loading. Please refresh and try again.";
        }
      });
    } else if (!mapNode && liveMapNode) {
      if (liveMapCleanup) liveMapCleanup();
      liveMapCleanup = null;
      liveMapNode = null;
    }
    const supportRoot = document.getElementById("support-case-history");
    if (supportRoot && runtime.user?.id) window.UNIVERY_SUPPORT_UI?.mount(supportRoot, { ownerId: runtime.user.id, onViewOrders: () => { data.drawer=""; data.page="orders"; render(); } });
    else window.UNIVERY_SUPPORT_UI?.unmount();
    const supportDrawer = document.querySelector(".support-drawer");
    if (supportDrawer) supportDrawer.scrollTop = supportScroll;
    if (activeId?.startsWith("support-")) { const control=document.getElementById(activeId); control?.focus({preventScroll:true}); if (Number.isInteger(start) && control?.setSelectionRange) { try { control.setSelectionRange(start,start); } catch (_) {} } }
    document.body.classList.toggle("drawer-open", !!data.drawer);
    persist();
  }
  function searchFor(value) {
    resetCatalogPages();
    data.search = value;
    if (data.mode === "customer" && value.trim()) data.page = "explore";
    else if (data.mode === "customer" && !["home", "explore", "merchant"].includes(data.page)) data.page = "explore";
    render();
  }
  function chooseCategory(value) {
    resetCatalogPages();
    data.category = value;
    data.page = "explore";
    data.mode = "customer";
    data.search = "";
    render();
  }
  function clearSearch() { resetCatalogPages(); data.search = ""; data.category = "All"; render(); }
  function openMerchant(id) { if (data.activeMerchant !== id) customerBrowse.menu = 1; data.activeMerchant = id; data.storeSearch = ""; data.storeCategory = "All"; data.activeProduct = null; data.mode = "customer"; data.page = "merchant"; render(); }
  function openProduct(id) { data.activeProduct = id; data.mode = "customer"; data.page = "product"; render(); }
  function searchStore(value) { customerBrowse.menu = 1; data.storeSearch = value; render(); }
  function filterStore(value) { customerBrowse.menu = 1; data.storeCategory = value; render(); }
  function clearStoreFilters() { customerBrowse.menu = 1; data.storeSearch = ""; data.storeCategory = "All"; render(); }
  async function addToCart(id) {
    if (!runtime.preview) {
      const product = liveCatalog.products.find((item) => item.id === id);
      if (!product || !window.UNIVERY_CUSTOMER_COMMERCE?.addCartItem || !(runtime.roles || []).includes("customer")) {
        return showToast("This product cannot be added to your bag right now.");
      }
      try {
        await window.UNIVERY_CUSTOMER_COMMERCE.addCartItem({ userId: runtime.user?.id, businessId: product.businessId, productId: product.id });
        await refreshCustomerData(true);
        data.drawer = "cart";
        render();
      } catch (error) {
        showToast(safeCustomerError(error, "Could not add this product to your bag."));
      }
      return;
    }
    const p = productOf(id);
    if (!p) return;
    if (data.cart.length && productOf(data.cart[0].productId)?.merchant !== p.merchant) {
      showToast("Finish or clear your " + merchantName(productOf(data.cart[0].productId)?.merchant) + " order first.");
      return;
    }
    const row = data.cart.find((r) => r.productId === id);
    if (row) row.qty += 1;
    else data.cart.push({ productId: id, qty: 1, note: "" });
    data.drawer = "cart";
    render();
  }
  async function changeQty(id, amount, cartId) {
    if (!runtime.preview) {
      const cart = liveCartState.carts.find((item) => item.id === cartId);
      const item = cart?.items.find((row) => row.id === id);
      if (!item || !window.UNIVERY_CUSTOMER_COMMERCE?.setCartItemQuantity) return showToast("This bag item could not be found.");
      try {
        await window.UNIVERY_CUSTOMER_COMMERCE.setCartItemQuantity({ userId: runtime.user?.id, cartId, itemId: id, quantity: item.quantity + amount });
        await refreshCustomerData(true);
      } catch (error) {
        showToast(safeCustomerError(error, "Could not update this product quantity."));
      }
      return;
    }
    const row = data.cart.find((r) => r.productId === id);
    if (!row) return;
    row.qty += amount;
    if (row.qty <= 0) data.cart = data.cart.filter((r) => r.productId !== id);
    render();
  }
  function openCart() {
    data.drawer = "cart";
    render();
    if (!runtime.preview) void refreshCustomerData(true);
  }
  function closeDrawer() { data.drawer = ""; render(); }
  function openSecuritySettings() { data.drawer = "security"; render(); }
  async function changeAccountPassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get("password") || "");
    const confirmation = String(values.get("confirmPassword") || "");
    if (password.length < 8 || password.length > 72) return showToast("Use a password between 8 and 72 characters.");
    if (password !== confirmation) return showToast("The password confirmation does not match.");
    try {
      const client = window.UNIVERY_SUPABASE;
      if (!client) throw new Error("Account security is unavailable right now.");
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      form.reset();
      showToast("Password updated successfully.");
    } catch (error) { showToast(safeCustomerError(error, "Could not update your password.")); }
  }
  async function changeAccountEmail(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showToast("Enter a valid email address.");
    if (email === String(runtime.user?.email || "").toLowerCase()) return showToast("That is already your account email.");
    try {
      const client = window.UNIVERY_SUPABASE;
      if (!client) throw new Error("Account security is unavailable right now.");
      const { error } = await client.auth.updateUser({ email });
      if (error) throw error;
      form.reset();
      showToast("Check your inbox to confirm the new email address.");
    } catch (error) { showToast(safeCustomerError(error, "Could not update your email.")); }
  }
  async function signOutOtherSessions() {
    try {
      const client = window.UNIVERY_SUPABASE;
      if (!client) throw new Error("Account security is unavailable right now.");
      const { error } = await client.auth.signOut({ scope: "others" });
      if (error) throw error;
      showToast("Other sessions have been signed out.");
    } catch (error) { showToast(safeCustomerError(error, "Could not sign out other sessions.")); }
  }
  async function checkoutCart(cartId) {
    if (runtime.preview) return checkout();
    if (!(runtime.roles || []).includes("customer")) return showToast("Customer access is required to place an order.");
    const cart = liveCartState.carts.find((item) => item.id === cartId);
    if (!cart || !cart.items.length) return showToast("This store bag is empty.");
    if (!data.selectedAddress) { openAddresses(); return showToast("Add a delivery location before checkout."); }
    const store = liveCatalog.businesses.find((business) => business.id === cart.businessId);
    if (!store) return showToast("This store is no longer available.");
    if (pendingCheckouts.has(cartId)) return;
    if (liveCartState.status !== "ready" || liveCartState.quotes[cartId]?.eligible !== true) {
      return showToast("Wait for a delivery quote before checkout.");
    }
    const allProductsAvailable = cart.items.every((item) => liveCatalog.products.some((product) => product.id === item.productId && product.businessId === cart.businessId));
    if (!allProductsAvailable) return showToast("Remove unavailable products before checkout.");
    pendingCheckouts.add(cartId);
    let orderCreated = false;
    try {
      data.drawer = "";
      render();
      showToast("Creating your secure order…");
      const order = await window.UNIVERY_CUSTOMER_COMMERCE.createOrderFromCart({
        userId: runtime.user?.id,
        cartId: cart.id,
        addressId: data.selectedAddress
      });
      orderCreated = true;
      const { data: sessionData, error: sessionError } = await window.UNIVERY_SUPABASE.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token) throw new Error("Your sign-in session expired. Sign in again to continue.");
      const response = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + sessionData.session.access_token },
        body: JSON.stringify({ orderId: order.id })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.authorizationUrl) {
        throw new Error(result.error || "Your order was saved, but payment could not start. Continue payment from Orders.");
      }
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      if (orderCreated) {
        data.page = "orders";
        await refreshCustomerData(true);
        render();
      }
      showToast(safeCustomerError(error, orderCreated
        ? "Order saved. Continue payment from Orders."
        : "Could not start checkout. Please try again."));
    } finally {
      pendingCheckouts.delete(cartId);
    }
  }
  async function cancelPendingOrder(orderId) {
    if (!window.confirm("Cancel this unpaid order? Its reserved stock will be released.")) return;
    try {
      const { error } = await window.UNIVERY_SUPABASE.rpc("cancel_pending_order", { p_order_id: orderId });
      if (error) throw error;
      data.page = "orders";
      await refreshCustomerData(true);
      render();
      showToast("Unpaid order cancelled. Reserved stock has been released.");
    } catch (error) {
      showToast(safeCustomerError(error, "Could not cancel this order."));
    }
  }
  const pendingPaymentChecks = new Set();
  async function checkOrderPayment(orderId) {
    if (pendingPaymentChecks.has(orderId)) return;
    pendingPaymentChecks.add(orderId);
    const ownerId = runtime.user?.id;
    try {
      const { data: sessionData, error } = await window.UNIVERY_SUPABASE.auth.getSession();
      if (error || !sessionData?.session?.access_token) throw new Error("Sign in again to check payment.");
      const response = await fetch("/api/paystack/verify", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sessionData.session.access_token },
        body: JSON.stringify({ orderId }), signal: AbortSignal.timeout(25000)
      });
      const result = await response.json().catch(() => ({}));
      if (runtime.user?.id !== ownerId) return;
      await refreshCustomerData(true);
      render();
      showToast(safeCustomerError({message: result.message || result.error}, "Payment could not be checked. Contact support if debited before paying again."));
    } catch (error) {
      if (runtime.user?.id === ownerId) showToast(safeCustomerError(error, "Payment could not be checked. Refresh Orders before paying again."));
    } finally { pendingPaymentChecks.delete(orderId); }
  }
  async function payExistingOrder(orderId) {
    try {
      const { data: sessionData, error: sessionError } = await window.UNIVERY_SUPABASE.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token) throw new Error("Sign in again to continue.");
      const response = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + sessionData.session.access_token },
        body: JSON.stringify({ orderId })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.authorizationUrl) throw new Error(result.error || "Could not reopen secure checkout.");
      window.location.assign(result.authorizationUrl);
    } catch (error) { showToast(safeCustomerError(error, "Could not continue payment.")); }
  }
  async function showDeliveryCode(orderId) {
    try {
      const { data, error } = await window.UNIVERY_SUPABASE.rpc("customer_get_delivery_code", { p_order_id: orderId });
      if (error) throw error;
      if (!/^\d{6}$/.test(String(data || ""))) throw new Error("Delivery PIN is unavailable. Refresh and try again.");
      alert("Your delivery PIN: " + data + "\\nShare it only with your assigned rider at handoff.");
    } catch (error) { showToast(safeCustomerError(error, "Could not retrieve delivery PIN.")); }
  }
  async function confirmDelivery(orderId) {
    if (!confirm("Confirm that you personally received this order?")) return;
    try {
      const { error } = await window.UNIVERY_SUPABASE.rpc("customer_confirm_delivery", { p_order_id: orderId });
      if (error) throw error;
      await refreshCustomerData(true);
      showToast("Delivery confirmed. Thank you!");
    } catch (error) {
      showToast(safeCustomerError(error, "Could not confirm delivery. Please try again."));
    }
  }
  function openLiveOrder(orderId) {
    data.selectedOrder = orderId;
    data.page = "order";
    render();
  }
  async function verifyReturnedPayment() {
    const params = new URLSearchParams(window.location.search || "");
    const reference = params.get("payment_reference");
    const resultFlag = params.get("payment_result");
    if (!reference && !resultFlag) return;
    try { window.history.replaceState(null, "", window.location.pathname + window.location.hash); } catch (_) {}
    if (!reference) { showToast("Payment was not confirmed. Check Orders before trying again."); return; }
    try {
      const { data: sessionData, error: sessionError } = await window.UNIVERY_SUPABASE.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token) throw new Error("Sign in again to verify your payment.");
      const response = await fetch("/api/paystack/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + sessionData.session.access_token },
        body: JSON.stringify({ reference })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.status !== "paid") throw new Error(result.message || result.error || "Paystack has not confirmed this payment yet.");
      data.page = "orders";
      data.drawer = "";
      await refreshCustomerData(true);
      render();
      showToast("Payment confirmed. Check the order for fulfilment or refund updates.");
    } catch (error) {
      data.page = "orders";
      await refreshCustomerData(true);
      render();
      showToast(safeCustomerError(error, "Payment verification is still pending. Check Orders shortly."));
    }
  }
  function checkout() {
    if (!runtime.preview) return showToast("Choose a store checkout button to pay for that bag.");
    if (!data.cart.length) return showToast("Your bag is empty.");
    const address = byId(data.addresses, data.selectedAddress);
    if (!address) return showToast("Add a delivery address before checkout.");
    const method = document.getElementById("payment-method")?.value || "Card · demo checkout";
    const merchantId = productOf(data.cart[0].productId).merchant;
    const totals = cartTotals();
    const orderId = "UNI-" + String(data.orderCounter++).padStart(5, "0");
    const order = {
      id: orderId, merchantId, items: data.cart.map((r) => Object.assign({}, r)), status: "PLACED",
      subtotal: totals.subtotal, deliveryFee: totals.delivery, serviceFee: totals.service, total: totals.total,
      paymentMethod: method, paymentStatus: "DEMO_PAID", addressLabel: address.label, addressDetail: address.detail, phone: address.phone,
      createdAt: now(), deliveryCode: window.UniveryDomain.generateCode(),
      deliveryExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), pickupCode: "",
      pickupUsed: false, deliveryUsed: false, riderId: null, referralCode: null,
      history: [{ status: "PLACED", at: now(), actor: "customer-demo" }]
    };
    data.orders.push(order);
    data.cart = [];
    data.selectedOrder = orderId;
    data.drawer = "";
    data.page = "order";
    data.notifications.unshift({ icon: "receipt", title: "Order placed", body: orderId + " is with " + merchantName(merchantId) + ".", at: now() });
    persist();
    render();
  }
  function moveOrder(order, next, actor) {
    try {
      window.UniveryDomain.transition(order, next, actor, now());
    } catch (_) {
      return false;
    }
    notifyOrderTransition(order, order.history[order.history.length - 1]);
    return true;
  }
  function notifyOrderTransition(order, record) {
    const status = record.status;
    data.notifications.unshift({ icon: status.includes("RIDER") ? "bike" : "receipt", title: statusLabel(status), body: order.id + " · " + merchantName(order.merchantId), at: record.at });
  }
  function notifyNewOrderHistory(order, previousLength) {
    order.history.slice(previousLength).forEach((record) => notifyOrderTransition(order, record));
  }
  function advanceMerchant(id, next) {
    if (!runtime.preview) return showToast("Merchant order controls are not connected yet.");
    const order = byId(data.orders, id);
    if (!order || !["PLACED", "MERCHANT_ACCEPTED", "PREPARING"].includes(order.status)) return showToast("This order can’t be updated from its current status.");
    if (!moveOrder(order, next, "merchant-demo")) return showToast("That order update isn’t allowed.");
    persist();
    render();
  }
  function assignRider(id) {
    if (!runtime.preview) return showToast("Rider assignment is not connected yet.");
    let order;
    try {
      order = window.UniveryDomain.assignRider(data.orders, id, "demo-rider", Date.now(), window.UniveryDomain.generateCode(), Date.now() + 8 * 60 * 1000);
    } catch (error) {
      return showToast(safeCustomerError(error));
    }
    notifyOrderTransition(order, order.history[order.history.length - 1]);
    persist();
    render();
  }
  function verifyPickup(id) {
    if (!runtime.preview) return showToast("Pickup verification is not connected yet.");
    const order = byId(data.orders, id);
    const input = document.getElementById("pickup-" + id);
    const historyLength = order?.history.length || 0;
    try {
      window.UniveryDomain.verifyPickup(order, { riderId: "demo-rider", code: input?.value, at: Date.now() });
    } catch (error) {
      return showToast(safeCustomerError(error));
    }
    notifyNewOrderHistory(order, historyLength);
    persist();
    render();
  }
  function verifyDelivery(id) {
    if (!runtime.preview) return showToast("Delivery verification is not connected yet.");
    const order = byId(data.orders, id);
    const input = document.getElementById("delivery-" + id);
    const historyLength = order?.history.length || 0;
    try {
      window.UniveryDomain.verifyDelivery(order, { riderId: "demo-rider", code: input?.value, at: Date.now() });
    } catch (error) {
      return showToast(safeCustomerError(error));
    }
    notifyNewOrderHistory(order, historyLength);
    persist();
    render();
  }
  function openOrder(id) {
    data.selectedOrder = id;
    data.mode = "customer";
    data.page = "order";
    render();
  }
  function toggleCampus() { showToast(runtime.preview ? "UNIPORT · Choba is the only campus in this local preview." : "Campus changes are limited to validated account updates in this release."); }
  function addAddress() {
    if (!runtime.preview) return openAddresses();
    const label = window.prompt("Give this delivery point a name", "Hostel");
    if (!label) return;
    const detail = window.prompt("Add a campus location, hostel and room", "Choba campus · Hostel C, Room 214");
    if (!detail) return;
    const phone = window.prompt("Phone number for this delivery", "080 0000 0000") || "";
    const address = { id: "a" + Date.now(), label: label.trim(), detail: detail.trim(), phone: phone.trim() };
    data.addresses.push(address);
    data.selectedAddress = address.id;
    showToast("Delivery point saved.");
  }
  function openAddresses() {
    if (runtime.preview) return addAddress();
    data.drawer = "addresses";
    render();
    void refreshCustomerData(true);
  }
  function editAddress(id) {
    if (!liveAddressState.addresses.some((item) => item.id === id)) return showToast("This delivery location could not be found.");
    editingAddressId = id;
    render();
  }
  function cancelAddressEdit() {
    editingAddressId = null;
    render();
  }
  function selectAddress(id) {
    if (runtime.preview) return;
    const address = liveAddressState.addresses.find((item) => item.id === id);
    if (!address) return showToast("Choose a saved location from your account.");
    data.selectedAddress = address.id;
    liveCartState = { ...liveCartState, quotes: {} };
    persist();
    void refreshCustomerData(true);
  }
  async function saveAddress(event) {
    if (runtime.preview) return;
    event?.preventDefault();
    const form = event?.currentTarget;
    const formData = form ? new FormData(form) : null;
    if (!formData || !window.UNIVERY_CUSTOMER_COMMERCE?.addAddress) return showToast("Address saving is unavailable right now.");
    const userId = runtime.user?.id;
    const campusId = runtime.profile?.campus_id;
    liveAddressState = { ...liveAddressState, status: "saving", error: "" };
    render();
    try {
      const addressPayload = {
        userId,
        campusId,
        label: formData.get("label"),
        addressLine1: formData.get("addressLine1"),
        addressLine2: formData.get("addressLine2"),
        deliveryInstructions: formData.get("deliveryInstructions")
      };
      if (!navigator.geolocation) throw new Error("This browser cannot capture a delivery pin. Use a location-enabled browser.");
      const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
      const accuracy = Number(position.coords.accuracy || 0);
      if (!Number.isFinite(accuracy) || accuracy > 100) throw new Error("GPS accuracy is currently " + Math.round(accuracy) + " m. We need 100 m or better. Move outdoors and capture the pin again.");
      addressPayload.latitude = Number(position.coords.latitude);
      addressPayload.longitude = Number(position.coords.longitude);
      addressPayload.locationAccuracyM = accuracy;
      addressPayload.locationCapturedAt = new Date().toISOString();
      const address = editingAddressId
        ? await window.UNIVERY_CUSTOMER_COMMERCE.updateAddress({ ...addressPayload, addressId: editingAddressId })
        : await window.UNIVERY_CUSTOMER_COMMERCE.addAddress(addressPayload);
      editingAddressId = null;
      data.selectedAddress = address.id;
      await refreshCustomerData(true);
      persist();
      render();
      showToast("Delivery location saved to your account.");
    } catch (error) {
      liveAddressState = { ...liveAddressState, status: "error", error: safeCustomerError(error, "Could not save this delivery location.") };
      render();
    }
  }
  async function removeAddress(id) {
    const campusId = runtime.profile?.campus_id;
    const address = liveAddressState.addresses.find((item) => item.id === id);
    if (!address || !window.UNIVERY_CUSTOMER_COMMERCE?.deleteAddress) return showToast("This delivery location could not be found.");
    try {
      await window.UNIVERY_CUSTOMER_COMMERCE.deleteAddress({ userId: runtime.user?.id, campusId, addressId: id });
      if (data.selectedAddress === id) data.selectedAddress = null;
      await refreshCustomerData(true);
      showToast("Delivery location removed.");
    } catch (error) {
      showToast(safeCustomerError(error, "Could not remove this delivery location."));
    }
  }
  function toggleService(key, enabled) {
    const service = data.services.find((s) => s.key === key);
    if (service) service.enabled = enabled;
    persist();
    render();
  }
  async function refreshNotifications(force = false) {
    if (runtime.preview || !window.UNIVERY_NOTIFICATIONS) return;
    if (!force && liveNotificationsState.status !== "idle") return;
    const userId = runtime.user?.id;
    liveNotificationsState = { ...liveNotificationsState, status: "loading", error: "" };
    render();
    try {
      const notifications = await window.UNIVERY_NOTIFICATIONS.list({ limit: 50 });
      if (runtime.user?.id !== userId) return;
      liveNotificationsState = { status: "ready", notifications, error: "" };
    } catch (error) {
      liveNotificationsState = { status: "error", notifications: [], error: safeCustomerError(error, "Could not load activity.") };
    }
    render();
  }
  async function markNotificationRead(id) {
    try {
      await window.UNIVERY_NOTIFICATIONS.markRead(id);
      liveNotificationsState.notifications = liveNotificationsState.notifications.map(item => item.id === id ? { ...item, read_at: new Date().toISOString() } : item);
      render();
    } catch (error) { showToast(safeCustomerError(error, "Could not mark this update as read.")); }
  }
  async function clearNotifications() {
    if (runtime.preview) { data.notifications = []; persist(); render(); return; }
    try {
      await window.UNIVERY_NOTIFICATIONS.markAllRead();
      liveNotificationsState.notifications = liveNotificationsState.notifications.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() }));
      render();
    } catch (error) { showToast(safeCustomerError(error, "Could not mark activity as read.")); }
  }
  async function stopNotificationRealtime() {
    if (notificationRefreshTimer !== null) window.clearTimeout(notificationRefreshTimer);
    notificationRefreshTimer = null;
    if (notificationChannel && window.UNIVERY_SUPABASE) await window.UNIVERY_SUPABASE.removeChannel(notificationChannel);
    notificationChannel = null;
    notificationChannelUser = null;
  }
  async function syncNotificationRealtime() {
    const userId = runtime.user?.id;
    if (runtime.preview || !userId || !window.UNIVERY_NOTIFICATIONS) { await stopNotificationRealtime(); return; }
    if (notificationChannel && notificationChannelUser === userId) return;
    await stopNotificationRealtime();
    notificationChannelUser = userId;
    notificationChannel = await window.UNIVERY_NOTIFICATIONS.subscribe(() => {
      if (notificationRefreshTimer !== null) window.clearTimeout(notificationRefreshTimer);
      notificationRefreshTimer = window.setTimeout(() => {
        notificationRefreshTimer = null;
        if (runtime.user?.id === userId) void refreshNotifications(true);
      }, 250);
    });
  }
  let supportDraftRequestId = null;
  let supportSubmitting = false;
  let supportDraft = {contact:"",topic:"Missing or incorrect item",message:""};
  function updateSupportDraft(event) {
    if (supportSubmitting) return;
    const key=event.target.name;
    if (["contact","topic","message"].includes(key)) { supportDraft[key]=event.target.value; supportDraftRequestId=null; }
  }
  function openSupportCase(ticketId) {
    if (data.mode !== "customer" && window.UNIVERY_OPEN_SUPPORT_HISTORY) return window.UNIVERY_OPEN_SUPPORT_HISTORY(ticketId);
    openSupport();
    window.UNIVERY_SUPPORT_UI?.select(ticketId);
  }
  function openSupport(orderId) {
    supportDraftRequestId = null;
    data.supportOrder = orderId || null;
    data.drawer = "support";
    render();
  }
  async function submitSupport(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    if (!runtime.preview) {
      const client = window.UNIVERY_SUPABASE;
      if (!client || !runtime.user?.id || !(runtime.roles || []).includes("customer")) return showToast("Sign in with an approved customer account to contact support.");
      if (supportSubmitting) return;
      supportSubmitting = true;
      form.querySelectorAll("input,select,textarea,button").forEach(control => control.disabled=true);
      const requestOwner = runtime.user.id;
      try {
        const topic = String(fd.get("topic") || "general").trim();
        const category = topic.toLowerCase().includes("payment") ? "payment" : topic.toLowerCase().includes("delivery") ? "delivery" : "general";
        const message = String(fd.get("message") || "").trim() + (fd.get("contact") ? "\nContact: " + String(fd.get("contact")).trim() : "");
        const submit = form.querySelector('button[type="submit"],button:last-child');
        if (submit) { submit.disabled = true; submit.textContent = "Sending…"; }
        supportDraftRequestId ||= window.UNIVERY_SUPPORT.newRequest();
        const ticketId = await window.UNIVERY_SUPPORT.submit({
          orderId: data.supportOrder || null, category, subject: topic, message, requestId: supportDraftRequestId
        });
        if (runtime.user?.id !== requestOwner) return;
        supportDraftRequestId = null;
        supportDraft={contact:"",topic:"Missing or incorrect item",message:""};
        window.UNIVERY_SUPPORT_UI?.select(ticketId);
        data.drawer = "support";
        data.notifications.unshift({ icon: "help", title: "Support request received", body: "Ticket " + ticketId + " has been sent to UNIVERY support.", at: now() });
        persist();
        render();
        return showToast("Your support case is saved. Replies and status updates will stay here.");
      } catch (error) {
        return showToast(safeCustomerError(error, "We could not send your support request."));
      } finally {
        supportSubmitting = false;
        document.querySelectorAll(".support-drawer .support-form input,.support-drawer .support-form select,.support-drawer .support-form textarea,.support-drawer .support-form button").forEach(control=>control.disabled=false);
        const submit = form.querySelector('button[type="submit"],button:last-child');
        if (submit) { submit.disabled = false; submit.textContent = "Send support request"; }
      }
    }
    const ticket = { id: "SUP-" + Date.now().toString().slice(-6), topic: fd.get("topic"), contact: fd.get("contact"), message: fd.get("message"), order: data.supportOrder || null, at: now() };
    const tickets = JSON.parse(localStorage.getItem("univery.support.v1") || "[]");
    tickets.push(ticket);
    localStorage.setItem("univery.support.v1", JSON.stringify(tickets));
    data.drawer = "";
    data.notifications.unshift({ icon: "help", title: "Support request sent", body: "Request " + ticket.id + " is saved on this device.", at: now() });
    persist();
    render();
  }
  async function copyReferral(role = "customer") {
    if (!["customer", "merchant", "rider"].includes(role)) return showToast("Choose a valid invite type.");
    const code = runtime.preview ? data.ambassadorCode : ambassadorState.dashboard?.code;
    if (!code) return showToast("Your referral code is not ready yet.");
    const text = runtime.preview ? location.origin + "/register?ref=" + encodeURIComponent(code) + "&role=" + role : window.UNIVERY_REFERRALS.invitationUrl(code, role);
    try { await navigator.clipboard.writeText(text); showToast((role[0].toUpperCase() + role.slice(1)) + " invite link copied."); }
    catch (_) { showToast("Your referral code is " + code); }
  }
  function toggleStore() { if (window.Partner?.toggleStore) return window.Partner.toggleStore(); showToast("Open the merchant workspace to manage your storefront."); }
  async function applyForRole(role) {
    if (runtime.preview || !window.Partner) { showToast("Partner application needs a connected account."); return; }
    window.Partner.applicationForm(role);
  }
  async function writeRiderLocation(position) {
    const client = window.UNIVERY_SUPABASE;
    const userId = runtime.user?.id;
    if (!client || !userId || !(runtime.roles || []).includes("rider")) throw new Error("Approved rider access is required.");
    const payload = window.UNIVERY_BUILD_RIDER_LOCATION(position, {userId});
    const { error } = await client.from("rider_live_locations").upsert(payload, { onConflict: "user_id" });
    if (error) throw error;
  }
  async function markRiderLocationOffline(userId = runtime.user?.id) {
    if (!userId || !window.UNIVERY_SUPABASE || !(runtime.roles || []).includes("rider")) return;
    await window.UNIVERY_SUPABASE.from("rider_live_locations").update({availability:"offline"}).eq("user_id", userId);
  }
  function toggleRiderLocationSharing() {
    if (riderLocationSharing) {
      riderLocationGeneration++;
      if (riderLocationWatchId !== null) navigator.geolocation.clearWatch(riderLocationWatchId);
      riderLocationWatchId = null;
      riderLocationSharing = false;
      void markRiderLocationOffline().catch(() => {});
      showToast("Live location sharing stopped."); window.Partner?.refresh?.();
      return;
    }
    if (!(runtime.roles || []).includes("rider") || !navigator.geolocation || !window.UNIVERY_SUPABASE) {
      showToast("Live location sharing is not available on this device.");
      return;
    }
    riderLocationSharing = true;
    const generation = ++riderLocationGeneration;
    const watchOwner = runtime.user?.id;
    riderLocationWatchId = navigator.geolocation.watchPosition(
      (position) => { if (generation !== riderLocationGeneration || !riderLocationSharing || runtime.user?.id !== watchOwner) return; void writeRiderLocation(position).catch((error) => showToast(safeCustomerError(error, "Could not update your location."))); },
      (error) => {
        if (generation !== riderLocationGeneration || runtime.user?.id !== watchOwner) return;
        riderLocationGeneration++;
        if (riderLocationWatchId !== null) navigator.geolocation.clearWatch(riderLocationWatchId);
        riderLocationWatchId = null;
        riderLocationSharing = false;
        void markRiderLocationOffline(watchOwner).catch(() => {});
        showToast(error?.code === 1 ? "Location permission was lost. Sharing stopped; enable permission and restart when ready." : "GPS updates stopped. Check your connection and location permission before restarting."); window.Partner?.refresh?.();
      },
      { enableHighAccuracy: true, maximumAge: 12000, timeout: 20000 }
    );
    showToast("Location sharing requested. Keep this screen open while on duty.");
  }
  window.addEventListener("pagehide", () => {
    riderLocationGeneration++;
    if (riderLocationWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(riderLocationWatchId);
    riderLocationWatchId = null;
    riderLocationSharing = false;
  });
  async function signOut() {
    if (!window.UNIVERY_SIGN_OUT) { showToast("Sign out is unavailable right now."); return; }
    try {
      riderLocationGeneration++;
      void markRiderLocationOffline().catch(() => {});
      if (riderLocationWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(riderLocationWatchId);
      riderLocationWatchId = null;
      riderLocationSharing = false;
      stopCustomerOrderRealtime();
      if (chatState.channel && window.UNIVERY_SUPABASE) { await window.UNIVERY_SUPABASE.removeChannel(chatState.channel); chatState.channel = null; }
      window.UNIVERY_PARTNER_WORKSPACE?.stopRealtime?.();
      void stopNotificationRealtime();
      if (window.UNIVERY_PUSH?.unsubscribe) await window.UNIVERY_PUSH.unsubscribe().catch(() => {});
      await window.UNIVERY_SIGN_OUT();
    }
    catch (error) { showToast(safeCustomerError(error, "Could not sign out. Please try again.")); }
  }
  function setIdentity(nextRuntime) {
    if (runtime.user?.id !== nextRuntime.user?.id) { window.location.reload(); return; }
    if (runtime.user?.id !== nextRuntime.user?.id) { window.UNIVERY_SUPPORT_UI?.unmount({clear:true}); supportDraftRequestId=null; supportSubmitting=false; }
    runtime = nextRuntime;
    syncCustomerOrderRealtime();
    void syncNotificationRealtime();
    if (!availableModes().includes(data.mode)) data.mode = defaultMode();
    data.campus = runtime.campusLabel || data.campus;
    render();
    void refreshLiveCatalog();
    void refreshFavorites(true);
    void refreshPushStatus();
    if (window.UNIVERY_PARTNER_WORKSPACE) void window.UNIVERY_PARTNER_WORKSPACE.refresh();
  }

  function openTechSkillForm() {
    const dialog = document.getElementById("tech-skill-dialog");
    if (!dialog) return showToast("The learning form is unavailable right now.");
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  function closeTechSkillForm() {
    const dialog = document.getElementById("tech-skill-dialog");
    if (dialog?.close) dialog.close();
    else dialog?.removeAttribute("open");
  }
  function sendTechSkillRequest(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") || "").trim();
    const contact = String(values.get("contact") || "").trim();
    const skill = String(values.get("skill") || "").trim();
    const level = String(values.get("level") || "").trim();
    const goal = String(values.get("goal") || "").trim();
    if (!name || !contact || !skill || !level) return showToast("Please complete all required fields.");
    const clean = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim();
    const submittedAt = new Date().toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
    const message = [
      "📩 UNIVERY | TECH SKILL ENQUIRY",
      "━━━━━━━━━━━━━━━━━━━━",
      "",
      "👤 APPLICANT DETAILS",
      "Name: " + clean(name),
      "Preferred contact: " + clean(contact),
      "",
      "🎯 LEARNING PATH",
      "Skill: " + clean(skill),
      "Current level: " + clean(level),
      "",
      "🧭 LEARNING GOAL",
      clean(goal) || "Not specified",
      "",
      "🗂️ REQUEST DETAILS",
      "Source: Customer profile",
      "Received: " + submittedAt,
      "━━━━━━━━━━━━━━━━━━━━",
      "UNIVERY team: Please follow up with the applicant."
    ].join("\n");
    const url = "https://wa.me/2347077812780?text=" + encodeURIComponent(message);
    window.open(url, "_blank", "noopener,noreferrer");
    closeTechSkillForm();
    form.reset();
    showToast("WhatsApp opened. Tap Send to submit your learning request.");
  }
  window.App = {
    openTechSkillForm, closeTechSkillForm, sendTechSkillRequest,
    installApp: async () => {
      const result = window.UNIVERY_INSTALL_APP ? await window.UNIVERY_INSTALL_APP() : { outcome: "unavailable" };
      if (result.outcome === "accepted" || result.outcome === "installed") return showToast("UNIVERY is ready on your device.");
      if (result.outcome === "dismissed") return showToast("Installation was cancelled. You can try again anytime.");
      if (result.outcome === "external_browser") return showToast("Opening UNIVERY in Chrome. Use Chrome's menu to install if the prompt does not appear.");
      if (result.outcome === "manual_instructions") return;
      if (result.outcome === "unavailable") return showToast("Open UNIVERY in your browser menu and choose Install app or Add to Home Screen.");
      return showToast("The install prompt could not be opened. Please try again.");
    },
    setMode, setPage, setTheme: (preference) => { applyThemePreference(preference); showToast("Appearance updated."); }, openAuth: (screen) => { if (typeof window.UNIVERY_OPEN_AUTH === "function") window.UNIVERY_OPEN_AUTH(screen); else showToast("Account access is temporarily unavailable."); }, startPreview: () => { runtime = { preview: true, roles: ["customer"], campusLabel: "University of Port Harcourt · Choba" }; accountStorageKey = STORAGE_KEY; data = initialData(); data.mode = "customer"; data.page = "home"; liveCatalog = { status: "idle", businesses: [], categories: [], products: [], error: "" }; render(); }, exitPreview: () => { window.location.reload(); }, searchFor, chooseCategory, clearSearch, openMerchant, openProduct, searchStore, filterStore, clearStoreFilters, addToCart, changeQty,
    openCart, closeDrawer, checkout, checkoutCart, payExistingOrder, checkOrderPayment, cancelPendingOrder, openLiveOrder, confirmDelivery, showDeliveryCode, changeCustomerPage, sortCustomerResults, toggleCampusMap, showToast, advanceMerchant, assignRider, verifyPickup, verifyDelivery,
    openOrder, reorderOrder, requestRefund, toggleCampus, addAddress, openAddresses, editAddress, cancelAddressEdit, selectAddress, saveAddress, removeAddress, refreshCustomerData, toggleService, clearNotifications, openSupport, openSupportCase, updateSupportDraft, submitSupport, openSecuritySettings, changeAccountPassword, changeAccountEmail, signOutOtherSessions,
    copyReferral, submitProductReview, refreshProductReviews: (id) => refreshProductReviews(id, true), refreshAmbassadorData: () => refreshAmbassadorData(true), refreshAmbassadorCampaigns: () => refreshAmbassadorCampaigns(true), toggleStore, applyForRole, signOut, setIdentity, openAdminConsole, exitAdminConsole, toggleRiderLocationSharing, isRiderLocationSharing: () => riderLocationSharing, refreshPartnerWorkspace: () => { if (data.mode === "merchant" || data.mode === "rider") render(); }, togglePushNotifications, refreshNotifications: () => refreshNotifications(true), refreshFavorites: () => refreshFavorites(true), refreshNotificationPreferences: () => refreshNotificationPreferences(true), updateNotificationPreference, saveQuietHours, toggleFavorite, markNotificationRead, openChat, backToChats, sendChatMessage, startMerchantChat, uploadProfilePhoto, filterChatList, setChatFilter, toggleChatEmoji, insertChatEmoji, refreshCatalog: refreshLiveCatalog
  };
  window.addEventListener("univery:leaflet-ready", () => {
    if (!liveMapNode || !liveMapNode.isConnected) return;
    if (liveMapCleanup) liveMapCleanup();
    liveMapCleanup = null;
    liveMapNode = null;
    render();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && data.drawer) { data.drawer = ""; render(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      const search = document.getElementById("global-search") || document.querySelector(".mobile-search input");
      if (search) { search.focus(); search.select(); }
    }
  });
  window.addEventListener("popstate", restoreNavigation);
  if (!runtime.preview && window.UNIVERY_PUSH?.onForeground) {
    void window.UNIVERY_PUSH.onForeground((payload) => {
      const title = String(payload?.notification?.title || payload?.data?.title || "UNIVERY update");
      const body = String(payload?.notification?.body || payload?.data?.body || "You have a new update.");
      if (runtime.preview) {
        data.notifications.unshift({ id: "push-" + Date.now(), title, body, at: new Date().toISOString(), icon: "bell" });
        if (data.notifications.length > 50) data.notifications.length = 50;
      } else {
        void refreshNotifications(true);
      }
      showToast(title);
      if (data.page === "activity") render();
    });
  }
  const params = new URLSearchParams(location.search);
  if (params.get("ref")) data.pendingReferral = params.get("ref");
  if (window.history?.replaceState) {
    const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    window.history.replaceState({ ...previous, univery: { mode: data.mode, page: data.page } }, "");
  }
  render();
  if (data.mode === "customer") window.scrollTo({ top: 0, behavior: "instant" });
  if (!runtime.preview) { syncCustomerOrderRealtime(); void syncNotificationRealtime(); void refreshNotifications(); void refreshLiveCatalog(); void refreshFavorites(); void verifyReturnedPayment(); }
})();
