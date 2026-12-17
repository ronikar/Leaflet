# Rotate Leaflet Map

Leaflet 1.9.4 with map rotation. The same code is also published as [`leaflet-rotate-map`](https://www.npmjs.com/package/leaflet-rotate-map).

## Install

```sh
npm install @ronikar/leaflet-rotate-map
```

```js
import L from '@ronikar/leaflet-rotate-map';
import '@ronikar/leaflet-rotate-map/leaflet.css';
```

Or from a CDN:

```html
<link rel="stylesheet" href="https://unpkg.com/@ronikar/leaflet-rotate-map@0.4/leaflet.css">
<script src="https://unpkg.com/@ronikar/leaflet-rotate-map@0.4/leaflet.js"></script>
```

## Usage

```js
const map = L.map('map', { rotate: true }).setView([51.505, -0.09], 13); // rotate: true is required
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

map.setBearing(45);           // rotate the map 45° clockwise
map.getBearing();             // 45
map.getCircumscribedBounds(); // bounds that cover the whole rotated view
```

Try the [demo](https://unpkg.com/@ronikar/leaflet-rotate-map@0.4/examples/index.html).

TypeScript types are included. If your code only imports `leaflet` (e.g. react-leaflet), add `import '@ronikar/leaflet-rotate-map';` once for the types, and set the bundler alias below so it runs.

## With a bundler

**Marker icons.** As with Leaflet, bundlers break the default icon path. Set the icon URLs yourself:

```js
import iconUrl from '@ronikar/leaflet-rotate-map/images/marker-icon.png';
import iconRetinaUrl from '@ronikar/leaflet-rotate-map/images/marker-icon-2x.png';
import shadowUrl from '@ronikar/leaflet-rotate-map/images/marker-shadow.png';

L.Icon.Default.imagePath = '';
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });
```

**Leaflet plugins** (and react-leaflet). Plugins import `leaflet`, which adds a second copy of Leaflet. Point `leaflet` at this package in the bundler config (not in tsconfig `paths`):

```js
// vite.config.js
export default {
  resolve: { alias: [{ find: /^leaflet$/, replacement: '@ronikar/leaflet-rotate-map' }] },
};

// webpack.config.js
module.exports = {
  resolve: { alias: { leaflet$: '@ronikar/leaflet-rotate-map' } },
};
```
