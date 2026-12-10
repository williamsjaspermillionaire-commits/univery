const mountedLeafletMaps = new WeakMap();

export function normalizeCampusFallbackItems(places = [], businesses = []) {
  const publicPlaces = Array.isArray(places) ? places : [];
  const stores = Array.isArray(businesses) ? businesses : [];
  return [
    ...publicPlaces.map((place) => ({
      ...place,
      kind: "place",
      lat: Number(place.lat ?? place.latitude),
      lon: Number(place.lon ?? place.lng ?? place.longitude)
    })),
    ...stores.map((business) => ({
      ...business,
      kind: "business",
      name: business.name || "UNIVERY business",
      lat: Number(business.latitude ?? business.lat),
      lon: Number(business.longitude ?? business.lon ?? business.lng),
      businessId: business.id
    }))
  ].filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon)
    && item.lat >= CAMPUS_PLACE_BOUNDS.south && item.lat <= CAMPUS_PLACE_BOUNDS.north
    && item.lon >= CAMPUS_PLACE_BOUNDS.west && item.lon <= CAMPUS_PLACE_BOUNDS.east);
}

function renderEmbeddedMapFallbackPins(overlay, { businesses = [], places = [] } = {}) {
  if (!overlay) return;
  overlay.replaceChildren();
  const items = normalizeCampusFallbackItems(places, businesses);
  const cells = new Map();
  items.forEach((item) => {
    const x = (item.lon - CAMPUS_PLACE_BOUNDS.west) / (CAMPUS_PLACE_BOUNDS.east - CAMPUS_PLACE_BOUNDS.west);
    const y = (CAMPUS_PLACE_BOUNDS.north - item.lat) / (CAMPUS_PLACE_BOUNDS.north - CAMPUS_PLACE_BOUNDS.south);
    const key = Math.floor(x * 22) + ":" + Math.floor(y * 18) + ":" + item.kind;
    if (!cells.has(key)) cells.set(key, { x, y, items: [] });
    cells.get(key).items.push(item);
  });
  cells.forEach((cell) => {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "campus-map-marker" + (cell.items[0].kind === "business" ? " business" : "") + (cell.items.length > 1 ? " cluster" : "");
    pin.textContent = cell.items.length > 1 ? String(cell.items.length) : cell.items[0].kind === "business" ? "▣" : "•";
    pin.title = cell.items.length > 1 ? cell.items.length + " nearby mapped places" : String(cell.items[0].name);
    pin.setAttribute("aria-label", pin.title);
    Object.assign(pin.style, { position: "absolute", left: (cell.x * 100) + "%", top: (cell.y * 100) + "%", transform: "translate(-50%,-50%)", pointerEvents: "auto", cursor: "pointer" });
    pin.addEventListener("click", () => {
      const item = cell.items[0];
      if (cell.items.length === 1 && item.kind === "business") window.App?.openMerchant?.(item.businessId);
      else {
        const detail = document.createElement("div");
        detail.className = "univery-map-fallback-detail";
        Object.assign(detail.style, { position: "absolute", left: "8px", right: "8px", bottom: "8px", zIndex: "30", background: "#F7F7F2", color: "#151515", padding: "12px", borderRadius: "12px", maxHeight: "38%", overflow: "auto", pointerEvents: "auto", boxShadow: "0 4px 20px #0005" });
        const heading = document.createElement("strong");
        heading.textContent = cell.items.length > 1 ? cell.items.length + " nearby places" : String(item.name);
        const close = document.createElement("button");
        close.type = "button";
        close.textContent = "Close";
        close.style.float = "right";
        close.addEventListener("click", () => detail.remove());
        detail.append(heading, close);
        cell.items.slice(0, 30).forEach((entry) => {
          const row = document.createElement("p");
          row.textContent = entry.name;
          detail.append(row);
        });
        overlay.querySelector(".univery-map-fallback-detail")?.remove();
        overlay.append(detail);
      }
    });
    overlay.append(pin);
  });
}

function updateEmbeddedMapFallback(container, options = {}) {
  const overlay = container?.querySelector(".univery-map-fallback-overlay");
  if (!overlay) return false;
  renderEmbeddedMapFallbackPins(overlay, options);
  return true;
}

function mountEmbeddedMapFallback(container, { title = "Map around University of Port Harcourt, Choba", businesses = [], places = [] } = {}) {
  if (!container) return () => {};
  container.replaceChildren();
  const params = new URLSearchParams({ bbox: "6.86,4.85,6.99,4.96", layer: "mapnik", marker: "4.895,6.911" });
  const frame = document.createElement("iframe");
  frame.className = "univery-map-iframe-fallback";
  frame.title = title;
  frame.src = "https://www.openstreetmap.org/export/embed.html?" + params.toString();
  frame.loading = "eager";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.setAttribute("allowfullscreen", "");
  container.style.position = "relative";
  container.appendChild(frame);
  const overlay = document.createElement("div");
  overlay.className = "univery-map-fallback-overlay";
  Object.assign(overlay.style, { position: "absolute", inset: "0", zIndex: "1100", pointerEvents: "none" });
  container.appendChild(overlay);
  renderEmbeddedMapFallbackPins(overlay, { businesses, places });
  return () => { frame.remove(); overlay.remove(); };
}

