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

export function projectCampusPoint(latitude, longitude, zoom) {
  const lat = Math.max(-85.05112878, Math.min(85.05112878, Number(latitude)));
  const lon = Number(longitude);
  const scale = 256 * (2 ** Number(zoom));
  const sin = Math.sin(lat * Math.PI / 180);
  return {
    x: (lon + 180) / 360 * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale
  };
}

export function clampCampusMapCenter(center, zoom, width, height) {
  const viewportWidth = Math.max(1, Number(width) || 1);
  const viewportHeight = Math.max(1, Number(height) || 1);
  const boundsNorthWest = projectCampusPoint(CAMPUS_PLACE_BOUNDS.north, CAMPUS_PLACE_BOUNDS.west, zoom);
  const boundsSouthEast = projectCampusPoint(CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.east, zoom);
  const pixelsPerWorldUnit = Math.min(
    viewportWidth / (boundsSouthEast.x - boundsNorthWest.x),
    viewportHeight / (boundsSouthEast.y - boundsNorthWest.y)
  );
  const viewWidth = viewportWidth / pixelsPerWorldUnit;
  const viewHeight = viewportHeight / pixelsPerWorldUnit;
  const requested = projectCampusPoint(center.lat, center.lon, zoom);
  const minX = boundsNorthWest.x + viewWidth / 2;
  const maxX = boundsSouthEast.x - viewWidth / 2;
  const minY = boundsNorthWest.y + viewHeight / 2;
  const maxY = boundsSouthEast.y - viewHeight / 2;
  const x = minX > maxX ? (boundsNorthWest.x + boundsSouthEast.x) / 2 : Math.max(minX, Math.min(maxX, requested.x));
  const y = minY > maxY ? (boundsNorthWest.y + boundsSouthEast.y) / 2 : Math.max(minY, Math.min(maxY, requested.y));
  const world = 256 * (2 ** Number(zoom));
  const longitude = x / world * 360 - 180;
  const mercator = Math.PI - 2 * Math.PI * y / world;
  const latitude = 180 / Math.PI * Math.atan(Math.sinh(mercator));
  return { lat: latitude, lon: longitude };
}

