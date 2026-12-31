const CATEGORY_LABELS = {
  university_building: "University building",
  hostel_accommodation: "Hostel / accommodation",
  food_vendor: "Food vendor",
  grocery_supermarket: "Grocery / supermarket",
  shops_essentials: "Shops / essentials",
  laundry: "Laundry",
  pharmacy_health: "Pharmacy / health",
  transport_junction: "Transport / junction",
  public_landmark: "Public landmark",
  approved_service: "Other service"
};
const locationPageCleanups = new WeakMap();

export function disposeAdminLocations(root) {
  const cleanup = root && locationPageCleanups.get(root);
  if (cleanup) {
    cleanup();
    locationPageCleanups.delete(root);
  }
}

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[character]);

const formatSources = (sources) => esc(JSON.stringify(sources || []));
const coords = (place) => Number(place.latitude).toFixed(5) + ", " + Number(place.longitude).toFixed(5);
const normalizedName = (value) => String(value || "").normalize("NFKD").toLocaleLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function possibleDuplicate(location, candidate) {
  const sameProviderIdentity = Boolean(candidate.osmType && candidate.osmId
    && location.osm_type === candidate.osmType && location.osm_id === candidate.osmId);
  if (sameProviderIdentity) return true;
  const candidateName = normalizedName(candidate.name);
  return [location.canonical_name, ...(location.alternate_names || [])]
    .some((name) => normalizedName(name) === candidateName);
}

function categoryFromCandidate(place) {
  const categories = place.categories || [];
  if (categories.some((value) => value.startsWith("education"))) return "university_building";
  if (categories.some((value) => value.startsWith("accommodation"))) return "hostel_accommodation";
  if (categories.some((value) => value.startsWith("catering"))) return "food_vendor";
  if (categories.some((value) => value.startsWith("healthcare"))) return "pharmacy_health";
  if (categories.some((value) => value.startsWith("public_transport"))) return "transport_junction";
  if (categories.some((value) => value.startsWith("commercial"))) return "shops_essentials";
  if (categories.some((value) => value.startsWith("service"))) return "approved_service";
  return "public_landmark";
}

function renderLocationRow(location) {
  const review = location.verification_status === "unverified"
    ? '<button class="btn primary" type="button" data-location-review="verified" data-location-id="' + esc(location.id) + '">Verify</button><button class="btn danger" type="button" data-location-review="rejected" data-location-id="' + esc(location.id) + '">Reject</button>'
    : "";
  const active = location.verification_status === "verified"
    ? '<button class="btn ' + (location.is_active ? "danger" : "primary") + '" type="button" data-location-active="' + esc(location.id) + '" data-active="' + String(location.is_active) + '">' + (location.is_active ? "Deactivate" : "Activate") + "</button>"
    : "";
  return '<tr data-location-row="' + esc(location.id) + '" data-verification-status="' + esc(location.verification_status) + '">'
    + '<td><label class="admin-location-select"><input type="checkbox" data-location-merge="' + esc(location.id) + '" aria-label="Select ' + esc(location.canonical_name) + ' for a reviewed merge"><span>' + esc(location.canonical_name) + "</span></label></td>"
    + "<td>" + esc(CATEGORY_LABELS[location.category] || location.category) + "</td>"
    + "<td>" + esc(location.locality) + " · " + esc(location.location_scope === "on_campus" ? "Inside campus" : "Off campus") + "</td>"
    + "<td>" + esc(coords(location)) + "</td>"
    + "<td>" + esc(location.verification_status) + (location.is_active ? "" : " · inactive") + "</td>"
    + '<td><details><summary>Sources</summary><pre>' + formatSources(location.source_references) + "</pre></details></td>"
    + '<td><div class="toolbar"><button class="btn" type="button" data-location-edit="' + esc(location.id) + '">Edit</button>' + review + active + "</div></td>"
    + "</tr>";
}