function addUniveryBasemap(map, L, onStatus = () => {}, businesses = [], getPlaces = () => []) {
  let activeLayer = null;
  let fallbackStarted = false;
  let tileErrors = 0;

  const addOpenStreetMapFallback = () => {
    if (fallbackStarted) return;
    fallbackStarted = true;
    try {
      const previousLayer = activeLayer;
      let osmErrors = 0;
      activeLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
      }).addTo(map);
      activeLayer.on("tileerror", () => {
        osmErrors += 1;
        if (osmErrors < 3 || map.getContainer().querySelector(".univery-map-iframe-fallback")) return;
        mountEmbeddedMapFallback(map.getContainer(), { businesses, places: getPlaces() });
        onStatus("Showing the OpenStreetMap backup with mapped public-place pins.");
      });
      if (previousLayer && map.hasLayer(previousLayer)) map.removeLayer(previousLayer);
      onStatus("Using the OpenStreetMap backup.");
    } catch (error) {
      console.error("[map] OpenStreetMap fallback failed", error);
      onStatus("Map tiles could not be loaded. Check your internet connection and refresh.");
    }
  };

  try {
    activeLayer = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      maxZoom: 20,
      subdomains: "abcd",
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · © <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>',
      crossOrigin: true
    }).addTo(map);

    activeLayer.on("tileerror", () => {
      tileErrors += 1;
      if (tileErrors >= 3) addOpenStreetMapFallback();
    });
    return activeLayer;
  } catch (error) {
    console.warn("[map] Primary raster map failed; using OpenStreetMap", error);
    addOpenStreetMapFallback();
    return null;
  }
}

const GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const ROUTING_URL = "https://api.geoapify.com/v1/routing";
const PLACES_URL = "https://api.geoapify.com/v2/places";
const CAMPUS_PLACE_CATEGORY_GROUPS = Object.freeze([
  "education,accommodation,catering,public_transport,service,healthcare",
  "sport,administrative,religion,commercial,activity"
]);
export const CAMPUS_PLACE_BOUNDS = Object.freeze({ west: 6.86, south: 4.85, east: 6.99, north: 4.96 });
export function campusDirectoryErrorMessage(error) {
  if (error?.code === "PGRST205") {
    return "The campus place directory isn't available yet. Approved UNIVERY businesses will still be shown.";
  }
  if (error?.code === "42501" || [401, 403].includes(Number(error?.status))) {
    return "The campus place directory couldn't be accessed. Approved UNIVERY businesses will still be shown.";
  }
  return "The campus place directory couldn't be loaded right now. Approved UNIVERY businesses will still be shown.";
}
const CAMPUS_PLACE_FILTERS = Object.freeze({
  all: () => true,
  academic: (categories) => !categories.some((value) => value === "library" || value.startsWith("education.library"))
    && categories.some((value) => value === "university_building" || value.startsWith("education") || value.startsWith("activity.")),
  library: (categories) => categories.some((value) => value === "library" || value.startsWith("education.library")),
  accommodation: (categories) => categories.some((value) => value === "hostel_accommodation" || value.startsWith("accommodation")),
  food: (categories) => categories.some((value) => value === "food_vendor" || value.startsWith("catering")),
  groceries: (categories) => categories.some((value) => value === "grocery_supermarket"),
  shops: (categories) => categories.some((value) => value === "shops_essentials"),
  laundry: (categories) => categories.some((value) => value === "laundry"),
  transport: (categories) => categories.some((value) => value === "transport_junction" || value.startsWith("public_transport")),
  services: (categories) => categories.some((value) => value === "approved_service" || value === "laundry" || value.startsWith("service")),
  health: (categories) => categories.some((value) => value === "pharmacy_health" || value.startsWith("healthcare")),
  sports: (categories) => categories.some((value) => value === "sports" || value.startsWith("sport") || value.startsWith("activity.sport")),
  worship: (categories) => categories.some((value) => value === "worship" || value.startsWith("religion")),
  landmarks: (categories) => categories.some((value) => value === "public_landmark"),
  businesses: (categories, place) => place.kind === "business"
    || categories.some((value) => ["food_vendor", "grocery_supermarket", "shops_essentials", "laundry", "pharmacy_health"].includes(value) || value.startsWith("commercial"))
});

export function normalizeCampusPlaceFeature(feature) {
  const properties = feature?.properties || {};
  const coordinates = feature?.geometry?.coordinates || [];
  const lon = Number(properties.lon ?? coordinates[0]);
  const lat = Number(properties.lat ?? coordinates[1]);
  const name = String(properties.name || "").trim();
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const categories = Array.isArray(properties.categories) ? properties.categories.map(String) : [];
  const raw = properties.datasource?.raw || {};
  const osmType = ["node", "way", "relation"].includes(String(raw.osm_type)) ? String(raw.osm_type) : null;
  const osmId = raw.osm_id == null ? null : String(raw.osm_id);
  const sourceUrl = osmType && osmId ? "https://www.openstreetmap.org/" + osmType + "/" + encodeURIComponent(osmId) : "";
  return {
    id: String(properties.place_id || feature.id || [name, lat, lon].join("|")),
    kind: "place",
    name,
    categories,
    address: String(properties.formatted || properties.address_line2 || "").trim(),
    osmType,
    osmId,
    sourceUrl,
    sourceReferences: sourceUrl ? [{ source: "OpenStreetMap", url: sourceUrl }] : [],
    lat,
    lon
  };
}

export function campusPlaceMatches(item, category, search) {
  const acceptsCategory = CAMPUS_PLACE_FILTERS[category] || CAMPUS_PLACE_FILTERS.all;
  const query = String(search || "").trim().toLocaleLowerCase();
  return acceptsCategory(item.categories || [], item)
    && (!query || [item.name, item.address, ...(item.alternateNames || []), ...(item.categories || [])].join(" ").toLocaleLowerCase().includes(query));
}

export function campusMarkerGroupKind(items) {
  return items.length > 0 && items.every((item) => item.kind === "business") ? "business" : "place";
}

