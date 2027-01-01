// The street map uses a locally bundled 2D renderer and needs no WebGL or API key.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
export function installMapLibraries() {
  window.L = L;
  return L;
}