function drawPin(map, marker, latitude, longitude, onDrag) {
  if (String(latitude ?? "").trim() === "" || String(longitude ?? "").trim() === "") return marker;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!map || !window.L || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return marker;
  const point = [lat, lon];
  if (marker) marker.setLatLng(point);
  else {
    marker = window.L.marker(point, { draggable: true }).addTo(map);
    if (onDrag) marker.on("dragend", () => onDrag(marker.getLatLng()));
  }
  return marker;
}

function renderZones(zones) {
  if (!zones.length) return '<p class="empty">No delivery zones are configured. New boundaries stay drafts until reviewed.</p>';
  return '<div class="table-wrap"><table><thead><tr><th>Zone</th><th>Locality</th><th>Status</th><th>Boundary</th><th>Action</th></tr></thead><tbody>'
    + zones.map((zone) => "<tr><td>" + esc(zone.name) + "</td><td>" + esc(zone.locality) + "</td><td>" + esc(zone.status)
      + "</td><td>" + esc((zone.boundary_geojson?.coordinates?.[0] || []).length) + " points</td><td>"
      + '<button class="btn" type="button" data-zone-edit="' + esc(zone.id) + '">Edit</button></td></tr>').join("")
    + "</tbody></table></div>";
}

function matchesLocationFilter(row, query, status) {
  return (!query || row.textContent.toLocaleLowerCase().includes(query))
    && (!status || row.dataset.verificationStatus === status);
}

function operationErrorMessage(error) {
  console.error("Campus location admin action failed", error);
  return error?.code === "42501"
    ? "You don't have permission to manage campus locations."
    : "The change couldn't be completed. Please try again.";
}

