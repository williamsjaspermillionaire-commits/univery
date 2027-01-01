import test from "node:test";
import assert from "node:assert/strict";
import { CAMPUS_PLACE_BOUNDS, campusDirectoryErrorMessage, campusMarkerGroupKind, campusPlaceMatches, createMapService, normalizeCampusFallbackItems, normalizeCampusPlaceFeature, projectCampusPoint, clampCampusMapCenter, campusMinimumZoom, campusRasterTiles } from "../src/services/map.mjs";

test("map remains bounded to the Choba launch corridor", () => {
  assert.deepEqual(CAMPUS_PLACE_BOUNDS, { west: 6.86, south: 4.85, east: 6.99, north: 4.96 });
});

test("campus map errors explain availability without exposing backend messages", () => {
  const missingTable = campusDirectoryErrorMessage({
    code: "PGRST205",
    message: "Could not find table 'public.campus_locations' in the schema cache"
  });
  assert.match(missingTable, /directory isn't available yet/i);
  assert.doesNotMatch(missingTable, /PGRST205|schema cache|campus_locations/i);
  assert.match(campusDirectoryErrorMessage({ code: "42501" }), /couldn't be accessed/i);
});

test("Geoapify candidates normalize source identities and reject unusable places", () => {
  const place = normalizeCampusPlaceFeature({
    id: "feature-1",
    properties: {
      place_id: "osm-place-1",
      name: "Donald E. U. Ekong Library",
      categories: ["education.library"],
      formatted: "University of Port Harcourt, Choba",
      datasource: { raw: { osm_type: "way", osm_id: 12345 } }
    },
    geometry: { type: "Point", coordinates: [6.911, 4.895] }
  });
  assert.deepEqual(place, {
    id: "osm-place-1",
    kind: "place",
    name: "Donald E. U. Ekong Library",
    categories: ["education.library"],
    address: "University of Port Harcourt, Choba",
    osmType: "way",
    osmId: "12345",
    sourceUrl: "https://www.openstreetmap.org/way/12345",
    sourceReferences: [{ source: "OpenStreetMap", url: "https://www.openstreetmap.org/way/12345" }],
    lat: 4.895,
    lon: 6.911
  });
  assert.equal(normalizeCampusPlaceFeature({ properties: {}, geometry: { coordinates: [6.91, 4.89] } }), null);
  assert.equal(normalizeCampusPlaceFeature({ properties: { address_line1: "Unlabeled street" }, geometry: { coordinates: [6.91, 4.89] } }), null);
});

test("map center is clamped so panning cannot leave the campus bounds", () => {
  const center = clampCampusMapCenter({ lat: 8, lon: 9 }, 14, 360, 640);
  assert.ok(center.lat <= CAMPUS_PLACE_BOUNDS.north && center.lat >= CAMPUS_PLACE_BOUNDS.south);
  assert.ok(center.lon <= CAMPUS_PLACE_BOUNDS.east && center.lon >= CAMPUS_PLACE_BOUNDS.west);
  const centered = clampCampusMapCenter({ lat: 4.9, lon: 6.91 }, 14, 360, 640);
  assert.ok(centered.lat <= CAMPUS_PLACE_BOUNDS.north && centered.lat >= CAMPUS_PLACE_BOUNDS.south);
  assert.ok(centered.lon <= CAMPUS_PLACE_BOUNDS.east && centered.lon >= CAMPUS_PLACE_BOUNDS.west);
});

test("fallback map projects geographic coordinates using Web Mercator world pixels", () => {
  const west = projectCampusPoint(4.9, 6.86, 14);
  const east = projectCampusPoint(4.9, 6.99, 14);
  const north = projectCampusPoint(4.96, 6.91, 14);
  const south = projectCampusPoint(4.85, 6.91, 14);
  assert.ok(east.x > west.x, "east longitude must project to the right");
  assert.ok(south.y > north.y, "south latitude must project lower on screen");
  assert.ok(Math.abs(east.x - west.x) > 1000, "campus longitude span should have a real projected distance");
});

test("compatibility fallback normalizes both public and merchant coordinates and rejects out-of-bounds rows", () => {
  const items = normalizeCampusFallbackItems([
    { id: "public-1", name: "Library", latitude: 4.895, longitude: 6.911 },
    { id: "public-outside", name: "Outside", lat: 4.9, lon: 7.2 }
  ], [
    { id: "store-1", name: "UNIVERY Store", latitude: 4.88, longitude: 6.95 },
    { id: "store-no-gps", name: "No GPS", latitude: null, longitude: null }
  ]);
  assert.deepEqual(items.map(({ id, kind, lat, lon }) => ({ id, kind, lat, lon })), [
    { id: "public-1", kind: "place", lat: 4.895, lon: 6.911 },
    { id: "store-1", kind: "business", lat: 4.88, lon: 6.95 }
  ]);
});

test("public map loads only active verified database locations inside the service bounds", async () => {
  const calls = [];
  const rows = [
    { id: "verified-library", canonical_name: "Donald E. U. Ekong Library", alternate_names: ["Ekong Library"], category: "university_building", subcategory: "library", latitude: 4.895, longitude: 6.911, address: "UNIPORT", locality: "Choba", location_scope: "on_campus", source_references: [{ source: "UNIPORT", url: "https://www.uniport.edu.ng/" }], delivery_zone_id: null },
    { id: "outside", canonical_name: "Outside place", alternate_names: [], category: "public_landmark", latitude: 4.9, longitude: 7.2, address: null, locality: "Other", location_scope: "off_campus", source_references: [], delivery_zone_id: null }
  ];
  const client = {
    from(table) {
      calls.push({ table, filters: [] });
      const call = calls[calls.length - 1];
      const query = {
        select(columns) { call.columns = columns; return query; },
        eq(column, value) { call.filters.push([column, value]); return query; },
        gte(column, value) { call.filters.push([column, ">=", value]); return query; },
        lte(column, value) { call.filters.push([column, "<=", value]); return query; },
        order() { return query; },
        range(from, to) { call.range = [from, to]; return Promise.resolve({ data: rows, error: null }); }
      };
      return query;
    }
  };
  const service = createMapService({ client });
  const results = await service.loadCampusPlaces();

  assert.equal(results.length, 1);
  assert.equal(results[0].name, "Donald E. U. Ekong Library");
  assert.deepEqual(results[0].alternateNames, ["Ekong Library"]);
  assert.deepEqual(calls[0].filters.slice(0, 2), [["verification_status", "verified"], ["is_active", true]]);
  assert.deepEqual(calls[0].range, [0, 499]);
  assert.equal(calls[0].table, "campus_locations");
  assert.equal((await service.loadCampusPlaces()).length, 1);
  assert.equal(calls.length, 1);
});

test("public location queries page past the default backend row limit", async () => {
  const rows = Array.from({ length: 501 }, (_, index) => ({
    id: "place-" + index,
    canonical_name: "Place " + index,
    alternate_names: [],
    category: "public_landmark",
    latitude: 4.86 + index / 10000,
    longitude: 6.87,
    locality: "Choba",
    location_scope: "off_campus",
    source_references: []
  }));
  const ranges = [];
  const client = {
    from() {
      const query = {
        select() { return query; },
        eq() { return query; },
        gte() { return query; },
        lte() { return query; },
        order() { return query; },
        range(from, to) {
          ranges.push([from, to]);
          return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
        }
      };
      return query;
    }
  };
  const results = await createMapService({ client }).loadCampusPlaces();

  assert.equal(results.length, 501);
  assert.deepEqual(ranges, [[0, 499], [500, 999]]);
});

test("public map loads only active delivery-zone boundaries", async () => {
  const filters = [];
  const zone = { id: "zone-1", name: "Choba", locality: "Choba", boundary_geojson: { type: "Polygon", coordinates: [] } };
  const client = {
    from(table) {
      assert.equal(table, "campus_delivery_zones");
      const query = {
        select() { return query; },
        eq(column, value) { filters.push([column, value]); return query; },
        order() { return Promise.resolve({ data: [zone], error: null }); }
      };
      return query;
    }
  };

  assert.deepEqual(await createMapService({ client }).loadActiveDeliveryZones(), [zone]);
  assert.deepEqual(filters, [["status", "active"]]);
});

test("admin candidate lookup deduplicates provider IDs and keeps outside-boundary pins private", async () => {
  const calls = [];
  const service = createMapService({
    apiKey: "restricted-browser-key",
    fetchImpl: async (url) => {
      calls.push(new URL(url));
      return {
        ok: true,
        json: async () => ({
          features: [
            { type: "Feature", properties: { place_id: "osm-place-1", name: "Donald E. U. Ekong Library", categories: ["education.library"], datasource: { raw: { osm_type: "way", osm_id: 12345 } } }, geometry: { coordinates: [6.911, 4.895] } },
            { type: "Feature", properties: { place_id: "osm-place-1", name: "Duplicate feature", categories: ["education.library"] }, geometry: { coordinates: [6.911, 4.895] } },
            { type: "Feature", properties: { place_id: "different-provider-id", name: "Same OSM object", categories: ["education.library"], datasource: { raw: { osm_type: "way", osm_id: 12345 } } }, geometry: { coordinates: [6.911, 4.895] } },
            { type: "Feature", properties: { place_id: "outside", name: "Outside area", categories: ["education.school"] }, geometry: { coordinates: [7.2, 4.9] } }
          ]
        })
      };
    }
  });
  const candidates = await service.loadOpenStreetMapCandidates();
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].osmId, "12345");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].searchParams.get("categories").includes("education"), true);
  assert.equal(calls[1].searchParams.get("categories").includes("commercial"), true);
  assert.equal((await service.loadOpenStreetMapCandidates()).length, 1);
  assert.equal(calls.length, 2);
});

