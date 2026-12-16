// What a rotated map reports about its view, checked against the DOM.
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

	// A borderless icon centred on its latlng; unaligned, so it turns about its centre.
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
		// Two pans at different bearings: the map pane is back at (0, 0), where
		// getCenter() can use its cache, but the view has moved.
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

		// A turn alone doesn't move the centre, so getCenter() must stay exact:
		// zooming in would magnify any sub-pixel error.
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

	describe("#getPixelBounds and #getBounds", function () {
		var OTHER_CENTER = L.latLng(51.52, -0.12),
		    OTHER_ZOOM = ZOOM + 1;

		// Both leave the rotate pane offset at bearing 0.
		var scenarios = [
			{name: "90deg, then a 200px pan", bearing: 90, pan: [200, 0]},
			{name: "45deg, then a (150, 80) pan", bearing: 45, pan: [150, 80]}
		];

		function rotatePanAndReturnNorth(scenario) {
			map.setBearing(scenario.bearing);
			map.panBy(scenario.pan, {animate: false});
			map.setBearing(0);
		}

		// Drags `marker` to container point `to` and holds it so autopan runs,
		// then calls `check` with the map pane offsets before and after.
		function dragMarker(marker, to, check, done) {
			var origin = container.getBoundingClientRect(),
			    from = renderedCentre(marker._icon).add([origin.left, origin.top]).round(),
			    before = map._getMapPanePos();

			var hand = new Hand({
				timing: 'fastframe',
				onStop: function () {
					try {
						check(before, map._getMapPanePos());

						// Also checks the drag happened, or "no pan" would pass trivially.
						expect(map.latLngToContainerPoint(marker.getLatLng())).to.be.near(to, SNAP);
						done();
					} catch (e) {
						done(e);
					}
				}
			});

			hand.growFinger('mouse')
				.moveTo(from.x, from.y, 0)
				.down().moveBy(5, 0, 20)
				.moveTo(origin.left + to[0], origin.top + to[1], 500)
				.wait(100).up();
		}

		function addDraggableMarker() {
			return L.marker(map.containerPointToLatLng([WIDTH / 2, HEIGHT / 2]), {
				icon: L.divIcon({className: '', iconSize: [20, 20]}),
				alignedVertically: false,
				draggable: true,
				autoPan: true
			}).addTo(map);
		}

		scenarios.forEach(function (scenario) {
			describe("after " + scenario.name + " and back to north", function () {
				it.skipIfNo3d("puts the corners of getBounds() at the corners of the viewport", function () {
					rotatePanAndReturnNorth(scenario);

					var bounds = map.getBounds();

					expect(renderedCentre(addProbe(bounds.getNorthWest())._icon)).to.be.near([0, 0], SNAP);
					expect(renderedCentre(addProbe(bounds.getSouthEast())._icon)).to.be.near([WIDTH, HEIGHT], SNAP);
				});

				it.skipIfNo3d("predicts the viewport of a later setView(center, zoom) with getPixelBounds(center, zoom)", function () {
					rotatePanAndReturnNorth(scenario);

					var bounds = map.getPixelBounds(OTHER_CENTER, OTHER_ZOOM);
					map.setView(OTHER_CENTER, OTHER_ZOOM, {animate: false});

					expect(renderedCentre(addProbe(map.unproject(bounds.min, OTHER_ZOOM))._icon)).to.be.near([0, 0], SNAP);
					expect(renderedCentre(addProbe(map.unproject(bounds.max, OTHER_ZOOM))._icon)).to.be.near([WIDTH, HEIGHT], SNAP);
				});
			});
		});

		[30, 45, 90, 137].forEach(function (bearing) {
			describe("at " + bearing + "deg, after rotating and panning", function () {
				beforeEach(function () {
					if (!L.Browser.any3d) { return; }
					rotatePanAndReturnNorth(scenarios[0]);
					map.setBearing(bearing);
					map.panBy([170, -90], {animate: false});
				});

				// A box can't match the rotated view, but it can share its centre.
				it.skipIfNo3d("centres getPixelBounds() on the middle of the viewport", function () {
					var bounds = map.getPixelBounds();

					expect(renderedCentre(addProbe(map.unproject(bounds.getCenter()))._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
				});

				// One more pixel: setView snaps the new pixel origin.
				it.skipIfNo3d("predicts the centre of a later setView(center, zoom) with getPixelBounds(center, zoom)", function () {
					var bounds = map.getPixelBounds(OTHER_CENTER, OTHER_ZOOM);
					map.setView(OTHER_CENTER, OTHER_ZOOM, {animate: false});

					expect(renderedCentre(addProbe(map.unproject(bounds.getCenter(), OTHER_ZOOM))._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP + 1);
				});
			});
		});

		// Dragging autopans within 50px of the getPixelBounds() edge.
		describe("when autopanning a dragged marker", function () {
			it.skipIfNo3d("does not pan while the marker stays clear of the padding, back at north", function (done) {
				rotatePanAndReturnNorth(scenarios[0]);

				dragMarker(addDraggableMarker(), [100, HEIGHT / 2], function (before, after) {
					expect(after).to.eql(before);
				}, done);
			});

			it.skipIfNo3d("pans once the marker is dragged into the padding, back at north", function (done) {
				rotatePanAndReturnNorth(scenarios[0]);

				dragMarker(addDraggableMarker(), [WIDTH - 20, HEIGHT / 2], function (before, after) {
					expect(after.x).to.be.lessThan(before.x);
					expect(after.y).to.be(before.y);
				}, done);
			});

			// Not a bearing-0 check: near the middle, it must not pan at any bearing.
			it.skipIfNo3d("does not pan while the marker stays near the middle of a rotated viewport", function (done) {
				rotatePanAndReturnNorth(scenarios[0]);
				map.setBearing(45);

				dragMarker(addDraggableMarker(), [WIDTH / 2 + 100, HEIGHT / 2], function (before, after) {
					expect(after).to.eql(before);
				}, done);
			});
		});
	});
});
