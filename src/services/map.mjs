const GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const ROUTING_URL = "https://api.geoapify.com/v1/routing";

export function createMapService({ client, apiKey = "" } = {}) {
  const key = String(apiKey || "").trim();
  const geocodeCache = new Map();
  const routeCache = new Map();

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
    const response = await fetch(GEOCODE_URL + "?" + params.toString());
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

  async function routeBetween(from, to) {
    if (!from || !to || !key) return null;
    const cacheKey = [from.lat, from.lon, to.lat, to.lon].join("|");
    if (routeCache.has(cacheKey)) return routeCache.get(cacheKey);
    const params = new URLSearchParams({
      waypoints: from.lat + "," + from.lon + "|" + to.lat + "," + to.lon,
      mode: "drive",
      format: "geojson",
      apiKey: key
    });
    const response = await fetch(ROUTING_URL + "?" + params.toString());
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || "A road route could not be calculated.");
    }
    const result = await response.json();
    routeCache.set(cacheKey, result);
    return result;
  }

  async function mountCampusMap(containerId, businesses = [], campusLabel = "University of Port Harcourt, Choba") {
    const node = document.getElementById(containerId);
    if (!node) return () => {};
    if (!window.L) { node.textContent = "The map library could not be loaded."; return () => {}; }
    if (!key) { node.textContent = "Map service is not configured yet."; return () => {}; }
    const L = window.L;
    const map = L.map(node, { scrollWheelZoom: false, tap: true });
    map.setView([4.9, 6.9], 11);
    let active = true;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      active = false;
      map.remove();
    };
    L.tileLayer("https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey={apiKey}", {
      apiKey: key,
      maxZoom: 20,
      attribution: 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> | © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
    }).addTo(map);
    const summary = document.getElementById(containerId + "-summary");
    try {
      const campus = await geocode(String(campusLabel) + ", Port Harcourt, Rivers State, Nigeria");
      if (!active) return cleanup;
      if (!campus) throw new Error("Campus location could not be found.");
      map.setView([campus.lat, campus.lon], 15);
      const campusMarker = L.circleMarker([campus.lat, campus.lon], {
        radius: 8, color: "#FFFFFF", weight: 2, fillColor: "#171816", fillOpacity: 1
      }).addTo(map);
      const campusTip = document.createElement("span");
      campusTip.textContent = "Campus centre";
      campusMarker.bindTooltip(campusTip);
      const mapped = await Promise.all((businesses || []).map(async (business) => {
        const address = String(business.publicAddress || "").trim();
        if (!address) return null;
        try {
          const point = await geocode(address + ", " + campusLabel + ", Port Harcourt, Nigeria", campus);
          if (!point || point.confidence < 0.25) return null;
          return { business, point };
        } catch (_) { return null; }
      }));
      if (!active) return cleanup;
      const bounds = L.latLngBounds([campusMarker.getLatLng()]);
      let count = 0;
      mapped.filter(Boolean).forEach(({ business, point }) => {
        const marker = L.circleMarker([point.lat, point.lon], {
          radius: 9, color: "#171816", weight: 2, fillColor: "#C8FF45", fillOpacity: 1
        }).addTo(map);
        const label = document.createElement("span");
        label.textContent = String(business.name || "Campus store");
        marker.bindTooltip(label);
        marker.on("click", () => window.App?.openMerchant?.(business.id));
        bounds.extend(marker.getLatLng());
        count += 1;
      });
      if (summary) summary.textContent = count
        ? count + " store " + (count === 1 ? "location" : "locations") + " mapped · tap a pin to identify the store"
        : "Campus centre shown. Store pins will appear when approved stores add a precise pickup address.";
      map.fitBounds(bounds.pad(0.22), { maxZoom: 16 });
      window.requestAnimationFrame(() => { if (active) map.invalidateSize(); });
    } catch (error) {
      if (summary) summary.textContent = error.message || "Campus map is temporarily unavailable.";
    }
    return cleanup;
  }

  async function mountOrderMap(containerId, order) {
    const node = document.getElementById(containerId);
    if (!node) return () => {};
    if (!window.L) {
      node.textContent = "The map library could not be loaded. Refresh to try again.";
      return () => {};
    }
    if (!key) {
      node.textContent = "Map service is not configured yet.";
      return () => {};
    }

    const L = window.L;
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
    };

    L.tileLayer("https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey={apiKey}", {
      apiKey: key,
      maxZoom: 20,
      attribution: 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> | © <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> | © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
    }).addTo(map);

    try {
      const campusLabel = String(window.UNIVERY_CONTEXT?.campusLabel || "University of Port Harcourt, Choba");
      const campus = await geocode(campusLabel + ", Port Harcourt, Rivers State, Nigeria");
      if (!active) return cleanup;
      if (!campus) throw new Error("Campus location could not be found. Check the campus address.");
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
        } catch (error) {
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
    } catch (error) {
      if (active) node.textContent = error.message || "The delivery map could not be loaded.";
    }
    return cleanup;
  }

  return Object.freeze({ mountOrderMap, mountCampusMap });
}