test("campus directory filters mapped POIs by category and search without including other campuses", () => {
  const library = {
    kind: "place",
    name: "Donald Ekong Library",
    address: "Choba",
    categories: ["education.library"]
  };
  const guestHouse = {
    kind: "place",
    name: "Choba Guest House",
    address: "Alakahia",
    categories: ["accommodation.guest_house"]
  };
  const business = {
    kind: "business",
    name: "UNIVERY Campus Kitchen",
    address: "Choba",
    categories: ["commercial"]
  };
  const supermarket = {
    kind: "place",
    name: "Choba Market",
    categories: ["grocery_supermarket"]
  };

  assert.equal(campusPlaceMatches(library, "library", "ekong"), true);
  assert.equal(campusPlaceMatches({ ...library, alternateNames: ["Ekong Memorial Library"] }, "all", "memorial"), true);
  assert.equal(campusPlaceMatches(library, "academic", ""), false);
  assert.equal(campusPlaceMatches(guestHouse, "accommodation", "alakahia"), true);
  assert.equal(campusPlaceMatches(business, "businesses", "kitchen"), true);
  assert.equal(campusPlaceMatches(supermarket, "groceries", ""), true);
  assert.equal(campusPlaceMatches(guestHouse, "food", ""), false);
});

test("map marker groups retain distinct public-place and UNIVERY-store identity", () => {
  assert.equal(campusMarkerGroupKind([{ kind: "business" }, { kind: "business" }]), "business");
  assert.equal(campusMarkerGroupKind([{ kind: "place" }, { kind: "place" }]), "place");
  assert.equal(campusMarkerGroupKind([{ kind: "business" }, { kind: "place" }]), "place");
});