export function createMapService({ client, apiKey = "", fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  const key = String(apiKey || "").trim();
  const geocodeCache = new Map();
  const routeCache = new Map();
  let campusPlacesPromise = null;
  let osmCandidatesPromise = null;

  async function geocode(address, bias) {
    const query = String(address || "").trim();
    if (!query || !key) return null;
    const cacheKey = query.toLowerCase() + "|" + (bias ? bias.lon + "," + bias.lat : "");
    if (geocodeCache.has(cacheKey)) return geocodeCache.get(cacheKey);
    const params = new URLSearchParams({
      text: query,
      filter: "countrycode:ng",
      limit: "1",
      format: "json",
      apiKey: key
    });
    if (bias && Number.isFinite(bias.lat) && Number.isFinite(bias.lon)) {
      params.set("bias", "proximity:" + bias.lon + "," + bias.lat);
    }
    const response = await fetchImpl(GEOCODE_URL + "?" + params.toString());
    if (!response.ok) throw new Error("Could not locate this campus address.");
    const result = await response.json();
    const first = result?.results?.[0];
    const point = first && Number.isFinite(Number(first.lat)) && Number.isFinite(Number(first.lon))
      ? {
          lat: Number(first.lat),
          lon: Number(first.lon),
          confidence: Number(first.rank?.confidence || 0),
          formatted: String(first.formatted || query)
        }
      : null;
    geocodeCache.set(cacheKey, point);
    return point;
  }

  async function routeBetween(from, to, mode = "drive", details = "") {
    if (!from || !to || !key) return null;
    const cacheKey = [mode, from.lat, from.lon, to.lat, to.lon, details].join("|");
    if (routeCache.has(cacheKey)) return routeCache.get(cacheKey);
    const params = new URLSearchParams({
      waypoints: from.lat + "," + from.lon + "|" + to.lat + "," + to.lon,
      mode,
      format: "geojson",
      lang: "en",
      apiKey: key
    });
    if (details) params.set("details", details);
    const response = await fetchImpl(ROUTING_URL + "?" + params.toString());
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || "A road route could not be calculated.");
    }
    const result = await response.json();
    routeCache.set(cacheKey, result);
    return result;
  }

  async function loadCampusPlaces() {
    if (!client?.from) throw new Error("The verified campus location directory is unavailable.");
    if (!campusPlacesPromise) {
      campusPlacesPromise = (async () => {
        const data = [];
        for (let offset = 0; ; offset += 500) {
          const { data: page, error } = await client.from("campus_locations")
            .select("id,canonical_name,alternate_names,category,subcategory,latitude,longitude,address,locality,location_scope,source_references,delivery_zone_id")
            .eq("verification_status", "verified")
            .eq("is_active", true)
            .gte("latitude", CAMPUS_PLACE_BOUNDS.south)
            .lte("latitude", CAMPUS_PLACE_BOUNDS.north)
            .gte("longitude", CAMPUS_PLACE_BOUNDS.west)
            .lte("longitude", CAMPUS_PLACE_BOUNDS.east)
            .order("canonical_name")
            .range(offset, offset + 499);
          if (error) throw error;
          data.push(...(page || []));
          if (!page || page.length < 500) break;
        }
        return data.map((location) => ({
          id: String(location.id),
          kind: "place",
          name: String(location.canonical_name),
          alternateNames: Array.isArray(location.alternate_names) ? location.alternate_names : [],
          categories: [location.category, location.subcategory].filter(Boolean).map(String),
          address: [location.address, location.locality].filter(Boolean).join(", "),
          sourceReferences: Array.isArray(location.source_references) ? location.source_references : [],
          deliveryZoneId: location.delivery_zone_id || null,
          locality: String(location.locality || ""),
          scope: String(location.location_scope || ""),
          lat: Number(location.latitude),
          lon: Number(location.longitude)
        })).filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lon)
          && place.lat >= CAMPUS_PLACE_BOUNDS.south && place.lat <= CAMPUS_PLACE_BOUNDS.north
          && place.lon >= CAMPUS_PLACE_BOUNDS.west && place.lon <= CAMPUS_PLACE_BOUNDS.east)
          .sort((a, b) => a.name.localeCompare(b.name));
      })().catch((error) => {
        campusPlacesPromise = null;
        throw error;
      });
    }
    return campusPlacesPromise;
  }

  async function loadOpenStreetMapCandidates() {
    if (!key) throw new Error("Location research is temporarily unavailable.");
    if (!osmCandidatesPromise) {
      const filter = "rect:" + [CAMPUS_PLACE_BOUNDS.west, CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.east, CAMPUS_PLACE_BOUNDS.north].join(",");
      osmCandidatesPromise = Promise.all(CAMPUS_PLACE_CATEGORY_GROUPS.map(async (categories) => {
        const params = new URLSearchParams({ categories, filter, limit: "500", lang: "en", apiKey: key });
        const response = await fetchImpl(PLACES_URL + "?" + params.toString());
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Location research is temporarily unavailable.");
        return result.features || [];
      })).then((groups) => {
        const seen = new Set();
        return groups.flat().map(normalizeCampusPlaceFeature).filter((place) => {
          if (!place) return false;
          const identities = [place.id];
          if (place.osmType && place.osmId) identities.push(place.osmType + "/" + place.osmId);
          if (identities.some((identity) => seen.has(identity))
            || place.lat < CAMPUS_PLACE_BOUNDS.south || place.lat > CAMPUS_PLACE_BOUNDS.north
            || place.lon < CAMPUS_PLACE_BOUNDS.west || place.lon > CAMPUS_PLACE_BOUNDS.east) return false;
          identities.forEach((identity) => seen.add(identity));
          return true;
        }).sort((a, b) => a.name.localeCompare(b.name));
      }).catch((error) => {
        osmCandidatesPromise = null;
        throw error;
      });
    }
    return osmCandidatesPromise;
  }

  async function loadActiveDeliveryZones() {
    if (!client?.from) throw new Error("The verified campus location directory is unavailable.");
    const { data, error } = await client.from("campus_delivery_zones")
      .select("id,name,locality,boundary_geojson")
      .eq("status", "active")
      .order("name");
    if (error) throw error;
    return data || [];
  }

  async function mountCampusMap(containerId, businesses = [], campusLabel = "University of Port Harcourt, Choba") {
    const node = document.getElementById(containerId);
    if (!node) return () => {};
    const summary = document.getElementById(containerId + "-summary");
    const resultList = document.getElementById("campus-place-results");
    if (!window.L) {
      if (summary) summary.textContent = "Loading verified public-place pins…";
      try {
        const places = await loadCampusPlaces();
        if (summary) summary.textContent = places.length + " verified public places shown in compatibility mode.";
        return mountEmbeddedMapFallback(node, { title: "Campus map for UNIPORT Choba", businesses, places });
      } catch (error) {
        if (summary) summary.textContent = campusDirectoryErrorMessage(error);
        return mountEmbeddedMapFallback(node, { title: "Campus map for UNIPORT Choba", businesses });
      }
    }
    const L = window.L;
    const previousCleanup = mountedLeafletMaps.get(node);
    if (typeof previousCleanup === "function") previousCleanup();
    if (!node.isConnected) return () => {};
    const map = L.map(node, { scrollWheelZoom: false, tap: true, maxBoundsViscosity: 1 });
    let active = true;
    let cleaned = false;
    let activeCategory = "all";
    let searchQuery = "";
    let markers = [];
    let mapLayers = L.layerGroup().addTo(map);
    const userLocationLayer = L.layerGroup().addTo(map);
    const deliveryZoneLayer = L.layerGroup().addTo(map);
    let campusRouteLayer = null;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      active = false;
      map.off("zoomend", refreshMarkers);
      map.remove();
      if (mountedLeafletMaps.get(node) === cleanup) mountedLeafletMaps.delete(node);
    };
    mountedLeafletMaps.set(node, cleanup);
    window.requestAnimationFrame(() => {
      if (active && node.isConnected) map.invalidateSize({ pan: false });
    });
    addUniveryBasemap(map, L, setSummary, businesses, () => allItems.filter((item) => item.kind === "place"));
    const areaBounds = L.latLngBounds(
      [CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.west],
      [CAMPUS_PLACE_BOUNDS.north, CAMPUS_PLACE_BOUNDS.east]
    );
    map.setMaxBounds(areaBounds);
    map.setMaxBoundsViscosity(1);
    map.fitBounds(areaBounds, { padding: [12, 12] });
    map.setMinZoom(map.getZoom());
    // Keep users inside the Choba launch corridor while allowing closer zoom.

    const allItems = [];
    function filteredItems() {
      return allItems.filter((item) => campusPlaceMatches(item, activeCategory, searchQuery));
    }
    function setSummary(text) {
      if (summary) summary.textContent = text;
    }
    function googleMapsDirectionsLink(item) {
      const link = document.createElement("a");
      const params = new URLSearchParams({
        api: "1",
        destination: item.lat + "," + item.lon,
        travelmode: "walking"
      });
      link.href = "https://www.google.com/maps/dir/?" + params.toString();
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "live-place-directions live-place-google-directions";
      link.textContent = "Google Maps";
      link.setAttribute("aria-label", "Open walking directions to " + item.name + " in Google Maps");
      return link;
    }
    function locateUser() {
      if (!window.navigator.geolocation) {
        setSummary("Location services aren't available in this browser.");
        return;
      }
      setSummary("Finding your location…");
      window.navigator.geolocation.getCurrentPosition((position) => {
        if (!active) return;
        const point = { lat: position.coords.latitude, lon: position.coords.longitude };
        if (point.lat < CAMPUS_PLACE_BOUNDS.south || point.lat > CAMPUS_PLACE_BOUNDS.north
          || point.lon < CAMPUS_PLACE_BOUNDS.west || point.lon > CAMPUS_PLACE_BOUNDS.east) {
          setSummary("Your location is outside the visible Choba map area.");
          return;
        }
        userLocationLayer.clearLayers();
        L.circleMarker([point.lat, point.lon], {
          radius: 9,
          color: "#FFFFFF",
          weight: 3,
          fillColor: "#2675D8",
          fillOpacity: 1
        }).addTo(userLocationLayer).bindTooltip("Your location");
        map.setView([point.lat, point.lon], 16, { animate: false });
        setSummary("Your location is shown on this device.");
      }, (error) => {
        if (!active) return;
        setSummary(error.code === 1
          ? "Allow location access to center the map on you."
          : "Your location couldn't be found. Please try again.");
      }, { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 });
    }
    function focusItem(item) {
      map.setView([item.lat, item.lon], Math.max(map.getZoom(), 16), { animate: false });
      const marker = markers.find((entry) => entry.item === item);
      if (marker) marker.marker.openPopup();
    }
    async function showDirections(item) {
      if (!window.navigator.geolocation) {
        setSummary("Location services aren't available in this browser.");
        return;
      }
      setSummary("Getting your location for walking directions…");
      try {
        const position = await new Promise((resolve, reject) => {
          window.navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            maximumAge: 60000,
            timeout: 15000
          });
        });
        if (!active) return;
        const origin = { lat: position.coords.latitude, lon: position.coords.longitude };
        const route = await routeBetween(origin, { lat: item.lat, lon: item.lon }, "walk", "instruction_details");
        if (!active) return;
        const feature = route?.features?.[0];
        if (!feature) {
          setSummary("A walking route to this place isn't available right now.");
          return;
        }
        if (campusRouteLayer) map.removeLayer(campusRouteLayer);
        userLocationLayer.clearLayers();
        L.circleMarker([origin.lat, origin.lon], {
          radius: 8, color: "#FFFFFF", weight: 3, fillColor: "#2675D8", fillOpacity: 1
        }).addTo(userLocationLayer).bindTooltip("Your starting location");
        campusRouteLayer = L.geoJSON(route, {
          style: { color: "#8DBD19", weight: 5, opacity: 0.95 }
        }).addTo(map);
        map.fitBounds(campusRouteLayer.getBounds().pad(0.18), { maxZoom: 17 });
        const properties = feature.properties || {};
        const km = Number(properties.distance || 0) / 1000;
        const minutes = Math.max(1, Math.ceil(Number(properties.time || 0) / 60));
        const panel = document.createElement("section");
        panel.className = "univery-directions-card";
        const heading = document.createElement("strong");
        heading.className = "univery-directions-title";
        heading.textContent = "Walking directions";
        const destination = document.createElement("div");
        destination.className = "univery-directions-destination";
        destination.textContent = "To " + item.name;
        const summaryLine = document.createElement("p");
        summaryLine.className = "univery-directions-summary";
        summaryLine.textContent = (km > 0 ? km.toFixed(1) + " km" : "Route ready") + " · about " + minutes + " min";
        const originLine = document.createElement("small");
        originLine.className = "univery-directions-origin";
        originLine.textContent = "Starting from your current location";
        const stepsTitle = document.createElement("strong");
        stepsTitle.className = "univery-directions-steps-title";
        stepsTitle.textContent = "Route steps";
        const stepsList = document.createElement("ol");
        stepsList.className = "univery-directions-steps";
        const steps = (properties.legs || []).flatMap((leg) => leg.steps || [])
          .map((step) => typeof step.instruction === "string" ? step.instruction : step.instruction?.text)
          .filter((instruction) => typeof instruction === "string" && instruction.trim());
        (steps.length ? steps : ["Follow the highlighted walking route to " + item.name + "."]).forEach((instruction) => {
          const step = document.createElement("li");
          step.textContent = instruction;
          stepsList.append(step);
        });
        const googleLink = document.createElement("a");
        const googleParams = new URLSearchParams({
          api: "1",
          origin: origin.lat + "," + origin.lon,
          destination: item.lat + "," + item.lon,
          travelmode: "walking"
        });
        googleLink.href = "https://www.google.com/maps/dir/?" + googleParams.toString();
        googleLink.target = "_blank";
        googleLink.rel = "noopener noreferrer";
        googleLink.className = "univery-directions-external";
        googleLink.textContent = "Open in Google Maps";
        panel.append(heading, destination, summaryLine, originLine, stepsTitle, stepsList, googleLink);
        L.popup({ maxWidth: 320, minWidth: 250, className: "univery-directions-popup", autoPan: true })
          .setLatLng([item.lat, item.lon])
          .setContent(panel)
          .openOn(map);
        setSummary("Walking route to " + item.name + " · " + km.toFixed(1) + " km · about " + minutes + " min");
      } catch (error) {
        if (!active) return;
        setSummary(error?.code === 1
          ? "Allow location access to get directions from your current location."
          : "Directions couldn't load. Check your location permission and try again.");
      }
    }
    function renderList() {
      if (!resultList) return;
      resultList.replaceChildren();
      const matches = filteredItems();
      const count = document.createElement("p");
      count.className = "live-place-count";
      count.textContent = matches.length + (matches.length === 1 ? " mapped place" : " mapped places");
      resultList.append(count);
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "live-place-empty";
        empty.textContent = searchQuery ? "No mapped places match that search." : "No mapped places in this category yet.";
        resultList.append(empty);
        return;
      }
      matches.forEach((item) => {
        const row = document.createElement("div");
        row.className = "live-place-result-row";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "live-place-result";
        button.addEventListener("click", () => focusItem(item));
        const icon = document.createElement("span");
        icon.className = "live-place-result-icon" + (item.kind === "business" ? " business" : "");
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = item.kind === "business" ? "▣" : "⌖";
        const copy = document.createElement("span");
        copy.className = "live-place-result-copy";
        const name = document.createElement("strong");
        name.textContent = item.name;
        const detail = document.createElement("small");
        detail.textContent = item.kind === "business"
          ? "Approved UNIVERY business" + (item.address ? " · " + item.address : "")
          : [item.label || "Verified public place", item.scope === "on_campus" ? "Inside UNIPORT" : "Off campus", item.address].filter(Boolean).join(" · ");
        copy.append(name, detail);
        button.append(icon, copy);
        const directions = document.createElement("button");
        directions.type = "button";
        directions.className = "live-place-directions";
        directions.textContent = "Directions";
        directions.setAttribute("aria-label", "Walking directions to " + item.name);
        directions.addEventListener("click", () => { void showDirections(item); });
        row.append(button, directions, googleMapsDirectionsLink(item));
        resultList.append(row);
      });
    }
    function refreshMarkers() {
      if (!active) return;
      mapLayers.clearLayers();
      markers = [];
      const visible = filteredItems();
      const zoom = map.getZoom();
      const cellSize = 54;
      const groups = new Map();
      visible.forEach((item) => {
        const point = map.project([item.lat, item.lon], zoom);
        const key = Math.floor(point.x / cellSize) + ":" + Math.floor(point.y / cellSize) + ":" + (item.kind === "business" ? "business" : "place");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
      });
      groups.forEach((items) => {
        const lat = items.reduce((sum, item) => sum + item.lat, 0) / items.length;
        const lon = items.reduce((sum, item) => sum + item.lon, 0) / items.length;
        const isBusiness = campusMarkerGroupKind(items) === "business";
        const marker = L.marker([lat, lon], {
          icon: L.divIcon({
            className: "campus-map-marker-wrap",
            html: '<span class="campus-map-marker' + (isBusiness ? " business" : "") + (items.length > 1 ? " cluster" : "") + '">' + (items.length > 1 ? String(items.length) : isBusiness ? "▣" : "•") + "</span>",
            iconSize: [items.length > 1 ? 42 : 34, items.length > 1 ? 42 : 34],
            iconAnchor: [items.length > 1 ? 21 : 17, items.length > 1 ? 21 : 17]
          })
        }).addTo(mapLayers);
        if (items.length === 1) {
          const item = items[0];
          const popup = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = item.name;
          const detail = document.createElement("p");
          detail.textContent = [
            item.kind === "business" ? "Approved UNIVERY business" : item.label || "Verified public place",
            item.kind === "place" ? (item.scope === "on_campus" ? "Inside UNIPORT" : "Off campus") : "",
            item.address
          ].filter(Boolean).join(" · ");
          const coordinates = document.createElement("small");
          coordinates.textContent = item.lat.toFixed(5) + ", " + item.lon.toFixed(5);
          const directions = document.createElement("button");
          directions.type = "button";
          directions.className = "live-place-directions";
          directions.textContent = "Walking directions";
          directions.addEventListener("click", () => { void showDirections(item); });
          popup.append(title, detail, coordinates, directions, googleMapsDirectionsLink(item));
          const sources = (item.sourceReferences || []).filter((reference) => {
            try {
              return new URL(reference.url).protocol === "https:";
            } catch {
              return false;
            }
          }).slice(0, 3);
          if (sources.length) {
            const sourceList = document.createElement("p");
            sourceList.append(document.createTextNode("Sources: "));
            sources.forEach((reference, index) => {
              if (index) sourceList.append(document.createTextNode(" · "));
              const link = document.createElement("a");
              link.href = reference.url;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              link.textContent = String(reference.source || "Source");
              sourceList.append(link);
            });
            popup.append(sourceList);
          }
          marker.bindPopup(popup);
          if (item.kind === "business") marker.on("click", () => window.App?.openMerchant?.(item.businessId));
        } else {
          marker.bindTooltip(String(items.length) + " mapped places");
          marker.on("click", () => map.setView([lat, lon], Math.min(map.getZoom() + 2, 18)));
        }
        items.forEach((item) => markers.push({ item, marker }));
      });
    }
    const searchInput = document.getElementById("campus-place-search");
    const locateButton = document.getElementById("campus-locate-me");
    if (locateButton) locateButton.addEventListener("click", locateUser);
    const categoryButtons = Array.from(document.querySelectorAll(".live-place-filter"));
    if (searchInput) searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      renderList();
      refreshMarkers();
    });
    categoryButtons.forEach((button) => button.addEventListener("click", () => {
      activeCategory = button.dataset.placeCategory || "all";
      categoryButtons.forEach((choice) => {
        const selected = choice === button;
        choice.classList.toggle("active", selected);
        choice.setAttribute("aria-pressed", String(selected));
      });
      renderList();
      refreshMarkers();
    }));
    map.on("zoomend", refreshMarkers);

    try {
      const [places, deliveryZones, mappedBusinesses] = await Promise.all([
        loadCampusPlaces(),
        loadActiveDeliveryZones().catch((error) => {
          console.warn("[campus-map] Delivery-zone overlay unavailable; continuing with place pins", {
            code: error?.code || "unknown",
            status: error?.status || null
          });
          return [];
        }),
        Promise.all((businesses || []).map(async (business) => {
        const lat=Number(business.latitude),lon=Number(business.longitude);
        if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180)return {business,point:{lat,lon,confidence:1,formatted:business.publicAddress||business.name}};
        const address = String(business.publicAddress || "").trim();
        if (!address) return null;
        try {
          const point = await geocode(address + ", " + campusLabel + ", Port Harcourt, Nigeria", { lat: 4.895, lon: 6.911 });
          if (!point || point.confidence < 0.25) return null;
          return { business, point };
        } catch (_) { return null; }
        }))
      ]);
      if (!active) return cleanup;
      deliveryZones.forEach((zone) => {
        if (zone.boundary_geojson?.type !== "Polygon") return;
        const layer = L.geoJSON(zone.boundary_geojson, {
          style: { color: "#8DBD19", weight: 3, opacity: 0.9, fillColor: "#C8FF45", fillOpacity: 0.08 }
        }).addTo(deliveryZoneLayer);
        layer.bindPopup(String(zone.name) + " · active delivery-zone boundary. Confirm availability at checkout.");
      });
      const currentPlaces = places.map((place) => ({
        ...place,
        label: campusPlaceLabel(place.categories),
        kind: "place"
      }));
      const visibleBusinesses = mappedBusinesses.filter(Boolean).filter(({ point }) => point.lat >= CAMPUS_PLACE_BOUNDS.south
        && point.lat <= CAMPUS_PLACE_BOUNDS.north && point.lon >= CAMPUS_PLACE_BOUNDS.west
        && point.lon <= CAMPUS_PLACE_BOUNDS.east);
      allItems.push(...currentPlaces);
      visibleBusinesses.forEach(({ business, point }) => {
        allItems.push({
          id: String(business.id),
          kind: "business",
          name: String(business.name || "UNIVERY business"),
          categories: ["commercial"],
          label: "UNIVERY business",
          address: String(business.publicAddress || ""),
          lat: point.lat,
          lon: point.lon,
          businessId: business.id
        });
      });
      renderList();
      const compatibilityFallbackActive = updateEmbeddedMapFallback(node, {
        businesses,
        places: currentPlaces
      });
      if (compatibilityFallbackActive) {
        setSummary(places.length + " verified public places and " + visibleBusinesses.length
          + " approved UNIVERY businesses shown on the OpenStreetMap compatibility map. Pin placement is approximate in this mode.");
        return cleanup;
      }
      refreshMarkers();
      setSummary(places.length
        ? places.length + " verified public places and " + visibleBusinesses.length + " approved UNIVERY businesses · " + deliveryZones.length + " active delivery zones outlined · choose a result to zoom to it"
        : "No verified public places have been added in this area yet. " + deliveryZones.length + " active delivery zones are outlined; approved UNIVERY businesses are shown separately.");
      window.requestAnimationFrame(() => {
        if (!active) return;
        map.invalidateSize({ pan: false });
        window.requestAnimationFrame(() => { if (active) map.invalidateSize({ pan: false }); });
      });
    } catch (error) {
      const messageText = campusDirectoryErrorMessage(error);
      setSummary(messageText);
      console.error("[campus-map] Directory request failed", {
        code: error?.code || "unknown",
        status: error?.status || null
      });
      if (!active) return cleanup;
      (businesses || []).forEach((business) => {
        const lat = Number(business.latitude), lon = Number(business.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < CAMPUS_PLACE_BOUNDS.south || lat > CAMPUS_PLACE_BOUNDS.north || lon < CAMPUS_PLACE_BOUNDS.west || lon > CAMPUS_PLACE_BOUNDS.east) return;
        allItems.push({ id: String(business.id), kind: "business", name: String(business.name || "UNIVERY business"), categories: ["commercial"], label: "UNIVERY business", address: String(business.publicAddress || ""), lat, lon, businessId: business.id });
      });
      renderList();
      if (resultList) {
        const message = document.createElement("p");
        message.className = "live-place-empty";
        message.textContent = messageText;
        resultList.append(message);
      }
      refreshMarkers();
    }
    return cleanup;
  }

  function campusPlaceLabel(categories) {
    const filters = [
      ["library", "Library"],
      ["education.library", "Library"],
      ["university_building", "University building"],
      ["education", "Academic"],
      ["hostel_accommodation", "Hostel / accommodation"],
      ["sport", "Sports"],
      ["activity.sport", "Sports"],
      ["food_vendor", "Food"],
      ["grocery_supermarket", "Grocery / supermarket"],
      ["shops_essentials", "Shops / essentials"],
      ["laundry", "Laundry"],
      ["pharmacy_health", "Pharmacy / health"],
      ["transport_junction", "Transport / junction"],
      ["public_landmark", "Public landmark"],
      ["approved_service", "Other service"],
      ["accommodation", "Accommodation"],
      ["catering", "Food"],
      ["public_transport", "Transport"],
      ["transportation", "Transport"],
      ["service", "Services"],
      ["healthcare", "Health"],
      ["religion", "Worship"],
      ["commercial", "Businesses"],
      ["activity", "Academic"]
    ];
    const match = filters.find(([prefix]) => categories.some((value) => value === prefix || value.startsWith(prefix + ".")));
    return match?.[1] || "Place";
  }

  async function mountOrderMap(containerId, order) {
    const node = document.getElementById(containerId);
    if (!node) return () => {};
    if (!window.L) {
      const summary = document.getElementById(containerId + "-summary");
      if (summary) summary.textContent = "Showing the delivery area in compatibility mode.";
      return mountEmbeddedMapFallback(node, { title: "Delivery area map" });
    }
    const L = window.L;
    const previousCleanup = mountedLeafletMaps.get(node);
    if (typeof previousCleanup === "function") previousCleanup();
    if (!node.isConnected) return () => {};
    const map = L.map(node, { scrollWheelZoom: false, tap: true });
    map.setView([4.9, 6.9], 11);
    let channel = null;
    let riderMarker = null;
    let active = true;
    let cleaned = false;
    let routeLayer = null;
    let initialRiderPositionApplied = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      active = false;
      if (channel) client?.removeChannel(channel);
      map.remove();
      if (mountedLeafletMaps.get(node) === cleanup) mountedLeafletMaps.delete(node);
    };
    mountedLeafletMaps.set(node, cleanup);
    window.requestAnimationFrame(() => {
      if (active && node.isConnected) map.invalidateSize({ pan: false });
    });

    addUniveryBasemap(map, L, (message) => {
      const summary = document.getElementById(containerId + "-summary");
      if (summary) summary.textContent = message;
    });
    map.setView([4.895, 6.911], 15);

    try {
      const campusLabel = String(window.UNIVERY_CONTEXT?.campusLabel || "University of Port Harcourt, Choba");
      const campus = await geocode(campusLabel + ", Port Harcourt, Rivers State, Nigeria") || { lat: 4.895, lon: 6.911, confidence: 0, formatted: "University of Port Harcourt, Choba" };
      if (!active) return cleanup;
      map.setView([campus.lat, campus.lon], 15);

      const merchant = order.merchant_businesses || {};
      const address = order.delivery_address_snapshot || {};
      const pickupText = [merchant.public_address, campusLabel, "Port Harcourt, Nigeria"].filter(Boolean).join(", ");
      const dropoffText = [address.address_line1, address.address_line2, address.label, campusLabel, "Port Harcourt, Nigeria"].filter(Boolean).join(", ");
      const [pickupResult, dropoffResult] = await Promise.all([
        geocode(pickupText, campus),
        geocode(dropoffText, campus)
      ]);
      if (!active) return cleanup;
      const pickupTrusted = Boolean(pickupResult && pickupResult.confidence >= 0.35);
      const dropoffTrusted = Boolean(dropoffResult && dropoffResult.confidence >= 0.35);
      const pickup = pickupTrusted ? pickupResult : campus;
      const dropoff = dropoffTrusted ? dropoffResult : campus;

      const pickupMarker = L.circleMarker([pickup.lat, pickup.lon], {
        radius: 9, color: "#171816", weight: 2, fillColor: "#C8FF45", fillOpacity: 1
      }).addTo(map).bindTooltip(pickupTrusted ? "Store pickup" : "Approximate campus pickup area");
      const dropoffMarker = L.circleMarker([dropoff.lat, dropoff.lon], {
        radius: 9, color: "#FFFFFF", weight: 2, fillColor: "#171816", fillOpacity: 1
      }).addTo(map).bindTooltip(dropoffTrusted ? "Delivery location" : "Approximate campus delivery area");

      let bounds = L.latLngBounds([pickupMarker.getLatLng(), dropoffMarker.getLatLng()]);
      const summary = document.getElementById(containerId + "-summary");
      const canRoute = pickupTrusted && dropoffTrusted;
      if (!canRoute) {
        if (summary) summary.textContent = "Exact pickup or hostel location could not be confirmed. Campus-area markers only; confirm the landmark with your rider.";
      } else if (summary) {
        summary.textContent = "Finding the best campus road route…";
      }

      if (canRoute) {
        try {
          const route = await routeBetween(pickup, dropoff);
          if (!active) return cleanup;
          if (route?.features?.length) {
            routeLayer = L.geoJSON(route, {
              style: { color: "#8DBD19", weight: 5, opacity: 0.9 }
            }).addTo(map);
            bounds = bounds.extend(routeLayer.getBounds());
            const properties = route.features[0].properties || {};
            if (summary) {
              const km = Number(properties.distance || 0) / 1000;
              const minutes = Math.ceil(Number(properties.time || 0) / 60);
              summary.textContent = km > 0 ? km.toFixed(1) + " km · about " + minutes + " min by road" : "Route calculated";
            }
          }
        } catch {
          if (summary) summary.textContent = "Pickup and delivery pins shown. Road route is temporarily unavailable.";
        }
      }

      map.fitBounds(bounds.pad(0.22), { maxZoom: 17 });
      const riderId = order.assigned_rider_id;
      const updateRider = (row) => {
        const locationTime = Date.parse(row?.updated_at || "");
        if (!active || !row || row.availability !== "available" || !Number.isFinite(locationTime) || Date.now() - locationTime > 120000 || locationTime - Date.now() > 30000) {
          if (riderMarker) { map.removeLayer(riderMarker); riderMarker = null; }
          return;
        }
        const point = [Number(row.latitude), Number(row.longitude)];
        if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;
        if (!riderMarker) {
          riderMarker = L.circleMarker(point, {
            radius: 10, color: "#FFFFFF", weight: 3, fillColor: "#2F7D4A", fillOpacity: 1
          }).addTo(map).bindTooltip("Your rider · live GPS");
          if (!initialRiderPositionApplied) {
            bounds.extend(riderMarker.getLatLng());
            map.fitBounds(bounds.pad(0.22), { maxZoom: 17 });
            initialRiderPositionApplied = true;
          }
        } else {
          riderMarker.setLatLng(point);
        }
      };

      if (riderId && client) {
        const { data: location } = await client.from("rider_live_locations")
          .select("user_id,latitude,longitude,availability,updated_at")
          .eq("user_id", riderId)
          .maybeSingle();
        if (!active) return cleanup;
        updateRider(location);
        channel = client.channel("univery-order-rider-" + order.id)
          .on("postgres_changes", {
            event: "*",
            schema: "public",
            table: "rider_live_locations",
            filter: "user_id=eq." + riderId
          }, (payload) => updateRider(payload.new || null))
          .subscribe();
      }
      window.requestAnimationFrame(() => { if (active) map.invalidateSize(); });
    } catch {
      if (active) node.textContent = "The delivery map couldn't load right now. Please try again later.";
    }
    return cleanup;
  }

  async function mountCampusMapFallback(containerId, businesses = []) {
    const node = document.getElementById(containerId);
    if (!node || !node.isConnected) return () => {};
    const summary = document.getElementById(containerId + "-summary");
    let places = [];
    try {
      places = await loadCampusPlaces();
    } catch (error) {
      console.warn("[campus-map] Public pins unavailable in compatibility mode", {
        code: error?.code || "unknown",
        status: error?.status || null
      });
    }
    if (!node.isConnected) return () => {};
    if (summary) {
      summary.textContent = places.length
        ? places.length + " verified public places loaded in compatibility mode. Pin placement is approximate."
        : "Public place pins couldn't be loaded. Please check your connection and retry.";
    }
    return mountEmbeddedMapFallback(node, {
      title: "Campus map for UNIPORT Choba",
      businesses,
      places
    });
  }

  return Object.freeze({ mountOrderMap, mountCampusMap, mountCampusMapFallback, loadCampusPlaces, loadOpenStreetMapCandidates, loadActiveDeliveryZones, routeBetween });
}
