// Versioned local bundles keep map startup independent of third-party CDNs.
import L from 'leaflet';
import * as maplibregl from 'maplibre-gl';
import {maplibreGL} from '@maplibre/maplibre-gl-leaflet';
import 'leaflet/dist/leaflet.css';
import 'maplibre-gl/dist/maplibre-gl.css';
export function installMapLibraries() {
  L.maplibreGL=maplibreGL;
  window.L=L;
  window.maplibregl=maplibregl;
  return L;
}