test("walking directions use Geoapify routing with the requested coordinates", async () => {
  let requestUrl;
  const service = createMapService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestUrl = new URL(url);
      return { ok: true, json: async () => ({ features: [{ properties: { distance: 850, time: 600 } }] }) };
    }
  });

  await service.routeBetween({ lat: 4.9, lon: 6.9 }, { lat: 4.91, lon: 6.92 }, "walk");

  assert.equal(requestUrl.pathname, "/v1/routing");
  assert.equal(requestUrl.searchParams.get("mode"), "walk");
  assert.equal(requestUrl.searchParams.get("waypoints"), "4.9,6.9|4.91,6.92");
  assert.equal(requestUrl.searchParams.get("format"), "geojson");
});

test("campus directions pass through all requested travel profiles", async () => {
  const requestedModes = [];
  const service = createMapService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestedModes.push(new URL(url).searchParams.get("mode"));
      return { ok: true, json: async () => ({ features: [{ properties: { distance: 500, time: 300 } }] }) };
    }
  });
  const modes = ["walk", "bicycle", "motorcycle", "bus"];
  for (const [index, mode] of modes.entries()) {
    await service.routeBetween(
      { lat: 4.9 + index / 1000, lon: 6.9 },
      { lat: 4.91, lon: 6.92 },
      mode
    );
  }
  assert.deepEqual(requestedModes, modes);
});

