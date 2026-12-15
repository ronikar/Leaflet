// After rotate, pan and back to north, the rotate pane is still offset at
// bearing 0. These specs check the maths against what the DOM draws.
describe("Map.Rotate at bearing 0", function () {
	var container,
	    map;

	var WIDTH = 800,
	    HEIGHT = 600,
	    CENTER = [51.505, -0.09],
	    ZOOM = 13;

	// Layout rounding.
	var TOLERANCE = 0.5;

	// Markers snap to whole pixels: half a pixel per axis, plus layout rounding.
	var SNAP = 1;

	// Both leave the rotate pane offset well past the renderers' padding.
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

	// A borderless icon centred on its latlng; unaligned, so it turns about its centre.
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

			// Drawn exactly at the icon's position, and within SNAP of its latlng.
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

	// Alpha of the canvas pixel at container `point`, or -1 outside the canvas.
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

			// Sanity check of the measuring helpers.
			it.skipIfNo3d("draws markers where latLngToContainerPoint puts them while still rotated", function () {
				map.setBearing(scenario.bearing);
				map.panBy(scenario.pan, {animate: false});

				expectDrawnWhereComputed(probeLatLngs);
			});

			it.skipIfNo3d("draws markers where latLngToContainerPoint puts them", function () {
				rotatePanAndReturnNorth(scenario);

				expectDrawnWhereComputed(probeLatLngs);
			});

			// A fractional offset shows seams between tiles.
			it.skipIfNo3d("leaves the rotate pane on whole pixels, where _getRotatePanePos says", function () {
				rotatePanAndReturnNorth(scenario);

				var matrix = new (window.DOMMatrix || window.WebKitCSSMatrix)(
					    window.getComputedStyle(map.getPane('rotatePane')).transform),
				    pos = map._getRotatePanePos();

				expect(pos.x).to.be(Math.round(pos.x));
				expect(pos.y).to.be(Math.round(pos.y));
				expect(matrix.e).to.be(pos.x);
				expect(matrix.f).to.be(pos.y);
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

				// Compare offsets: at bearing 0 the screen and the projection differ
				// only by a translation.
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

				// Allows for the marker's snap and the new pixel origin's.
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

			// Checked a frame later, after the redraw: removing the map before it
			// would make the next spec throw.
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

	describe("rounding of the rotate pane at bearing 0", function () {
		it.skipIfNo3d("does not add up over cycles that pan back to the start", function () {
			var start = map.latLngToContainerPoint(CENTER),
			    pans = [[37, 11], [-53, 29], [71, -47], [-55, 7]];

			for (var i = 0; i < 5 * pans.length; i++) {
				map.setBearing(45);
				map.panBy(pans[i % pans.length], {animate: false});
				map.setBearing(0);
			}

			expect(map.latLngToContainerPoint(CENTER)).to.be.near(start, 0.01);
		});

		it.skipIfNo3d("keeps the centre from setView() through turns and a zoom", function () {
			var center = L.latLng(10.123456, 20.654321);

			// Leaves a rounding offset at bearing 0.
			rotatePanAndReturnNorth(scenarios[1]);
			map.setView(center, 3, {animate: false});

			map.setBearing(45);
			expect(map.getCenter()).to.eql(center);

			map.setZoom(16, {animate: false});
			expect(map.latLngToContainerPoint(center)).to.be.near([WIDTH / 2, HEIGHT / 2], 2);

			map.setBearing(0);
			expect(map.getCenter()).to.eql(center);
		});
	});
});
