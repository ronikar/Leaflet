// A bearing of exactly 0 used to be special-cased: the rotation-aware
// conversions fell back to stock Leaflet maths, which ignores the rotate pane's
// own translation. `setBearing` pivots about the viewport centre, so after
// rotating, panning and returning north that translation is non-zero, and
// everything placed or hit-tested through those conversions was off by it.
// That is why vectors went missing at bearing 0, and why the bearing used to
// be nudged to 0.1deg instead. These specs compare the maths against what the
// DOM actually draws, so a self-consistent but misplaced result still fails.
describe("Map.Rotate at bearing 0", function () {
	var container,
	    map;

	var WIDTH = 800,
	    HEIGHT = 600,
	    CENTER = [51.505, -0.09],
	    ZOOM = 13;

	// What layout rounding may cost; the bug this guards against put points
	// 130-283px off and left the renderers short of the viewport.
	var TOLERANCE = 0.5;

	// Markers snap to whole layer pixels, which latLngToLayerPoint need not do:
	// half a pixel per axis, plus layout rounding.
	var SNAP = 1;

	// Both leave the rotate pane translated well beyond the renderers' 10%
	// padding (80px x 60px here): by (200, 200) and by about (-12.6, 129.5).
	var scenarios = [
		{name: "90deg, then a 200px pan", bearing: 90, pan: [200, 0]},
		{name: "45deg, then a (150, 80) pan", bearing: 45, pan: [150, 80]}
	];

	// Somewhere inside the viewport for both scenarios.
	var probeLatLngs = [
		L.latLng(51.505, -0.09),
		L.latLng(51.51, -0.1),
		L.latLng(51.5, -0.07)
	];

	function rotatePanAndReturnNorth(scenario) {
		map.setBearing(scenario.bearing);
		map.panBy(scenario.pan, {animate: false});
		map.setBearing(0);
	}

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

	function expectDrawnWhereComputed(latlngs) {
		for (var i = 0; i < latlngs.length; i++) {
			var icon = addProbe(latlngs[i])._icon,
			    drawn = renderedCentre(icon);

			// Exactly where the marker was put, then up to the marker's own snap.
			expect(drawn.distanceTo(map.layerPointToContainerPoint(L.DomUtil.getPosition(icon))))
				.to.be.lessThan(TOLERANCE);
			expect(drawn.distanceTo(map.latLngToContainerPoint(latlngs[i])))
				.to.be.lessThan(SNAP);
		}
	}

	function expectCoversViewport(el) {
		var box = el.getBoundingClientRect(),
		    view = container.getBoundingClientRect();

		expect(box.left).to.not.be.greaterThan(view.left + TOLERANCE);
		expect(box.top).to.not.be.greaterThan(view.top + TOLERANCE);
		expect(box.right).to.not.be.lessThan(view.right - TOLERANCE);
		expect(box.bottom).to.not.be.lessThan(view.bottom - TOLERANCE);
	}

	// Far larger than the viewport, whichever way the scenarios pan.
	function addViewportWidePolygon(renderer) {
		return L.polygon([[51.3, -0.5], [51.3, 0.3], [51.7, 0.3], [51.7, -0.5]], {renderer: renderer}).addTo(map);
	}

	// Alpha of the canvas pixel drawn at `point` (container coordinates), or
	// -1 if the canvas is not under that point at all.
	function canvasAlphaAt(canvas, point) {
		var box = canvas.getBoundingClientRect(),
		    origin = container.getBoundingClientRect(),
		    x = Math.floor((origin.left + point.x - box.left) * canvas.width / box.width),
		    y = Math.floor((origin.top + point.y - box.top) * canvas.height / box.height);

		if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) {
			return -1;
		}
		return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3];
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

	describe("#getBearing", function () {
		it("is 0 on a fresh map", function () {
			expect(map.getBearing()).to.be(0);
		});

		it.skipIfNo3d("is 0 after setBearing(0)", function () {
			map.setBearing(90);
			map.setBearing(0);

			expect(map.getBearing()).to.be(0);
		});

		it.skipIfNo3d("is 0 after setBearing() without an argument", function () {
			map.setBearing(90);
			map.setBearing();

			expect(map.getBearing()).to.be(0);
		});
	});

	// https://github.com/ronikar/Leaflet/issues/5
	describe("on a fresh map", function () {
		it("leaves the rotate pane where _getRotatePanePos says, unrotated", function () {
			var matrix = new (window.DOMMatrix || window.WebKitCSSMatrix)(
				    window.getComputedStyle(map.getPane('rotatePane')).transform),
			    pos = map._getRotatePanePos();

			expect(matrix.a).to.be(1);
			expect(matrix.b).to.be(0);
			expect(matrix.c).to.be(0);
			expect(matrix.d).to.be(1);
			expect(matrix.e).to.be(pos.x);
			expect(matrix.f).to.be(pos.y);
		});

		it("draws markers where latLngToContainerPoint puts them", function () {
			expectDrawnWhereComputed([
				map.containerPointToLatLng([20, 20]),
				map.containerPointToLatLng([780, 20]),
				map.containerPointToLatLng([780, 580]),
				map.containerPointToLatLng([20, 580])
			]);
		});
	});

	scenarios.forEach(function (scenario) {
		describe("after " + scenario.name + " and back to north", function () {

			// Not a bearing-0 check: shows the measurement itself is sound.
			it.skipIfNo3d("draws markers where latLngToContainerPoint puts them while still rotated", function () {
				map.setBearing(scenario.bearing);
				map.panBy(scenario.pan, {animate: false});

				expectDrawnWhereComputed(probeLatLngs);
			});

			it.skipIfNo3d("draws markers where latLngToContainerPoint puts them", function () {
				rotatePanAndReturnNorth(scenario);

				expectDrawnWhereComputed(probeLatLngs);
			});

			it.skipIfNo3d("draws getCenter() in the middle of the viewport", function () {
				rotatePanAndReturnNorth(scenario);

				var probe = addProbe(map.getCenter());

				expect(renderedCentre(probe._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
			});

			it.skipIfNo3d("fires mouse events with the latlng drawn under the pointer", function () {
				rotatePanAndReturnNorth(scenario);

				var latlng = probeLatLngs[1],
				    drawn = renderedCentre(addProbe(latlng)._icon),
				    origin = container.getBoundingClientRect(),
				    spy = sinon.spy();

				map.on('click', spy);
				happen.click(container, {
					clientX: Math.round(origin.left + drawn.x),
					clientY: Math.round(origin.top + drawn.y)
				});

				expect(spy.calledOnce).to.be.ok();

				// The pointer lands on a whole pixel and the marker on a whole projected
				// pixel, so compare offsets: at bearing 0 the screen and the projection
				// differ only by a translation.
				var e = spy.firstCall.args[0];
				expect(map.project(e.latlng).subtract(map.project(latlng).round()))
					.to.be.near(e.containerPoint.subtract(drawn), TOLERANCE);
			});

			it.skipIfNo3d("circumscribes the viewport with getCircumscribedBounds()", function () {
				rotatePanAndReturnNorth(scenario);

				// Unrotated, so the circumscribed bounds are the viewport itself.
				var bounds = map.getCircumscribedBounds();

				expect(renderedCentre(addProbe(bounds.getNorthWest())._icon)).to.be.near([0, 0], SNAP);
				expect(renderedCentre(addProbe(bounds.getSouthEast())._icon)).to.be.near([WIDTH, HEIGHT], SNAP);
			});

			it.skipIfNo3d("centres the latlng passed to a later setView", function () {
				rotatePanAndReturnNorth(scenario);
				map.setView(probeLatLngs[2], ZOOM + 1, {animate: false});

				var probe = addProbe(probeLatLngs[2]);

				// Within half a pixel of the marker's snap and half of the new pixel
				// origin's, which is snapped too.
				expect(renderedCentre(probe._icon)).to.be.near([WIDTH / 2, HEIGHT / 2], SNAP);
			});

			it.skipIfNo3d("keeps the SVG renderer over the whole viewport", function () {
				var renderer = L.svg(),
				    polygon = addViewportWidePolygon(renderer);

				rotatePanAndReturnNorth(scenario);

				expectCoversViewport(renderer._container);

				var origin = container.getBoundingClientRect();
				expect(document.elementFromPoint(origin.left + WIDTH / 2, origin.top + 20)).to.be(polygon._path);
				expect(document.elementFromPoint(origin.left + 20, origin.top + HEIGHT / 2)).to.be(polygon._path);
			});

			// Asserts a frame later, once the redraw that adding the polygon
			// requested has run: removing the map before it would leave it to throw
			// in whichever spec runs next.
			it.skipIfNo3d("keeps the Canvas renderer over the whole viewport", function (done) {
				var renderer = L.canvas();
				addViewportWidePolygon(renderer);

				rotatePanAndReturnNorth(scenario);

				L.Util.requestAnimFrame(function () {
					try {
						expectCoversViewport(renderer._container);
						expect(canvasAlphaAt(renderer._container, L.point(WIDTH / 2, 20))).to.be.greaterThan(0);
						expect(canvasAlphaAt(renderer._container, L.point(20, HEIGHT / 2))).to.be.greaterThan(0);
						done();
					} catch (e) {
						done(e);
					}
				});
			});
		});
	});
});