test("campus map exposes in-app and Google directions for multiple travel modes", async () => {
  const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../src/services/map.mjs", import.meta.url), "utf8"));
  for (const mode of ["walk", "bicycle", "motorcycle", "bus"]) {
    assert.ok(source.includes('value: "' + mode + '"'));
  }
  assert.match(source, /function showDirectionsChooser\(item\)/);
  assert.match(source, /univery-map-directions-overlay/);
  assert.match(source, /showDirectionsOverlay\(panel\)/);
  assert.match(source, /marker\.on\("click", \(\) => \{/);
  assert.match(source, /googleLink\.href = googleMapsDirectionsLink/);
  assert.doesNotMatch(source, /marker\.on\("click", \(\) => window\.App\?\.openMerchant/);
  assert.match(source, /storeButton\.textContent = "View store"/);
  assert.match(source, /Route in UNIVERY/);
  assert.match(source, /googleMapsDirectionsLink\(item, select\.value\)/);
  assert.match(source, /activeRoute\?\.features\?\.length/);
  assert.match(source, /navigator\.geolocation\.getCurrentPosition/);
});

test("walking directions request turn-by-turn instructions in English", async () => {
  let requestUrl;
  const service = createMapService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestUrl = new URL(url);
      return { ok: true, json: async () => ({ features: [{ properties: { legs: [{ steps: [{ instruction: { text: "Continue ahead." } }] }] } }] }) };
    }
  });

  await service.routeBetween({ lat: 4.9, lon: 6.9 }, { lat: 4.91, lon: 6.92 }, "walk", "instruction_details");

  assert.equal(requestUrl.searchParams.get("details"), "instruction_details");
  assert.equal(requestUrl.searchParams.get("lang"), "en");
  assert.equal(requestUrl.searchParams.get("mode"), "walk");
});

test("public location lookup reports missing directory configuration and admin import surfaces provider failures", async () => {
  const missingClient = createMapService({ fetchImpl: async () => assert.fail("must not request without a client") });
  await assert.rejects(missingClient.loadCampusPlaces(), /verified campus location directory/i);

  const failed = createMapService({
    apiKey: "test-key",
    fetchImpl: async () => ({ ok: false, json: async () => ({ message: "Quota exceeded" }) })
  });
  await assert.rejects(failed.loadOpenStreetMapCandidates(), /Quota exceeded/);
});


