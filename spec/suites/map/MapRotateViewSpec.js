// What the map reports about its own view once it has been rotated, checked
// against what the DOM actually draws.
describe("Map.Rotate view state", function () {
	var container,
	    map;

	var WIDTH = 800,
	    HEIGHT = 600,
	    CENTER = [51.505, -0.09],
	    ZOOM = 13;

	// Markers snap to whole layer pixels: half a pixel per axis, plus layout rounding.
	var SNAP = 1;

	// Container point where the centre of `el` is actually drawn.
	function renderedCentre(el) {
		var box = el.getBoundingClientRect(),
		    origin = container.getBoundingClientRect();

		return L.point(
			box.left + box.width / 2 - origin.left,
			box.top + box.height / 2 - origin.top);
	}

	// A borderless icon centred on its latlng. Not aligned vertically, so that
	// under rotation it turns about its centre rather than its corner.
	function addProbe(latlng) {
		return L.marker(latlng, {
			icon: L.divIcon({className: '', iconSize: [10, 10]}),
			alignedVertically: false
		}).addTo(map);
	}

	beforeEach(function () {
		container = createContainer(WIDTH + 'px', HEIGHT + 'px');
		map = L.map(container, {rotate: true});
		map.setView(CENTER, ZOOM);
	});

	afterEach(function () {
		removeMapContainer(map, container);
		map = container = null;
	});

	describe("#getCenter", function () {
		// Pans the map pane back to (0, 0), where getCenter() may answer from the
		// centre it cached on the last setView. The two pans were made at
		// different bearings, so they do not cancel: the view ends up 200-283px
		// away from that centre.
		function panAtTwoBearings(bearing) {
			map.setBearing(90);
			map.panBy([200, 0], {animate: false});
			map.setBearing(bearing);
			map.panBy([-200, 0], {animate: false});

			// Otherwise the cache is not consulted and this would test nothing.
			expect(map._getMapPanePos()).to.eql(L.point(0, 0));
		}

		it.skipIfNo3d("draws getCenter() in the middle of the viewport once back north", function () {
			panAtTwoBearings(0);

			expect(renderedCentre(addProbe(map.getCenter())._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
		});

		it.skipIfNo3d("draws getCenter() in the middle of the viewport while rotated", function () {
			panAtTwoBearings(30);

			expect(renderedCentre(addProbe(map.getCenter())._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
		});

		it.skipIfNo3d("keeps the middle of the viewport in place on setZoom", function () {
			panAtTwoBearings(0);

			var probe = addProbe(map.containerPointToLatLng([WIDTH / 2, HEIGHT / 2]));
			expect(renderedCentre(probe._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);

			map.setZoom(ZOOM + 1, {animate: false});

			expect(renderedCentre(probe._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
		});

		// A turn about the middle of the viewport does not move the centre, so it
		// must not cost getCenter() its exact value either. Recomputed from the
		// snapped pixel origin instead, the centre is off by up to half a pixel,
		// which later zooms magnify: thousands of pixels by zoom 16.
		it.skipIfNo3d("keeps the exact centre through setBearing() when not panned", function () {
			var center = L.latLng(10.123456, 20.654321);
			map.setView(center, 3);

			map.setBearing(45);
			map.setBearing(0);

			expect(map.getCenter()).to.eql(center);

			map.setZoom(16, {animate: false});

			expect(renderedCentre(addProbe(center)._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
		});

		// GridLayer loads tiles around getCenter() on every moveend.
		it.skipIfNo3d("keeps GridLayer tiles over the whole viewport", function () {
			var grid = L.gridLayer();
			grid.createTile = function () {
				return document.createElement('div');
			};
			grid.addTo(map);

			panAtTwoBearings(0);

			// At bearing 0 the tiles' bounding boxes are the tiles themselves.
			var origin = container.getBoundingClientRect(),
			    boxes = [],
			    uncovered = [],
			    key, x, y, i;

			for (key in grid._tiles) {
				if (grid._tiles[key].current) {
					boxes.push(grid._tiles[key].el.getBoundingClientRect());
				}
			}

			function covered(clientX, clientY) {
				for (i = 0; i < boxes.length; i++) {
					if (clientX >= boxes[i].left && clientX <= boxes[i].right &&
					    clientY >= boxes[i].top && clientY <= boxes[i].bottom) {
						return true;
					}
				}
				return false;
			}

			for (x = 0; x <= WIDTH; x += 50) {
				for (y = 0; y <= HEIGHT; y += 50) {
					if (!covered(origin.left + x, origin.top + y)) {
						uncovered.push([x, y]);
					}
				}
			}

			expect(uncovered).to.eql([]);
		});
	});
});