function mountMapLibreFallback(container, { title, businesses = [], places = [], routeBetween = null } = {}) {
  const maplibre = window.maplibregl;
  if (!container || !maplibre?.Map) return null;
  container.replaceChildren();
  const mapRoot = document.createElement("div");
  mapRoot.className = "univery-maplibre-fallback";
  Object.assign(mapRoot.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  container.style.position = "relative";
  container.style.overflow = "hidden";
  container.appendChild(mapRoot);
  const items = normalizeCampusFallbackItems(places, businesses);
  const map = new maplibre.Map({
    container: mapRoot,
    style: "https://tiles.openfreemap.org/styles/positron",
    center: [6.911, 4.895],
    zoom: 13,
    minZoom: 11,
    maxZoom: 19,
    maxBounds: [[CAMPUS_PLACE_BOUNDS.west, CAMPUS_PLACE_BOUNDS.south], [CAMPUS_PLACE_BOUNDS.east, CAMPUS_PLACE_BOUNDS.north]],
    attributionControl: true
  });
  let routeOriginMarker = null;
  let activePopup = null;
  const modes = [
    ["walk", "Walking"], ["bicycle", "Bicycle"], ["motorcycle", "Motorbike"],
    ["bus", "Bus"]
  ];
  const googleMode = (mode) => mode === "walk" ? "walking" : mode === "bicycle" ? "bicycling" : mode === "bus" || mode === "transit" ? "transit" : "driving";
  const showDetails = (item) => {
    activePopup?.remove();
    const detail = document.createElement("section");
    detail.className = "univery-directions-card";
    const heading = document.createElement("strong");
    heading.textContent = item.name;
    const address = document.createElement("p");
    address.textContent = item.address || (item.kind === "business" ? "UNIVERY business" : "Verified public place");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Choose travel mode");
    modes.forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    });
    const routeButton = document.createElement("button");
    routeButton.type = "button";
    routeButton.className = "live-place-directions";
    routeButton.textContent = "Route in UNIVERY";
    routeButton.addEventListener("click", async () => {
      if (typeof routeBetween !== "function") {
        address.textContent = "In-app routing is unavailable. Open Google Maps instead.";
        return;
      }
      routeButton.disabled = true;
      routeButton.textContent = "Finding your location…";
      try {
        const position = await new Promise((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error("Location services are unavailable."));
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 60000, timeout: 15000 });
        });
        const origin = { lat: position.coords.latitude, lon: position.coords.longitude };
        const route = await routeBetween(origin, { lat: item.lat, lon: item.lon }, select.value, "instruction_details");
        const feature = route?.features?.[0];
        if (!feature?.geometry) throw new Error("No route is available for this travel mode.");
        const applyRoute = () => {
          if (map.getSource("univery-active-route")) {
            map.getSource("univery-active-route").setData(route);
          } else {
            map.addSource("univery-active-route", { type: "geojson", data: route });
            map.addLayer({ id: "univery-active-route-line", type: "line", source: "univery-active-route", paint: { "line-color": "#8DBD19", "line-width": 5, "line-opacity": 0.95, "line-cap": "round", "line-join": "round" } });
          }
          routeOriginMarker?.remove();
          const originElement = document.createElement("div");
          Object.assign(originElement.style, { width: "16px", height: "16px", borderRadius: "50%", background: "#2675D8", border: "3px solid white", boxShadow: "0 1px 5px #0008" });
          routeOriginMarker = new maplibre.Marker({ element: originElement }).setLngLat([origin.lon, origin.lat]).addTo(map);
          const bounds = new maplibre.LngLatBounds();
          const geometry = feature.geometry;
          const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.type === "MultiLineString" ? geometry.coordinates : [];
          lines.flat().forEach((coordinate) => bounds.extend(coordinate));
          if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: 17 });
        };
        if (map.isStyleLoaded()) applyRoute();
        else map.once("load", applyRoute);
        const properties = feature.properties || {};
        const km = Number(properties.distance || 0) / 1000;
        const minutes = Math.max(1, Math.ceil(Number(properties.time || 0) / 60));
        address.textContent = (km ? km.toFixed(1) + " km" : "Route ready") + " · about " + minutes + " min · " + (modes.find(([value]) => value === select.value)?.[1] || "route");
        const steps = (properties.legs || []).flatMap((leg) => leg.steps || []).map((step) => typeof step.instruction === "string" ? step.instruction : step.instruction?.text).filter(Boolean);
        detail.querySelector(".univery-fallback-route-steps")?.remove();
        const list = document.createElement("ol");
        list.className = "univery-fallback-route-steps";
        (steps.length ? steps : ["Follow the highlighted route to " + item.name + "."]).forEach((instruction) => {
          const li = document.createElement("li"); li.textContent = instruction; list.append(li);
        });
        detail.append(list);
        routeButton.textContent = "Update route";
      } catch (error) {
        address.textContent = error?.code === 1 ? "Allow location access to calculate directions." : (error.message || "Route unavailable. Try another mode.");
        routeButton.textContent = "Try again";
      } finally {
        routeButton.disabled = false;
      }
    });
    const googleLink = document.createElement("a");
    const updateGoogleLink = () => {
      googleLink.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(item.lat + "," + item.lon) + "&travelmode=" + googleMode(select.value);
    };
    googleLink.textContent = "Google Maps";
    googleLink.target = "_blank";
    googleLink.rel = "noopener noreferrer";
    select.addEventListener("change", () => {
      updateGoogleLink();
      routeButton.click();
    });
    updateGoogleLink();
    detail.append(heading, address, select, routeButton, googleLink);
    if (item.kind === "business" && item.businessId) {
      const storeButton = document.createElement("button");
      storeButton.type = "button";
      storeButton.textContent = "View store";
      storeButton.addEventListener("click", () => window.App?.openMerchant?.(item.businessId));
      detail.append(storeButton);
    }
    activePopup = new maplibre.Popup({ closeButton: true, maxWidth: "360px", className: "univery-maplibre-directions-popup" })
      .setLngLat([item.lon, item.lat]).setDOMContent(detail).addTo(map);
    // A pin tap is the directions action: request GPS and draw the default route.
    routeButton.click();
  };
  items.forEach((item) => {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "campus-map-marker" + (item.kind === "business" ? " business" : "");
    pin.textContent = item.kind === "business" ? "▣" : "•";
    pin.setAttribute("aria-label", item.name);
    new maplibre.Marker({ element: pin, anchor: "bottom" })
      .setLngLat([item.lon, item.lat]).addTo(map);
    pin.addEventListener("click", (event) => {
      event.stopPropagation();
      showDetails(item);
    });
  });
  return () => map.remove();
}