test("customer campus map applies hard pan bounds to the Choba area", async () => {
  const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../src/services/map.mjs", import.meta.url), "utf8"));
  assert.match(source, /map\.setMaxBounds\(areaBounds,/);
  assert.match(source, /maxBoundsViscosity: 1/);
  assert.doesNotMatch(source, /setMaxBoundsViscosity/);
});

test("campus map has a coordinate-projected tile fallback when Leaflet is unavailable", async () => {
  const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../src/services/map.mjs", import.meta.url), "utf8"));
  assert.match(source, /function mountEmbeddedMapFallback/);
  assert.match(source, /projectCampusPoint\(item\.lat, item\.lon, zoom\)/);
  assert.doesNotMatch(source, /basemaps\.cartocdn\.com/);
  assert.match(source, /campusRasterTiles/);
  assert.doesNotMatch(source, /openstreetmap\.org\/export\/embed\.html/);
  assert.match(source, /Street map unavailable/);
  assert.match(source, /async function mountCampusMapFallback[\s\S]*?places = await loadCampusPlaces\(\)/);
  assert.match(source, /if \(!window\.L\)/);
});

test("street maps use bundled Leaflet and keyless OSM raster without WebGL", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../src/services/map.mjs", import.meta.url), "utf8");
  const loader = await fs.readFile(new URL("../src/main.js", import.meta.url), "utf8");
  const libraries = await fs.readFile(new URL("../src/map-libraries.js", import.meta.url), "utf8");
  assert.match(source, /https:\/\/tile\.openstreetmap\.org\/\{z\}\/\{x\}\/\{y\}\.png/);
  assert.match(source, /L\.tileLayer/);
  assert.doesNotMatch(source + libraries, /maplibre|WebGLRenderingContext/);
  assert.match(source, /keepBuffer: 0/);
  assert.match(source, /strict-origin-when-cross-origin/);
  assert.match(source, /openstreetmap\.org\/copyright/);
  assert.match(source, /openstreetmap\.org\/fixthemap/);
  assert.match(loader, /import\("\.\/map-libraries\.js"\)/);
  assert.doesNotMatch(loader, /cdn.jsdelivr|unpkg.com|cdnjs/);
});

test("Leaflet marker and pane CSS is served locally, not from a tracking-blocked CDN", async () => {
  const fs = await import("node:fs/promises");
  const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
  const leafletCss = await fs.readFile(new URL("../public/vendor/leaflet-1.9.4.css", import.meta.url), "utf8");
  assert.ok(html.includes('href="/vendor/leaflet-1.9.4.css"'));
  assert.doesNotMatch(html, /cdnjs\\.cloudflare\\.com/);
  assert.ok(leafletCss.includes(".leaflet-marker-pane"));
  assert.ok(leafletCss.includes(".leaflet-container"));
});


test("the campus fallback keeps street scale and allows centers to move at street zoom",()=>{
  const requested={lat:4.9,lon:6.92};
  const center=clampCampusMapCenter(requested,17,390,520);
  assert.ok(Math.abs(center.lat-requested.lat)<1e-8);
  assert.ok(Math.abs(center.lon-requested.lon)<1e-8);
  const next=clampCampusMapCenter({lat:4.904,lon:6.924},17,390,520);
  assert.notDeepEqual(next,center);
  const z=campusMinimumZoom(1100,520);
  const nw=projectCampusPoint(CAMPUS_PLACE_BOUNDS.north,CAMPUS_PLACE_BOUNDS.west,z);
  const se=projectCampusPoint(CAMPUS_PLACE_BOUNDS.south,CAMPUS_PLACE_BOUNDS.east,z);
  assert.ok(se.x-nw.x>=1100 && se.y-nw.y>=520);
});

test("default street maps need no key and an optional configured provider is explicit", () => {
  const osm = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  assert.equal(campusRasterTiles(), osm);
  assert.equal(campusRasterTiles('  '), osm);
  assert.equal(campusRasterTiles('qa&only'), osm);
  assert.equal(campusRasterTiles('', 'geoapify'), osm);
  assert.equal(campusRasterTiles('qa&only', 'unknown'), osm);
  assert.match(campusRasterTiles('qa&only', 'geoapify'), /apiKey=qa%26only$/);
});