export async function renderAdminLocations({ supabase, root, mapService, onRefresh }) {
  disposeAdminLocations(root);
  const [locationResult, zoneResult] = await Promise.all([
    supabase.from("campus_locations").select("*").order("updated_at", { ascending: false }).limit(1000),
    supabase.from("campus_delivery_zones").select("*").order("updated_at", { ascending: false }).limit(250)
  ]);
  if (locationResult.error) {
    console.error("Campus location directory read failed", locationResult.error);
    throw new Error("Campus locations couldn't be loaded. Check your access and try again.");
  }
  if (zoneResult.error) {
    console.error("Campus delivery-zone read failed", zoneResult.error);
    throw new Error("Delivery zones couldn't be loaded. Check your access and try again.");
  }
  const locations = locationResult.data || [];
  const zones = zoneResult.data || [];
  const activeZones = zones.filter((zone) => zone.status === "active");
  const categories = Object.entries(CATEGORY_LABELS);

  root.innerHTML = '<section class="admin-locations-intro"><div><h2>Verified campus locations</h2><p class="sub">Only verified, active locations are visible on the public map. OpenStreetMap imports remain private until reviewed.</p></div>'
    + '<button class="btn" id="admin-load-osm-candidates" type="button">Load OpenStreetMap candidates</button></section>'
    + '<section class="section"><h2>Location editor</h2><p class="sub">Click the map to place a pin. Saving keeps the record unverified until its sources and location are reviewed.</p>'
    + '<form id="admin-location-form" class="form-grid">'
    + '<input name="id" type="hidden">'
    + '<div class="field"><label>Canonical name</label><input name="canonical_name" maxlength="180" required></div>'
    + '<div class="field"><label>Alternative names</label><input name="alternate_names" maxlength="500" placeholder="Alakahia, Alakohia"></div>'
    + '<div class="field"><label>Category</label><select name="category" required><option value="">Choose category</option>' + categories.map(([value, label]) => '<option value="' + value + '">' + esc(label) + "</option>").join("") + "</select></div>"
    + '<div class="field"><label>Subcategory</label><input name="subcategory" maxlength="80"></div>'
    + '<div class="field"><label>Latitude</label><input name="latitude" type="number" step="any" min="-90" max="90" required></div>'
    + '<div class="field"><label>Longitude</label><input name="longitude" type="number" step="any" min="-180" max="180" required></div>'
    + '<div class="field"><label>Address</label><input name="address" maxlength="300"></div>'
    + '<div class="field"><label>Locality</label><input name="locality" maxlength="120" required placeholder="Choba / Alakahia / Aluu"></div>'
    + '<div class="field"><label>Location scope</label><select name="location_scope" required><option value="">Choose scope</option><option value="on_campus">Inside UNIPORT</option><option value="off_campus">Off campus</option></select></div>'
    + '<div class="field"><label>Delivery zone</label><select name="delivery_zone_id"><option value="">No delivery zone assigned</option>' + activeZones.map((zone) => '<option value="' + esc(zone.id) + '">' + esc(zone.name) + " · " + esc(zone.locality) + "</option>").join("") + "</select></div>"
    + '<div class="field wide"><label>Description</label><textarea name="description" maxlength="1200"></textarea></div>'
    + '<div class="field"><label>Opening hours (source-confirmed)</label><input name="opening_hours" maxlength="500"></div>'
    + '<div class="field"><label>Public contact</label><input name="contact_info" maxlength="300"></div>'
    + '<div class="field"><label>OpenStreetMap type</label><select name="osm_type"><option value="">Not provided</option><option>node</option><option>way</option><option>relation</option></select></div>'
    + '<div class="field"><label>OpenStreetMap ID</label><input name="osm_id" maxlength="80"></div>'
    + '<div class="field wide"><label>Google Maps place ID (only if legitimately obtained)</label><input name="google_maps_place_id" maxlength="200"></div>'
    + '<div class="field wide"><label>Source references (JSON array of public URLs and verification notes)</label><textarea name="source_references" rows="4" required placeholder=\'[{"source":"OpenStreetMap","url":"https://www.openstreetmap.org/node/123"}]\'></textarea></div>'
    + '<div class="wide admin-location-map-wrap"><div id="admin-location-pin-map" class="admin-location-map" aria-label="Click to set location coordinates"></div><small>Location pin: click the map or adjust the coordinates above.</small></div>'
    + '<div class="wide toolbar"><button class="primary" type="submit">Save as unverified</button><button class="btn" type="button" id="admin-location-clear">Clear form</button><span id="admin-location-form-status" class="sub" role="status"></span></div></form></section>'
    + '<section class="section"><div class="admin-locations-intro"><div><h2>Location review queue</h2><p class="sub">Review sources before verifying. Merging is manual; same-name locations are not merged automatically.</p></div><button class="btn" id="admin-merge-locations" type="button">Merge selected into first</button></div>'
    + '<div class="admin-table-tools"><input id="admin-location-search" type="search" class="admin-table-search" placeholder="Search name, locality, address" aria-label="Search locations"><select id="admin-location-status" class="admin-table-status" aria-label="Filter locations"><option value="">All statuses</option><option>unverified</option><option>verified</option><option>rejected</option><option>merged</option></select></div>'
    + '<div class="table-wrap"><table><thead><tr><th>Location</th><th>Category</th><th>Locality / scope</th><th>Coordinates</th><th>Status</th><th>Sources</th><th>Actions</th></tr></thead><tbody id="admin-location-rows">'
    + (locations.length ? locations.map(renderLocationRow).join("") : '<tr><td colspan="7" class="empty">No locations yet.</td></tr>')
    + "</tbody></table></div></section>"
    + '<section class="section"><h2>Delivery-zone boundaries</h2><p class="sub">Draft boundaries do not qualify locations for delivery. Only activate a reviewed polygon for the approved launch coverage.</p>'
    + '<form id="admin-delivery-zone-form" class="form-grid"><input name="id" type="hidden"><div class="field"><label>Zone name</label><input name="name" required maxlength="120" placeholder="UNIPORT–Choba corridor"></div>'
    + '<div class="field"><label>Locality</label><input name="locality" required maxlength="120" placeholder="Choba, Alakahia, Aluu, Omuoko, Ogbogoro"></div>'
    + '<div class="field"><label>Status</label><select name="status"><option value="draft">Draft — not eligible for delivery</option><option value="active">Active — eligible coverage</option><option value="inactive">Inactive</option></select></div>'
    + '<div class="field wide"><label>GeoJSON Polygon boundary</label><textarea name="boundary_geojson" rows="5" required placeholder=\'{"type":"Polygon","coordinates":[[[6.9,4.88],[6.95,4.88],[6.95,4.93],[6.9,4.93],[6.9,4.88]]]}\'></textarea><small>Coordinates are [longitude, latitude]; the outer ring must be closed. Review the polygon before activating.</small></div>'
    + '<div class="wide toolbar"><button class="primary" type="submit">Save boundary</button><button class="btn" type="button" id="admin-zone-preview">Preview boundary</button><span id="admin-zone-form-status" class="sub" role="status"></span></div>'
    + '<div class="wide admin-location-map-wrap"><div id="admin-delivery-zone-map" class="admin-location-map" aria-label="Delivery zone preview map"></div></div></form>'
    + renderZones(zones) + "</section>";

  const form = root.querySelector("#admin-location-form");
  const mapNode = root.querySelector("#admin-location-pin-map");
  let pinMap = null;
  let pinMarker = null;
  const updateCoordinates = ({ lat, lng }) => {
    form.elements.latitude.value = lat.toFixed(7);
    form.elements.longitude.value = lng.toFixed(7);
  };
  if (window.L && mapNode) {
    pinMap = window.L.map(mapNode, { scrollWheelZoom: false }).setView([4.90, 6.93], 13);
    pinMap.setMaxBounds(window.L.latLngBounds([4.85, 6.86], [4.96, 6.99]).pad(0.35));
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors"
    }).addTo(pinMap);
    pinMap.on("click", (event) => {
      pinMarker = drawPin(pinMap, pinMarker, event.latlng.lat, event.latlng.lng, updateCoordinates);
      updateCoordinates(event.latlng);
    });
    form.elements.latitude.addEventListener("change", () => {
      pinMarker = drawPin(pinMap, pinMarker, form.elements.latitude.value, form.elements.longitude.value, updateCoordinates);
    });
    form.elements.longitude.addEventListener("change", () => {
      pinMarker = drawPin(pinMap, pinMarker, form.elements.latitude.value, form.elements.longitude.value, updateCoordinates);
    });
    window.requestAnimationFrame(() => pinMap.invalidateSize());
  }

  root.querySelector("#admin-location-clear").onclick = () => {
    form.reset();
    form.elements.id.value = "";
    if (pinMarker) pinMap?.removeLayer(pinMarker);
    pinMarker = null;
    root.querySelector("#admin-location-form-status").textContent = "";
  };
  root.querySelectorAll("[data-location-edit]").forEach((button) => {
    button.onclick = () => {
      const location = locations.find((item) => item.id === button.dataset.locationEdit);
      if (!location) return;
      Object.entries({
        id: location.id,
        canonical_name: location.canonical_name,
        alternate_names: (location.alternate_names || []).join(", "),
        category: location.category,
        subcategory: location.subcategory || "",
        latitude: location.latitude,
        longitude: location.longitude,
        address: location.address || "",
        locality: location.locality,
        location_scope: location.location_scope,
        delivery_zone_id: location.delivery_zone_id || "",
        description: location.description || "",
        opening_hours: location.opening_hours || "",
        contact_info: location.contact_info || "",
        osm_type: location.osm_type || "",
        osm_id: location.osm_id || "",
        google_maps_place_id: location.google_maps_place_id || "",
        source_references: JSON.stringify(location.source_references || [], null, 2)
      }).forEach(([name, value]) => { form.elements[name].value = value; });
      pinMarker = drawPin(pinMap, pinMarker, location.latitude, location.longitude, updateCoordinates);
      pinMap?.setView([location.latitude, location.longitude], 17);
      root.querySelector("#admin-location-form-status").textContent = "Editing this record will return it to unverified review.";
    };
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    let sources;
    try {
      sources = JSON.parse(String(data.get("source_references") || "[]"));
    } catch {
      root.querySelector("#admin-location-form-status").textContent = "Source references must be valid JSON.";
      return;
    }
    if (!Array.isArray(sources)) {
      root.querySelector("#admin-location-form-status").textContent = "Source references must be a JSON array.";
      return;
    }
    const { error } = await supabase.rpc("admin_save_campus_location", {
      p_location_id: data.get("id") || null,
      p_canonical_name: String(data.get("canonical_name")).trim(),
      p_alternate_names: String(data.get("alternate_names") || "").split(",").map((name) => name.trim()).filter(Boolean),
      p_category: data.get("category"),
      p_subcategory: String(data.get("subcategory") || "").trim() || null,
      p_latitude: Number(data.get("latitude")),
      p_longitude: Number(data.get("longitude")),
      p_address: String(data.get("address") || "").trim() || null,
      p_locality: String(data.get("locality")).trim(),
      p_location_scope: data.get("location_scope"),
      p_description: String(data.get("description") || "").trim() || null,
      p_opening_hours: String(data.get("opening_hours") || "").trim() || null,
      p_contact_info: String(data.get("contact_info") || "").trim() || null,
      p_source_references: sources,
      p_osm_type: data.get("osm_type") || null,
      p_osm_id: String(data.get("osm_id") || "").trim() || null,
      p_google_maps_place_id: String(data.get("google_maps_place_id") || "").trim() || null,
      p_delivery_zone_id: data.get("delivery_zone_id") || null
    });
    if (error) {
      root.querySelector("#admin-location-form-status").textContent = operationErrorMessage(error);
      return;
    }
    await onRefresh();
  };

  root.querySelectorAll("[data-location-review]").forEach((button) => {
    button.onclick = async () => {
      const location = locations.find((item) => item.id === button.dataset.locationId);
      if (!location || location.verification_status !== "unverified") return;
      if (button.dataset.locationReview === "verified" && !(location.source_references || []).length) {
        return alert("Add at least one source reference before verifying this location.");
      }
      if (!confirm((button.dataset.locationReview === "verified" ? "Verify" : "Reject") + " " + location.canonical_name + " after reviewing its sources and pin?")) return;
      const note = prompt("Review note (optional, max 1,200 characters):");
      if (note === null) return;
      const { error } = await supabase.rpc("admin_review_campus_location", {
        p_location_id: location.id,
        p_decision: button.dataset.locationReview,
        p_reviewer_note: note.trim() || null
      });
      if (error) return alert(operationErrorMessage(error));
      await onRefresh();
    };
  });
  root.querySelectorAll("[data-location-active]").forEach((button) => {
    button.onclick = async () => {
      const next = button.dataset.active !== "true";
      if (!confirm((next ? "Activate " : "Deactivate ") + "this verified location?")) return;
      const { error } = await supabase.rpc("admin_set_campus_location_active", {
        p_location_id: button.dataset.locationActive,
        p_is_active: next
      });
      if (error) return alert(operationErrorMessage(error));
      await onRefresh();
    };
  });
  root.querySelector("#admin-merge-locations").onclick = async () => {
    const selected = [...root.querySelectorAll("[data-location-merge]:checked")].map((input) => input.dataset.locationMerge);
    if (selected.length !== 2) return alert("Select exactly two records. The first selected record will remain canonical.");
    const primary = locations.find((item) => item.id === selected[0]);
    const duplicate = locations.find((item) => item.id === selected[1]);
    if (!primary || !duplicate) return;
    if (!confirm("Merge " + duplicate.canonical_name + " into " + primary.canonical_name + "? Review their sources and coordinates first. The canonical location will return to unverified status.")) return;
    const note = prompt("Why are these two records the same physical place? (optional, max 1,200 characters):");
    if (note === null) return;
    const { error } = await supabase.rpc("admin_merge_campus_locations", {
      p_primary_id: primary.id,
      p_duplicate_id: duplicate.id,
      p_reviewer_note: note.trim() || null
    });
    if (error) return alert(operationErrorMessage(error));
    await onRefresh();
  };

  const search = root.querySelector("#admin-location-search");
  const status = root.querySelector("#admin-location-status");
  const locationRows = [...root.querySelectorAll("#admin-location-rows tr")];
  const applyFilter = () => {
    const query = search.value.trim().toLocaleLowerCase();
    locationRows.forEach((row) => {
      row.hidden = !matchesLocationFilter(row, query, status.value);
    });
  };
  search.addEventListener("input", applyFilter);
  status.addEventListener("change", applyFilter);

  const zoneForm = root.querySelector("#admin-delivery-zone-form");
  const zoneMapNode = root.querySelector("#admin-delivery-zone-map");
  let zoneMap = null;
  let zonePreview = null;
  if (window.L && zoneMapNode) {
    zoneMap = window.L.map(zoneMapNode, { scrollWheelZoom: false }).setView([4.90, 6.93], 13);
    zoneMap.setMaxBounds(window.L.latLngBounds([4.85, 6.86], [4.96, 6.99]).pad(0.35));
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors"
    }).addTo(zoneMap);
    window.requestAnimationFrame(() => zoneMap.invalidateSize());
  }
  const pageHideCleanup = () => disposeAdminLocations(root);
  locationPageCleanups.set(root, () => {
    pinMap?.remove();
    zoneMap?.remove();
    window.removeEventListener("pagehide", pageHideCleanup);
  });
  window.addEventListener("pagehide", pageHideCleanup, { once: true });
  root.querySelectorAll("[data-zone-edit]").forEach((button) => {
    button.onclick = () => {
      const zone = zones.find((item) => item.id === button.dataset.zoneEdit);
      if (!zone) return;
      zoneForm.elements.id.value = zone.id;
      zoneForm.elements.name.value = zone.name;
      zoneForm.elements.locality.value = zone.locality;
      zoneForm.elements.status.value = zone.status;
      zoneForm.elements.boundary_geojson.value = JSON.stringify(zone.boundary_geojson, null, 2);
      root.querySelector("#admin-zone-form-status").textContent = "Review the boundary before activation.";
      root.querySelector("#admin-zone-preview").click();
    };
  });
  root.querySelector("#admin-zone-preview").onclick = () => {
    let boundary;
    try {
      boundary = JSON.parse(zoneForm.elements.boundary_geojson.value);
    } catch {
      root.querySelector("#admin-zone-form-status").textContent = "Enter valid GeoJSON to preview the boundary.";
      return;
    }
    if (!zoneMap || boundary?.type !== "Polygon") {
      root.querySelector("#admin-zone-form-status").textContent = "Enter a Polygon boundary to preview.";
      return;
    }
    if (zonePreview) zoneMap.removeLayer(zonePreview);
    zonePreview = window.L.geoJSON(boundary, { style: { color: "#C8FF45", weight: 3 } }).addTo(zoneMap);
    zoneMap.fitBounds(zonePreview.getBounds().pad(0.1));
    root.querySelector("#admin-zone-form-status").textContent = "Boundary preview only; not yet saved.";
  };
  zoneForm.onsubmit = async (event) => {
    event.preventDefault();
    let boundary;
    try {
      boundary = JSON.parse(zoneForm.elements.boundary_geojson.value);
    } catch {
      root.querySelector("#admin-zone-form-status").textContent = "Boundary must be valid GeoJSON.";
      return;
    }
    const statusValue = zoneForm.elements.status.value;
    if (statusValue === "active" && !confirm("Activate this reviewed boundary for delivery eligibility?")) return;
    const { error } = await supabase.rpc("admin_save_campus_delivery_zone", {
      p_zone_id: zoneForm.elements.id.value || null,
      p_name: zoneForm.elements.name.value.trim(),
      p_locality: zoneForm.elements.locality.value.trim(),
      p_boundary_geojson: boundary,
      p_status: statusValue
    });
    if (error) {
      root.querySelector("#admin-zone-form-status").textContent = operationErrorMessage(error);
      return;
    }
    await onRefresh();
  };

  const candidateButton = root.querySelector("#admin-load-osm-candidates");
  const candidateStatus = document.createElement("section");
  candidateStatus.className = "section admin-osm-candidates";
  candidateStatus.id = "admin-osm-candidates";
  candidateButton.closest(".admin-locations-intro").after(candidateStatus);
  candidateButton.onclick = async () => {
    candidateButton.disabled = true;
    candidateButton.textContent = "Loading candidates…";
    candidateStatus.innerHTML = '<p class="sub">Loading OpenStreetMap candidates. These are not verified and will remain private until reviewed.</p>';
    try {
      const candidates = await mapService.loadOpenStreetMapCandidates();
      candidateStatus.innerHTML = "<h2>OpenStreetMap candidates</h2><p class=\"sub\">Provider listings only. Confirm each place independently before saving or approving.</p>"
        + (candidates.length ? '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Provider category</th><th>Coordinates</th><th>Source</th><th>Action</th></tr></thead><tbody>'
          + candidates.map((candidate, index) => {
            const duplicate = locations.find((location) => possibleDuplicate(location, candidate));
            const warning = duplicate
              ? '<small class="admin-location-duplicate-warning">Possible name match: ' + esc(duplicate.canonical_name) + " · " + esc(duplicate.locality) + ". Compare sources and coordinates before adding; names alone do not prove identity.</small>"
              : "";
            return "<tr><td>" + esc(candidate.name) + warning + "</td><td>" + esc((candidate.categories || []).join(", ")) + "</td><td>" + esc(candidate.lat.toFixed(5) + ", " + candidate.lon.toFixed(5)) + "</td><td>"
            + (candidate.sourceUrl ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(candidate.sourceUrl) + '">OpenStreetMap ↗</a>' : "No object reference")
            + '</td><td><button class="btn" type="button" data-osm-candidate="' + index + '">Review this place</button></td></tr>';
          }).join("")
          + "</tbody></table></div>" : '<p class="empty">No named candidates were returned in the configured corridor.</p>');
      candidateStatus.querySelectorAll("[data-osm-candidate]").forEach((button) => {
        button.onclick = () => {
          const candidate = candidates[Number(button.dataset.osmCandidate)];
          if (!candidate) return;
          form.reset();
          form.elements.id.value = "";
          form.elements.canonical_name.value = candidate.name;
          form.elements.category.value = categoryFromCandidate(candidate);
          form.elements.latitude.value = candidate.lat.toFixed(7);
          form.elements.longitude.value = candidate.lon.toFixed(7);
          form.elements.address.value = candidate.address || "";
          form.elements.source_references.value = JSON.stringify(candidate.sourceReferences || [], null, 2);
          form.elements.osm_type.value = candidate.osmType || "";
          form.elements.osm_id.value = candidate.osmId || "";
          pinMarker = drawPin(pinMap, pinMarker, candidate.lat, candidate.lon, updateCoordinates);
          pinMap?.setView([candidate.lat, candidate.lon], 17);
          root.querySelector("#admin-location-form-status").textContent = "Confirm locality, campus scope and source before saving.";
          form.scrollIntoView({ behavior: "smooth", block: "start" });
        };
      });
    } catch (error) {
      console.error("OpenStreetMap candidate request failed", error);
      candidateStatus.innerHTML = '<p class="empty">OpenStreetMap candidates are temporarily unavailable. Please try again later.</p>';
    } finally {
      candidateButton.disabled = false;
      candidateButton.textContent = "Reload OpenStreetMap candidates";
    }
  };
}