function mountEmbeddedMapFallback(container, { title = "Map around University of Port Harcourt, Choba", businesses = [], places = [], routeBetween = null, skipMapLibre = false } = {}) {
  if (!container) return () => {};
  const mapLibreFallback = skipMapLibre ? null : mountMapLibreFallback(container, { title, businesses, places, routeBetween });
  if (mapLibreFallback) return mapLibreFallback;
  container.replaceChildren();
  container.style.position = "relative";
  container.style.overflow = "hidden";
  const mapRoot = document.createElement("div");
  mapRoot.className = "univery-coordinate-map";
  mapRoot.setAttribute("role", "application");
  mapRoot.setAttribute("aria-label", title + ". Public-place and UNIVERY business markers are positioned using their latitude and longitude.");
  Object.assign(mapRoot.style, { position: "absolute", inset: "0", overflow: "hidden", background: "#e8e6df", touchAction: "pan-y" });
  container.appendChild(mapRoot);

  const items = normalizeCampusFallbackItems(places, businesses);
  const tileLayer = document.createElement("div");
  const markerLayer = document.createElement("div");
  const routeLayer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  Object.assign(tileLayer.style, { position: "absolute", inset: "0", overflow: "hidden" });
  Object.assign(routeLayer.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2" });
  Object.assign(markerLayer.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "3" });
  mapRoot.append(tileLayer, routeLayer, markerLayer);

  const attribution = document.createElement("div");
  attribution.textContent = "© OpenStreetMap contributors · © CARTO (backup tiles)";
  Object.assign(attribution.style, { position: "absolute", right: "5px", bottom: "4px", zIndex: "20", background: "#ffffffdd", color: "#333", padding: "3px 6px", borderRadius: "4px", font: "10px/1.3 sans-serif" });
  mapRoot.appendChild(attribution);

  const zoomControl = document.createElement("div");
  Object.assign(zoomControl.style, { position: "absolute", left: "8px", top: "8px", zIndex: "25", display: "grid", gap: "4px" });
  const makeZoomButton = (label, delta, accessible) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-label", accessible);
    Object.assign(button.style, { width: "34px", height: "34px", border: "1px solid #aaa", borderRadius: "7px", background: "#fff", color: "#151515", fontSize: "20px", cursor: "pointer", boxShadow: "0 1px 5px #0003" });
    button.addEventListener("click", () => { zoom = Math.max(12, Math.min(18, zoom + delta)); render(); });
    return button;
  };
  let zoom = 14;
  zoomControl.append(makeZoomButton("+", 1, "Zoom in"), makeZoomButton("−", -1, "Zoom out"));
  mapRoot.appendChild(zoomControl);

  let center = {
    lat: (CAMPUS_PLACE_BOUNDS.south + CAMPUS_PLACE_BOUNDS.north) / 2,
    lon: (CAMPUS_PLACE_BOUNDS.west + CAMPUS_PLACE_BOUNDS.east) / 2
  };
  let dragging = false;
  let dragOrigin = null;
  let activeRoute = null;
  const showDetails = (item) => {
    markerLayer.querySelector(".univery-coordinate-map-detail")?.remove();
    const detail = document.createElement("div");
    detail.className = "univery-coordinate-map-detail";
    Object.assign(detail.style, { position: "absolute", left: "50px", right: "8px", bottom: "12px", zIndex: "30", background: "#F7F7F2", color: "#151515", padding: "12px", borderRadius: "12px", maxHeight: "42%", overflow: "auto", pointerEvents: "auto", boxShadow: "0 4px 20px #0005" });
    const heading = document.createElement("strong");
    heading.textContent = item.name;
    const address = document.createElement("p");
    address.textContent = item.address || (item.kind === "business" ? "UNIVERY business" : "Verified public place");
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.style.float = "right";
    close.addEventListener("click", () => detail.remove());
    detail.append(close, heading, address);
    const modeSelect = document.createElement("select");
    modeSelect.setAttribute("aria-label", "Choose travel mode");
    [
      ["walk", "Walking"], ["bicycle", "Bicycle"], ["motorcycle", "Motorbike"],
      ["bus", "Bus"], ["transit", "Public transport"]
    ].forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      modeSelect.append(option);
    });
    const routeButton = document.createElement("button");
    routeButton.type = "button";
    routeButton.textContent = "Route in UNIVERY";
    routeButton.addEventListener("click", async () => {
      if (typeof routeBetween !== "function") { address.textContent = "In-app routing is unavailable. Use Google Maps instead."; return; }
      routeButton.disabled = true;
      routeButton.textContent = "Finding your location…";
      try {
        const position = await new Promise((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error("Location services are unavailable."));
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 60000, timeout: 15000 });
        });
        const origin = { lat: position.coords.latitude, lon: position.coords.longitude };
        const route = await routeBetween(origin, { lat: item.lat, lon: item.lon }, modeSelect.value, "instruction_details");
        const feature = route?.features?.[0];
        if (!feature) throw new Error("No route is available for this travel mode.");
        activeRoute = route;
        render();
        if (!detail.isConnected) markerLayer.appendChild(detail);
        const properties = feature.properties || {};
        const km = Number(properties.distance || 0) / 1000;
        const minutes = Math.max(1, Math.ceil(Number(properties.time || 0) / 60));
        address.textContent = (km ? km.toFixed(1) + " km" : "Route ready") + " · about " + minutes + " min";
        const steps = (properties.legs || []).flatMap((leg) => leg.steps || [])
          .map((step) => typeof step.instruction === "string" ? step.instruction : step.instruction?.text)
          .filter(Boolean);
        const list = document.createElement("ol");
        (steps.length ? steps : ["Follow the highlighted route to " + item.name + "."]).forEach((instruction) => {
          const li = document.createElement("li"); li.textContent = instruction; list.append(li);
        });
        detail.querySelector(".univery-fallback-route-steps")?.remove();
        list.className = "univery-fallback-route-steps";
        detail.append(list);
        routeButton.textContent = "Update route";
      } catch (error) {
        address.textContent = error?.code === 1 ? "Allow location access to calculate directions." : (error.message || "Route unavailable. Try another mode.");
        routeButton.textContent = "Try again";
      } finally { routeButton.disabled = false; }
    });
    const googleLink = document.createElement("a");
    const googleMode = (mode) => mode === "walk" ? "walking" : mode === "bicycle" ? "bicycling" : mode === "bus" || mode === "transit" ? "transit" : "driving";
    const updateGoogleLink = () => {
      googleLink.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(item.lat + "," + item.lon) + "&travelmode=" + googleMode(modeSelect.value);
    };
    googleLink.textContent = "Google Maps";
    googleLink.target = "_blank";
    googleLink.rel = "noopener noreferrer";
    updateGoogleLink();
    modeSelect.addEventListener("change", updateGoogleLink);
    modeSelect.addEventListener("change", () => {
      updateGoogleLink();
      routeButton.click();
    });
    detail.append(modeSelect, routeButton, googleLink);
    if (item.kind === "business" && item.businessId) {
      const open = document.createElement("button");
      open.type = "button";
      open.textContent = "View store";
      open.addEventListener("click", () => window.App?.openMerchant?.(item.businessId));
      detail.append(open);
    }
    markerLayer.appendChild(detail);
    // Automatically locate the user and render a walking route on every pin tap.
    routeButton.click();
  };

  const render = () => {
    const width = Math.max(1, mapRoot.clientWidth);
    const height = Math.max(1, mapRoot.clientHeight);
    center = clampCampusMapCenter(center, zoom, width, height);
    const centerPoint = projectCampusPoint(center.lat, center.lon, zoom);
    const boundsA = projectCampusPoint(CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.west, zoom);
    const boundsB = projectCampusPoint(CAMPUS_PLACE_BOUNDS.north, CAMPUS_PLACE_BOUNDS.east, zoom);
    const projectedWidth = boundsB.x - boundsA.x;
    const projectedHeight = boundsA.y - boundsB.y;
    const pixelsPerWorldUnit = Math.min(width / projectedWidth, height / projectedHeight);
    const viewWidth = width / pixelsPerWorldUnit;
    const viewHeight = height / pixelsPerWorldUnit;
    const viewLeft = centerPoint.x - viewWidth / 2;
    const viewTop = centerPoint.y - viewHeight / 2;
    const toScreen = (point) => ({
      x: (point.x - viewLeft) * pixelsPerWorldUnit,
      y: (point.y - viewTop) * pixelsPerWorldUnit
    });

    tileLayer.replaceChildren();
    const minTileX = Math.floor(viewLeft / 256);
    const maxTileX = Math.floor((viewLeft + viewWidth) / 256);
    const minTileY = Math.floor(viewTop / 256);
    const maxTileY = Math.floor((viewTop + viewHeight) / 256);
    const tileCount = 2 ** zoom;
    for (let x = minTileX; x <= maxTileX; x += 1) {
      for (let y = minTileY; y <= maxTileY; y += 1) {
        if (y < 0 || y >= tileCount) continue;
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        img.loading = "eager";
        img.src = "https://" + "abcd"[Math.abs(x + y) % 4] + ".basemaps.cartocdn.com/light_all/" + zoom + "/" + ((x % tileCount) + tileCount) % tileCount + "/" + y + ".png";
        Object.assign(img.style, { position: "absolute", width: (256 * pixelsPerWorldUnit) + "px", height: (256 * pixelsPerWorldUnit) + "px", left: ((x * 256 - viewLeft) * pixelsPerWorldUnit) + "px", top: ((y * 256 - viewTop) * pixelsPerWorldUnit) + "px", maxWidth: "none" });
        img.onerror = () => { img.style.display = "none"; };
        tileLayer.appendChild(img);
      }
    }

    routeLayer.replaceChildren();
    if (activeRoute?.features?.length) {
      routeLayer.setAttribute("viewBox", "0 0 " + width + " " + height);
      const geometry = activeRoute.features[0].geometry;
      const lines = geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : [];
      lines.forEach((line) => {
        const points = line.map(([lon, lat]) => toScreen(projectCampusPoint(lat, lon, zoom)));
        if (points.length < 2) return;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", points.map((point, index) => (index ? "L " : "M ") + point.x + " " + point.y).join(" "));
        path.setAttribute("fill", "none"); path.setAttribute("stroke", "#8DBD19");
        path.setAttribute("stroke-width", "6"); path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round"); routeLayer.append(path);
        const start = points[0];
        const originDot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        originDot.setAttribute("cx", start.x); originDot.setAttribute("cy", start.y);
        originDot.setAttribute("r", "7"); originDot.setAttribute("fill", "#2675D8");
        originDot.setAttribute("stroke", "#fff"); originDot.setAttribute("stroke-width", "3");
        routeLayer.append(originDot);
      });
    }
    markerLayer.replaceChildren();
    items.forEach((item) => {
      const point = toScreen(projectCampusPoint(item.lat, item.lon, zoom));
      if (point.x < -24 || point.x > width + 24 || point.y < -24 || point.y > height + 24) return;
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "campus-map-marker" + (item.kind === "business" ? " business" : "");
      pin.textContent = item.kind === "business" ? "▣" : "•";
      pin.title = item.name;
      pin.setAttribute("aria-label", item.name);
      Object.assign(pin.style, { position: "absolute", left: point.x + "px", top: point.y + "px", transform: "translate(-50%,-100%)", zIndex: item.kind === "business" ? "4" : "3", pointerEvents: "auto", cursor: "pointer" });
      pin.addEventListener("click", () => showDetails(item));
      markerLayer.appendChild(pin);
    });
  };

  mapRoot.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    dragging = true;
    dragOrigin = { x: event.clientX, y: event.clientY, center: projectCampusPoint(center.lat, center.lon, zoom) };
    mapRoot.setPointerCapture?.(event.pointerId);
  });
  mapRoot.addEventListener("pointermove", (event) => {
    if (!dragging || !dragOrigin) return;
    const width = Math.max(1, mapRoot.clientWidth);
    const height = Math.max(1, mapRoot.clientHeight);
    const boundsA = projectCampusPoint(CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.west, zoom);
    const boundsB = projectCampusPoint(CAMPUS_PLACE_BOUNDS.north, CAMPUS_PLACE_BOUNDS.east, zoom);
    const ratio = Math.min(width / (boundsB.x - boundsA.x), height / (boundsA.y - boundsB.y));
    const next = {
      x: dragOrigin.center.x - (event.clientX - dragOrigin.x) / ratio,
      y: dragOrigin.center.y - (event.clientY - dragOrigin.y) / ratio
    };
    const world = 256 * (2 ** zoom);
    const lon = next.x / world * 360 - 180;
    const n = Math.PI - 2 * Math.PI * next.y / world;
    const lat = 180 / Math.PI * Math.atan(Math.sinh(n));
    center = { lat, lon };
    render();
  });
  const stopDrag = () => { dragging = false; dragOrigin = null; };
  mapRoot.addEventListener("pointerup", stopDrag);
  mapRoot.addEventListener("pointercancel", stopDrag);
  const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(render) : null;
  resizeObserver?.observe(mapRoot);
  render();
  return () => { resizeObserver?.disconnect(); mapRoot.remove(); };
}
function addUniveryBasemap(map, L, onStatus = () => {}, businesses = [], getPlaces = () => [], routeBetween = null) {
  let activeLayer = null;
  let fallbackStarted = false;
  let tileErrors = 0;

  const addOpenStreetMapFallback = () => {
    if (fallbackStarted) return;
    fallbackStarted = true;
    try {
      const previousLayer = activeLayer;
      let osmErrors = 0;
      let coordinateFallbackStarted = false;
      activeLayer = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 19,
        subdomains: "abcd",
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · © <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
      }).addTo(map);
      activeLayer.on("tileerror", () => {
        osmErrors += 1;
        if (osmErrors < 3 || coordinateFallbackStarted || map.getContainer().querySelector(".univery-coordinate-map")) return;
        coordinateFallbackStarted = true;
        void Promise.resolve(getPlaces()).then((places) => {
          if (!map.getContainer().isConnected) return;
          mountEmbeddedMapFallback(map.getContainer(), { businesses, places: Array.isArray(places) ? places : [], routeBetween, skipMapLibre: true });
          onStatus("Showing the coordinate-accurate backup map.");
        }).catch((error) => {
          console.warn("[map] Public-place data could not be loaded for the tile fallback", {
            code: error?.code || "unknown",
            status: error?.status || null
          });
          if (map.getContainer().isConnected) {
            mountEmbeddedMapFallback(map.getContainer(), { businesses, places: [], routeBetween, skipMapLibre: true });
            onStatus("Showing the backup map; public-place data is temporarily unavailable.");
          }
        });
      });
      if (previousLayer && map.hasLayer(previousLayer)) map.removeLayer(previousLayer);
      onStatus("Using the CARTO tile backup.");
    } catch (error) {
      console.error("[map] OpenStreetMap fallback failed", error);
      onStatus("Map tiles could not be loaded. Check your internet connection and refresh.");
    }
  };

  try {
    if (typeof L.maplibreGL !== "function") {
      throw new Error("MapLibre GL Leaflet bridge is unavailable.");
    }
    activeLayer = L.maplibreGL({
      style: "https://tiles.openfreemap.org/styles/positron"
    }).addTo(map);
    const mapLibreMap = activeLayer.getMaplibreMap?.();
    mapLibreMap?.on("error", (event) => {
      if (!event?.error) return;
      tileErrors += 1;
      if (tileErrors >= 3) addOpenStreetMapFallback();
    });
    onStatus("Using OpenFreeMap · OpenStreetMap data.");
    return activeLayer;
  } catch (error) {
    console.warn("[map] OpenFreeMap could not load; using the CARTO backup", error);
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
    const directionsOverlay = document.createElement("aside");
    directionsOverlay.className = "univery-map-directions-overlay";
    directionsOverlay.setAttribute("aria-live", "polite");
    directionsOverlay.setAttribute("aria-label", "Map directions");
    directionsOverlay.hidden = true;
    const directionsOverlayClose = document.createElement("button");
    directionsOverlayClose.type = "button";
    directionsOverlayClose.className = "univery-map-directions-close";
    directionsOverlayClose.setAttribute("aria-label", "Close directions");
    directionsOverlayClose.textContent = "×";
    directionsOverlayClose.addEventListener("click", () => { directionsOverlay.hidden = true; directionsOverlay.replaceChildren(directionsOverlayClose); });
    directionsOverlay.append(directionsOverlayClose);
    if (window.getComputedStyle(node).position === "static") node.style.position = "relative";
    node.append(directionsOverlay);
    const showDirectionsOverlay = (content) => {
      directionsOverlay.replaceChildren(directionsOverlayClose, content);
      directionsOverlay.hidden = false;
    };

    if (!window.L) {
      if (summary) summary.textContent = "Loading verified public-place pins…";
      try {
        const places = await loadCampusPlaces();
        if (summary) summary.textContent = places.length + " verified public places shown in compatibility mode.";
        return mountEmbeddedMapFallback(node, { title: "Campus map for UNIPORT Choba", businesses, places, routeBetween });
      } catch (error) {
        if (summary) summary.textContent = campusDirectoryErrorMessage(error);
        return mountEmbeddedMapFallback(node, { title: "Campus map for UNIPORT Choba", businesses, routeBetween });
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
      directionsOverlay.remove();
      map.remove();
      if (mountedLeafletMaps.get(node) === cleanup) mountedLeafletMaps.delete(node);
    };
    mountedLeafletMaps.set(node, cleanup);
    window.requestAnimationFrame(() => {
      if (active && node.isConnected) map.invalidateSize({ pan: false });
    });
    addUniveryBasemap(map, L, setSummary, businesses, loadCampusPlaces, routeBetween);
    const areaBounds = L.latLngBounds(
      [CAMPUS_PLACE_BOUNDS.south, CAMPUS_PLACE_BOUNDS.west],
      [CAMPUS_PLACE_BOUNDS.north, CAMPUS_PLACE_BOUNDS.east]
    );
    map.setMaxBounds(areaBounds, { padding: [0, 0] });
    map.setMaxBoundsViscosity(1);
    map.fitBounds(areaBounds, { padding: [12, 12] });
    map.setMinZoom(map.getZoom());
    map.on("drag", () => map.panInsideBounds(areaBounds, { animate: false }));
    map.on("zoomend", () => {
      if (map.getZoom() < map.getMinZoom()) map.setZoom(map.getMinZoom(), { animate: false });
      map.panInsideBounds(areaBounds, { animate: false });
    });
    // Hard-lock both map renderers to the Choba/UNIPORT service bounds.

    const allItems = [];
    function filteredItems() {
      return allItems.filter((item) => campusPlaceMatches(item, activeCategory, searchQuery));
    }
    function setSummary(text) {
      if (summary) summary.textContent = text;
    }
    function googleMapsDirectionsLink(item, mode = "walk") {
      const link = document.createElement("a");
      const googleMode = mode === "walk" ? "walking" : mode === "bicycle" ? "bicycling" : mode === "bus" ? "transit" : "driving";
      const params = new URLSearchParams({
        api: "1",
        destination: item.lat + "," + item.lon,
        travelmode: googleMode
      });
      link.href = "https://www.google.com/maps/dir/?" + params.toString();
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "live-place-directions live-place-google-directions";
      link.textContent = "Google Maps";
      link.setAttribute("aria-label", "Open " + googleMode + " directions to " + item.name + " in Google Maps");
      return link;
    }
    const directionsModes = [
      { value: "walk", label: "Walking" },
      { value: "bicycle", label: "Bicycle" },
      { value: "motorcycle", label: "Motorbike" },
      { value: "bus", label: "Bus" }
    ];
    function directionsControls(item) {
      const wrapper = document.createElement("section");
      wrapper.className = "univery-directions-controls";
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Choose travel mode");
      directionsModes.forEach((mode) => {
        const option = document.createElement("option");
        option.value = mode.value;
        option.textContent = mode.label;
        select.append(option);
      });
      const routeButton = document.createElement("button");
      routeButton.type = "button";
      routeButton.className = "live-place-directions";
      routeButton.textContent = "Route in UNIVERY";
      routeButton.addEventListener("click", () => { void showDirections(item, select.value); });
      const googleLink = googleMapsDirectionsLink(item, "walk");
      select.addEventListener("change", () => {
        googleLink.href = googleMapsDirectionsLink(item, select.value).href;
        void showDirections(item, select.value);
      });
      wrapper.append(select, routeButton, googleLink);
      return wrapper;
    }
    function showDirectionsChooser(item) {
      const panel = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = item.name;
      const description = document.createElement("p");
      description.textContent = "Choose your travel mode, then select UNIVERY or Google Maps.";
      panel.append(heading, description, directionsControls(item));
      showDirectionsOverlay(panel);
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
      if (marker?.marker.getPopup()) marker.marker.openPopup();
      else void showDirections(item, "walk");
    }
    async function showDirections(item, mode = "walk") {
      if (!window.navigator.geolocation) {
        setSummary("Location services aren't available in this browser.");
        return;
      }
      const modeLabel = directionsModes.find((entry) => entry.value === mode)?.label || "Walking";
      setSummary("Getting your location for " + modeLabel.toLowerCase() + " directions…");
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
        const route = await routeBetween(origin, { lat: item.lat, lon: item.lon }, mode, "instruction_details");
        if (!active) return;
        const feature = route?.features?.[0];
        if (!feature) {
          setSummary("A " + modeLabel.toLowerCase() + " route to this place isn't available right now. Try another mode.");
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
        heading.textContent = modeLabel + " directions";
        const destination = document.createElement("div");
        destination.className = "univery-directions-destination";
        destination.textContent = "To " + item.name;
        const summaryLine = document.createElement("p");
        summaryLine.className = "univery-directions-summary";
        summaryLine.textContent = (km > 0 ? km.toFixed(1) + " km" : "Route ready") + " · about " + minutes + " min";
        const originLine = document.createElement("small");
        originLine.className = "univery-directions-origin";
        originLine.textContent = "Starting from your current location";
        const modeSelect = document.createElement("select");
        modeSelect.className = "univery-directions-mode";
        modeSelect.setAttribute("aria-label", "Change travel mode");
        directionsModes.forEach((entry) => {
          const option = document.createElement("option");
          option.value = entry.value;
          option.textContent = entry.label;
          modeSelect.append(option);
        });
        modeSelect.value = mode;
        modeSelect.addEventListener("change", () => { void showDirections(item, modeSelect.value); });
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
          travelmode: mode === "walk" ? "walking" : mode === "bicycle" ? "bicycling" : mode === "transit" || mode === "bus" ? "transit" : "driving"
        });
        googleLink.href = "https://www.google.com/maps/dir/?" + googleParams.toString();
        googleLink.target = "_blank";
        googleLink.rel = "noopener noreferrer";
        googleLink.className = "univery-directions-external";
        googleLink.textContent = "Open in Google Maps";
        panel.append(heading, destination, summaryLine, originLine, modeSelect, stepsTitle, stepsList, googleLink);
        showDirectionsOverlay(panel);
        setSummary(modeLabel + " route to " + item.name + " · " + km.toFixed(1) + " km · about " + minutes + " min");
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
        directions.setAttribute("aria-label", "Choose directions to " + item.name);
        directions.addEventListener("click", () => {
          map.setView([item.lat, item.lon], Math.max(map.getZoom(), 16), { animate: true });
          void showDirections(item, "walk");
        });
        row.append(button, directions);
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
          popup.append(title, detail, coordinates, directionsControls(item));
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
          if (item.kind === "business" && item.businessId) {
            const storeButton = document.createElement("button");
            storeButton.type = "button";
            storeButton.className = "live-place-store-link";
            storeButton.textContent = "View store";
            storeButton.addEventListener("click", () => window.App?.openMerchant?.(item.businessId));
            popup.append(storeButton);
          }
          // Use a floating panel above the map instead of a tiny anchored popup.
          marker.on("click", () => {
            showDirectionsChooser(item);
            void showDirections(item, "walk");
          });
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
        ? places.length + " verified public places loaded in compatibility mode using their mapped coordinates."
        : "Public place pins couldn't be loaded. Please check your connection and retry.";
    }
    return mountEmbeddedMapFallback(node, {
      title: "Campus map for UNIPORT Choba",
      businesses,
      places,
      routeBetween
    });
  }

  return Object.freeze({ mountOrderMap, mountCampusMap, mountCampusMapFallback, loadCampusPlaces, loadOpenStreetMapCandidates, loadActiveDeliveryZones, routeBetween });
}
