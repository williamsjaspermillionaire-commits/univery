# Third-party notices

## historical reference only

The Sketchfab C-17 model was tested during development but is no longer embedded in the UNIVERY homepage. The Mint-hosted in-page model-viewer aircraft was also used in a previous implementation. The current homepage aircraft, parcel, canopy and landing platform are original procedural Three.js geometry. This historical reference is retained for development traceability only; it is not a current website dependency.

## Three.js

The public-home 3D scene uses Three.js, distributed under the MIT license. The original license text is included in the installed package and ships with the site at `/third-party/three-MIT.txt`.

The homepage sky photograph in public/flight-sky.jpg is a local copy of the existing [Unsplash image](https://images.unsplash.com/photo-1761981532566-81ddefb41639), used under the [Unsplash License](https://unsplash.com/license).

Manrope variable font is self-hosted under the SIL Open Font License. The license is in public/fonts/Manrope-OFL.txt. Source https://github.com/google/fonts/tree/main/ofl/manrope.

The map uses locally bundled Leaflet 1.9.4 under the BSD 2-Clause license, provided at `/third-party/leaflet-BSD-2-Clause.txt`. OpenStreetMap contributor attribution and a report-map-issue link remain visible on the map. Public standard tiles are used for interactive viewport display under https://operations.osmfoundation.org/policies/tiles/ with normal browser caching and referrer identification. They are not prefetched for offline use. Geoapify remains an optional configured raster/routing provider.

BlurHash 2.0.5 is used under the MIT license for a single low-resolution placeholder derived from the existing local campus-library photograph. Its upstream license is provided at `/third-party/blurhash-LICENSE.txt`. Remote photographs retain their existing Unsplash source links and credits. The social sharing card is original UNIVERY SVG artwork, rendered to PNG for crawler compatibility.

Google Auth Library for Node.js (google-auth-library 11.4.1) is used on the server for established Google OAuth authentication. Apache-2.0 license: https://github.com/googleapis/google-auth-library-nodejs/blob/main/LICENSE . It is not bundled into the browser.
