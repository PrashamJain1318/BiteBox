import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROUTE_ERROR_CODES,
  computeBearingDegrees,
  computeDrivingRoute,
  computePolylineLengthMeters,
  encodePolyline,
  findProgressOnRoute,
  interpolateAlongRoute,
  pointToPolylineDistanceMeters,
} from '../server/src/services/routingService.js';
import {
  ROUTE_DEVIATION_THRESHOLD_METERS,
  applyLiveRiderLocation,
  applyRouteToOrder,
  createSimulationSchedule,
  evaluateOrderTracking,
  resolveNavigationSteps,
} from '../server/src/utils/deliverySimulator.js';
import {
  createOrder,
  fallbackOrders,
  recalculateOrderRoute,
  updateRiderLocation,
} from '../server/src/controllers/orderController.js';
import {
  decodePolyline as decodeClientPolyline,
  interpolateAlongRoadPolyline,
} from '../src/utils/polyline.js';

function createMockFetch(routePoints, steps, durationSec, distanceMeters) {
  const encodedPolyline = encodePolyline(routePoints);
  return async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        routes: [
          {
            distanceMeters,
            duration: `${durationSec}s`,
            polyline: { encodedPolyline },
            legs: [
              {
                distanceMeters,
                duration: `${durationSec}s`,
                steps: steps.map((s) => ({
                  distanceMeters: s.distanceMeters,
                  staticDuration: `${s.durationSeconds}s`,
                  startLocation: { latLng: { latitude: s.start[0], longitude: s.start[1] } },
                  endLocation: { latLng: { latitude: s.end[0], longitude: s.end[1] } },
                  navigationInstruction: {
                    instructions: s.instruction,
                    maneuver: s.maneuver,
                  },
                })),
              },
            ],
          },
        ],
      };
    },
  });
}

function createMockRes() {
  return {
    statusCode: 200,
    jsonData: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(d) {
      this.jsonData = d;
      return this;
    },
  };
}

test('BiteBox Road-Based Delivery Navigation Test Suite (11 Scenarios)', async (t) => {
  // 1. Koramangala, Bengaluru (restaurant & customer)
  await t.test('1. Restaurant and customer in Koramangala, Bengaluru follow multi-turn road geometry', async () => {
    const koramangalaRoadPoints = [
      [12.9352, 77.6245], // Koramangala 4th Block Kitchen
      [12.9352, 77.6285], // East along 80 Feet Rd
      [12.9352, 77.6311], // Turn right at Sony World Junction
      [12.9317, 77.6311], // South along Inner Ring Rd
      [12.9288, 77.6311], // Koramangala 6th Block destination
    ];
    const mockFetch = createMockFetch(
      koramangalaRoadPoints,
      [
        {
          instruction: 'Head east toward 80 Feet Rd',
          maneuver: 'DEPART',
          distanceMeters: 180,
          durationSeconds: 35,
          start: koramangalaRoadPoints[0],
          end: koramangalaRoadPoints[1],
        },
        {
          instruction: 'Turn right onto 80 Feet Rd',
          maneuver: 'TURN_RIGHT',
          distanceMeters: 620,
          durationSeconds: 110,
          start: koramangalaRoadPoints[1],
          end: koramangalaRoadPoints[3],
        },
        {
          instruction: 'Turn left onto 1st Cross Rd',
          maneuver: 'TURN_LEFT',
          distanceMeters: 440,
          durationSeconds: 95,
          start: koramangalaRoadPoints[3],
          end: koramangalaRoadPoints[4],
        },
      ],
      240,
      1240
    );

    const result = await computeDrivingRoute(
      koramangalaRoadPoints[0],
      koramangalaRoadPoints[4],
      { apiKey: 'test-key-koramangala', fetchImpl: mockFetch }
    );

    assert.equal(result.success, true);
    assert.equal(result.route.status, 'ready');
    assert.equal(result.route.waypoints.length, koramangalaRoadPoints.length);
    assert.equal(result.route.steps.length, 3);
    assert.equal(result.route.durationSeconds, 240);
    // Verify client polyline decoder decodes identically
    const clientDecoded = decodeClientPolyline(result.route.encodedPolyline);
    assert.equal(clientDecoded.length, koramangalaRoadPoints.length);
    // Non-collinear road turn point should be away from direct straight chord
    const straightMid = [
      (koramangalaRoadPoints[0][0] + koramangalaRoadPoints[4][0]) / 2,
      (koramangalaRoadPoints[0][1] + koramangalaRoadPoints[4][1]) / 2,
    ];
    const turnDeviation = pointToPolylineDistanceMeters(straightMid, result.route.waypoints);
    assert.ok(turnDeviation > 50, `Expected non-linear road deviation > 50m, got ${turnDeviation}m`);
  });

  // 2. Indiranagar to HSR Layout
  await t.test('2. Restaurant in Indiranagar and customer in HSR Layout compute dynamic road ETA', async () => {
    const indiranagarToHsr = [
      [12.9784, 77.6408], // Indiranagar 100ft Rd
      [12.9712, 77.6412], // Domlur Flyover
      [12.9589, 77.6442], // Inner Ring Rd
      [12.9355, 77.6348], // Ejipura Signal
      [12.9195, 77.6382], // Agara Lake
      [12.9116, 77.6389], // HSR Layout Sector 3
    ];
    const mockFetch = createMockFetch(
      indiranagarToHsr,
      [
        {
          instruction: 'Head south on 100 Feet Rd toward CMH Rd',
          maneuver: 'DEPART',
          distanceMeters: 2100,
          durationSeconds: 360,
          start: indiranagarToHsr[0],
          end: indiranagarToHsr[2],
        },
        {
          instruction: 'Continue onto Inner Ring Rd toward Koramangala',
          maneuver: 'STRAIGHT',
          distanceMeters: 3400,
          durationSeconds: 540,
          start: indiranagarToHsr[2],
          end: indiranagarToHsr[3],
        },
        {
          instruction: 'Continue onto 27th Main Rd, HSR Layout',
          maneuver: 'TURN_LEFT',
          distanceMeters: 2700,
          durationSeconds: 420,
          start: indiranagarToHsr[3],
          end: indiranagarToHsr[5],
        },
      ],
      1320, // 22 mins driving
      8200
    );

    const routeResult = await computeDrivingRoute(
      indiranagarToHsr[0],
      indiranagarToHsr[5],
      { apiKey: 'test-key-ind-hsr', fetchImpl: mockFetch }
    );
    assert.equal(routeResult.success, true);

    const schedule = createSimulationSchedule(new Date(), {
      prepDurationSeconds: 180,
      assignmentDurationSeconds: 18,
      routeResult,
    });
    // Must reflect actual ~25 min total instead of hardcoded 8-10 mins!
    assert.equal(schedule.totalDeliveryDurationSeconds, 18 + 180 + 1320);
    assert.equal(schedule.activeRoute.distanceMeters, 8200);
  });

  // 3. Jayanagar to BTM Layout
  await t.test('3. Restaurant in Jayanagar and customer in BTM Layout preserve step & distance telemetry', async () => {
    const jayanagarToBtm = [
      [12.9250, 77.5938], // Jayanagar 4th Block
      [12.9248, 77.6012], // East End Main Rd
      [12.9182, 77.6085], // Jayadeva Flyover
      [12.9166, 77.6101], // BTM 2nd Stage
    ];
    const mockFetch = createMockFetch(
      jayanagarToBtm,
      [
        {
          instruction: 'Head east on 11th Main Rd',
          maneuver: 'DEPART',
          distanceMeters: 900,
          durationSeconds: 160,
          start: jayanagarToBtm[0],
          end: jayanagarToBtm[1],
        },
        {
          instruction: 'Turn right toward Bannerghatta Main Rd',
          maneuver: 'TURN_RIGHT',
          distanceMeters: 1500,
          durationSeconds: 290,
          start: jayanagarToBtm[1],
          end: jayanagarToBtm[3],
        },
      ],
      450,
      2400
    );

    const routeResult = await computeDrivingRoute(
      jayanagarToBtm[0],
      jayanagarToBtm[3],
      { apiKey: 'test-key-jay-btm', fetchImpl: mockFetch }
    );
    assert.equal(routeResult.success, true);
    assert.equal(routeResult.route.steps[1].instruction, 'Turn right toward Bannerghatta Main Rd');
    assert.equal(routeResult.route.distanceMeters, 2400);
  });

  // 4. Restaurant and customer on opposite sides of a divided main road (U-turn route)
  await t.test('4. Opposite sides of a divided main road follow U-turn road route instead of crossing median', async () => {
    // Restaurant on West side of Outer Ring Rd, customer across median on East side,
    // driving route goes north to U-turn and returns south on opposite carriageway.
    const dividedRoadRoute = [
      [12.9300, 77.6200], // Restaurant (west carriageway)
      [12.9345, 77.6200], // Drive north to median opening
      [12.9346, 77.6204], // Make U-turn onto east carriageway
      [12.9301, 77.6204], // Drive south to customer across the street
    ];
    const mockFetch = createMockFetch(
      dividedRoadRoute,
      [
        {
          instruction: 'Head north on Outer Ring Rd',
          maneuver: 'DEPART',
          distanceMeters: 500,
          durationSeconds: 70,
          start: dividedRoadRoute[0],
          end: dividedRoadRoute[1],
        },
        {
          instruction: 'Make a U-turn at 100ft Signal',
          maneuver: 'UTURN_RIGHT',
          distanceMeters: 60,
          durationSeconds: 20,
          start: dividedRoadRoute[1],
          end: dividedRoadRoute[2],
        },
        {
          instruction: 'Continue south on Outer Ring Rd to destination',
          maneuver: 'STRAIGHT',
          distanceMeters: 500,
          durationSeconds: 70,
          start: dividedRoadRoute[2],
          end: dividedRoadRoute[3],
        },
      ],
      160,
      1060
    );

    const result = await computeDrivingRoute(
      dividedRoadRoute[0],
      dividedRoadRoute[3],
      { apiKey: 'test-key-uturn', fetchImpl: mockFetch }
    );
    assert.equal(result.success, true);
    assert.ok(result.route.distanceMeters > 900, 'U-turn road distance must exceed ~45m straight crossing');
    assert.equal(result.route.steps[1].maneuver, 'UTURN_RIGHT');
  });

  // 5 & 6. Rider moving along the route & taking multiple turns (heading + step transitions)
  await t.test('5 & 6. Rider moves strictly along multi-turn polyline, rotates heading, and updates navigation steps', () => {
    // L-shaped road: East 1km, then South 1km, then East 1km
    const multiTurnCoords = [
      [12.9350, 77.6200],
      [12.9350, 77.6290], // East (~975m)
      [12.9260, 77.6290], // South (~1000m)
      [12.9260, 77.6380], // East (~975m)
    ];
    const steps = [
      {
        index: 0,
        instruction: 'Head east on 12th Main Rd',
        maneuver: 'DEPART',
        distanceMeters: 975,
        durationSeconds: 120,
        cumulativeDistanceStartMeters: 0,
        cumulativeDistanceEndMeters: 975,
      },
      {
        index: 1,
        instruction: 'Turn right onto 100 Feet Rd',
        maneuver: 'TURN_RIGHT',
        distanceMeters: 1000,
        durationSeconds: 140,
        cumulativeDistanceStartMeters: 975,
        cumulativeDistanceEndMeters: 1975,
      },
      {
        index: 2,
        instruction: 'Turn left toward destination',
        maneuver: 'TURN_LEFT',
        distanceMeters: 975,
        durationSeconds: 120,
        cumulativeDistanceStartMeters: 1975,
        cumulativeDistanceEndMeters: 2950,
      },
    ];

    // Segment 1: heading East (~90 deg)
    const p1 = interpolateAlongRoute(multiTurnCoords, 0.15);
    assert.ok(p1.heading >= 80 && p1.heading <= 100, `Expected East ~90°, got ${p1.heading}`);
    assert.equal(pointToPolylineDistanceMeters(p1, multiTurnCoords), 0);
    const nav1 = resolveNavigationSteps(steps, p1.distanceCoveredMeters);
    assert.equal(nav1.currentStep.instruction, 'Head east on 12th Main Rd');

    // Segment 2: heading South (~180 deg)
    const p2 = interpolateAlongRoute(multiTurnCoords, 0.5);
    assert.ok(p2.heading >= 170 && p2.heading <= 190, `Expected South ~180°, got ${p2.heading}`);
    assert.equal(pointToPolylineDistanceMeters(p2, multiTurnCoords), 0);
    assert.ok(p2.remainingDistanceMeters < p1.remainingDistanceMeters);
    const nav2 = resolveNavigationSteps(steps, p2.distanceCoveredMeters);
    assert.equal(nav2.currentStep.instruction, 'Turn right onto 100 Feet Rd');

    // Client interpolation mirrors server along road polyline
    const clientP2 = interpolateAlongRoadPolyline(multiTurnCoords, 0.5);
    assert.ok(Math.abs(clientP2.lat - p2.lat) < 0.0001);
    assert.ok(Math.abs(clientP2.lng - p2.lng) < 0.0001);
  });

  // 7 & 8. Rider deviating from route & automatic route recalculation (preserving restaurant pickup info)
  await t.test('7 & 8. Small GPS jitter ignores recalculation; significant deviation triggers recalculation & preserves pickup info', async () => {
    const initialRoad = [
      [12.9352, 77.6245],
      [12.9352, 77.6300],
      [12.9300, 77.6300],
      [12.9300, 77.6385],
    ];
    const order = {
      orderId: 'BB-GPS-RECALC-1',
      orderStatus: 'out_for_delivery',
      placedAt: new Date(Date.now() - 300000),
      assignmentDurationSeconds: 18,
      prepDurationSeconds: 150,
      deliveryPartner: { name: 'Vikram Singh', phone: '+91 98000 11111' },
      trackingMode: 'simulated',
      demoSimulation: true,
      activeRoute: {
        status: 'ready',
        source: 'google_routes_api',
        encodedPolyline: encodePolyline(initialRoad),
        waypoints: initialRoad,
        distanceMeters: computePolylineLengthMeters(initialRoad),
        durationSeconds: 360,
        steps: [
          {
            index: 0,
            instruction: 'Head east',
            maneuver: 'DEPART',
            distanceMeters: 600,
            durationSeconds: 90,
            cumulativeDistanceStartMeters: 0,
            cumulativeDistanceEndMeters: 600,
          },
        ],
        restaurant: {
          name: 'Burger Boulevard Koramangala',
          lat: 12.9352,
          lng: 77.6245,
        },
        destination: {
          address: 'HSR Layout Sector 3',
          lat: 12.9300,
          lng: 77.6385,
        },
        recalculationCount: 0,
      },
    };

    let recalcCalls = 0;
    const mockRecalcComputer = async (origin, dest) => {
      recalcCalls += 1;
      const newPoints = [
        [origin.lat, origin.lng],
        [12.9275, 77.6340],
        [dest.lat, dest.lng],
      ];
      return {
        success: true,
        route: {
          source: 'google_routes_api',
          encodedPolyline: encodePolyline(newPoints),
          waypoints: newPoints,
          distanceMeters: 1450,
          durationSeconds: 260,
          steps: [
            {
              index: 0,
              instruction: 'Turn left onto 27th Main Rd',
              maneuver: 'TURN_LEFT',
              distanceMeters: 1450,
              durationSeconds: 260,
              cumulativeDistanceStartMeters: 0,
              cumulativeDistanceEndMeters: 1450,
            },
          ],
          calculatedAt: new Date(),
        },
      };
    };

    // Case A: Tiny 25m GPS jitter (<= 80m threshold) should NOT recalculate
    const minorJitterRes = await applyLiveRiderLocation(
      order,
      { lat: 12.9354, lng: 77.6270, speedKmh: 25 },
      { routeComputer: mockRecalcComputer }
    );
    assert.equal(minorJitterRes.success, true);
    assert.equal(minorJitterRes.recalculated, false);
    assert.ok(minorJitterRes.deviationMeters <= ROUTE_DEVIATION_THRESHOLD_METERS);
    assert.equal(recalcCalls, 0);
    assert.equal(order.trackingMode, 'live_gps');
    assert.equal(order.demoSimulation, false);

    // Case B: Significant 350m deviation (> 80m threshold) MUST recalculate route
    const offRouteRes = await applyLiveRiderLocation(
      order,
      { lat: 12.9320, lng: 77.6250, speedKmh: 28 },
      { routeComputer: mockRecalcComputer }
    );
    assert.equal(offRouteRes.success, true);
    assert.equal(offRouteRes.recalculated, true);
    assert.ok(offRouteRes.deviationMeters > ROUTE_DEVIATION_THRESHOLD_METERS);
    assert.equal(recalcCalls, 1);
    assert.equal(order.activeRoute.recalculationCount, 1);
    assert.equal(order.activeRoute.steps[0].instruction, 'Turn left onto 27th Main Rd');
    // Original restaurant pickup info MUST remain intact!
    assert.equal(order.activeRoute.restaurant.name, 'Burger Boulevard Koramangala');
    assert.equal(order.activeRoute.restaurant.lat, 12.9352);
    assert.equal(order.activeRoute.restaurant.lng, 77.6245);

    const trackingPayload = await evaluateOrderTracking(order);
    assert.equal(trackingPayload.isSimulated, false);
    assert.equal(trackingPayload.trackingMode, 'live_gps');
    assert.ok(trackingPayload.lastLocationUpdatedAt);
  });

  // 9. No route available
  await t.test('9. No route available returns NO_ROUTE_FOUND without falling back to a straight line', async () => {
    const emptyRoutesFetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { routes: [] };
      },
    });

    const result = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      { apiKey: 'test-key-empty', fetchImpl: emptyRoutesFetch }
    );

    assert.equal(result.success, false);
    assert.equal(result.error.code, ROUTE_ERROR_CODES.NO_ROUTE_FOUND);

    const order = {
      orderId: 'BB-NOROUTE-1',
      orderStatus: 'out_for_delivery',
      placedAt: new Date(),
      demoRoute: {
        restaurant: { name: 'Test Kitchen', lat: 12.9352, lng: 77.6245 },
        destination: { address: 'Test Addr', lat: 12.9784, lng: 77.6408 },
      },
    };
    applyRouteToOrder(order, result);

    assert.equal(order.activeRoute.status, 'unavailable');
    assert.equal(order.activeRoute.waypoints.length, 0);
    const tracking = await evaluateOrderTracking(order);
    assert.equal(tracking.routeStatus, 'unavailable');
    assert.equal(tracking.route.length, 0);
    assert.equal(tracking.routeError.code, ROUTE_ERROR_CODES.NO_ROUTE_FOUND);
  });

  // 10. Google Maps API failure modes
  await t.test('10. Handles all Google Maps API failure modes explicitly without crashing or fabricating routes', async () => {
    // Missing API key
    const missingKeyRes = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      { apiKey: '' }
    );
    assert.equal(missingKeyRes.error.code, ROUTE_ERROR_CODES.MISSING_API_KEY);

    // Missing restaurant / delivery coordinates
    const missingRestRes = await computeDrivingRoute(null, { lat: 12.9784, lng: 77.6408 }, { apiKey: 'k' });
    assert.equal(missingRestRes.error.code, ROUTE_ERROR_CODES.MISSING_RESTAURANT_COORDINATES);

    const missingDestRes = await computeDrivingRoute({ lat: 12.9352, lng: 77.6245 }, null, { apiKey: 'k' });
    assert.equal(missingDestRes.error.code, ROUTE_ERROR_CODES.MISSING_DELIVERY_COORDINATES);

    // Invalid coordinates
    const invalidRes = await computeDrivingRoute({ lat: 200, lng: 77 }, { lat: 12.97, lng: 77.64 }, { apiKey: 'k' });
    assert.equal(invalidRes.error.code, ROUTE_ERROR_CODES.INVALID_COORDINATES);

    // Routes API not enabled (403)
    const disabledRes = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      {
        apiKey: 'k',
        fetchImpl: async () => ({
          ok: false,
          status: 403,
          async json() {
            return { error: { status: 'PERMISSION_DENIED', message: 'Permission denied on service.' } };
          },
        }),
      }
    );
    assert.equal(disabledRes.error.code, ROUTE_ERROR_CODES.ROUTES_API_NOT_ENABLED);

    // Billing not enabled
    const billingRes = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      {
        apiKey: 'k',
        fetchImpl: async () => ({
          ok: false,
          status: 403,
          async json() {
            return { error: { message: 'Billing must be enabled on the Google Cloud project.' } };
          },
        }),
      }
    );
    assert.equal(billingRes.error.code, ROUTE_ERROR_CODES.BILLING_NOT_ENABLED);

    // Quota exceeded (429)
    const quotaRes = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      {
        apiKey: 'k',
        fetchImpl: async () => ({
          ok: false,
          status: 429,
          async json() {
            return { error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded.' } };
          },
        }),
      }
    );
    assert.equal(quotaRes.error.code, ROUTE_ERROR_CODES.QUOTA_EXCEEDED);

    // Network error
    const networkRes = await computeDrivingRoute(
      { lat: 12.9352, lng: 77.6245 },
      { lat: 12.9784, lng: 77.6408 },
      {
        apiKey: 'k',
        fetchImpl: async () => {
          throw new Error('ECONNREFUSED');
        },
      }
    );
    assert.equal(networkRes.error.code, ROUTE_ERROR_CODES.NETWORK_ERROR);
  });

  // 11. Security (no customer GPS spoofing) + Retry endpoint + Mobile responsiveness CSS
  await t.test('11. Rejects unauthorized customer GPS updates, supports authorized partner updates & retry, and includes mobile map responsive styles', async () => {
    // Create an order in fallback store
    const createRes = createMockRes();
    await createOrder(
      {
        body: {
          items: [
            {
              productId: 'p1',
              name: 'Smash Burger',
              price: 249,
              quantity: 1,
              restaurantId: 'blr-r1',
              restaurantName: 'Burger Boulevard',
              restaurantCoords: { lat: 12.9352, lng: 77.6245 },
            },
          ],
          deliveryAddress: {
            fullName: 'Test Customer',
            phone: '9876543210',
            addressLine: '100ft Rd',
            area: 'Indiranagar',
            city: 'Bengaluru',
            pincode: '560038',
            coordinates: { lat: 12.9784, lng: 77.6408 },
          },
          paymentMethod: 'cod',
        },
      },
      createRes
    );
    assert.equal(createRes.statusCode, 201);
    const createdOrderId = createRes.jsonData.order.orderId;

    // Customer browser (role: 'user') MUST NOT be allowed to set rider GPS location
    const unauthRes = createMockRes();
    await updateRiderLocation(
      {
        params: { id: createdOrderId },
        user: { id: 'cust-1', role: 'user' },
        body: { lat: 12.95, lng: 77.63 },
      },
      unauthRes
    );
    assert.equal(unauthRes.statusCode, 403);

    // Authorized delivery_partner succeeds & triggers route computation
    const partnerRes = createMockRes();
    await updateRiderLocation(
      {
        params: { id: createdOrderId },
        user: { id: 'partner-1', role: 'delivery_partner' },
        body: { lat: 12.9420, lng: 77.6310, speedKmh: 28 },
        routeComputer: async (origin, dest) => ({
          success: true,
          route: {
            source: 'google_routes_api',
            encodedPolyline: encodePolyline([
              [origin.lat, origin.lng],
              [12.9610, 77.6375],
              [dest.lat, dest.lng],
            ]),
            waypoints: [
              [origin.lat, origin.lng],
              [12.9610, 77.6375],
              [dest.lat, dest.lng],
            ],
            distanceMeters: 4400,
            durationSeconds: 780,
            steps: [
              {
                index: 0,
                instruction: 'Head north toward Indiranagar 100ft Rd',
                maneuver: 'DEPART',
                distanceMeters: 4400,
                durationSeconds: 780,
                cumulativeDistanceStartMeters: 0,
                cumulativeDistanceEndMeters: 4400,
              },
            ],
            calculatedAt: new Date(),
          },
        }),
      },
      partnerRes
    );
    assert.equal(partnerRes.statusCode, 200);
    assert.equal(partnerRes.jsonData.success, true);
    assert.equal(partnerRes.jsonData.data.trackingMode, 'live_gps');
    assert.equal(partnerRes.jsonData.data.routeStatus, 'ready');
    assert.equal(partnerRes.jsonData.data.route.length, 3);

    // Retry endpoint rejects empty/straight-line injected client routes without geometry
    const badRetryRes = createMockRes();
    await recalculateOrderRoute(
      {
        params: { id: createdOrderId },
        body: {
          resolvedRoute: {
            encodedPolyline: '',
            waypoints: [
              [12.9352, 77.6245],
              [12.9784, 77.6408],
            ],
            distanceMeters: 0,
            durationSeconds: 0,
          },
        },
      },
      badRetryRes
    );
    assert.equal(badRetryRes.statusCode, 400);

    // Verify mobile responsive CSS rules exist for tracking map & HUD
    const styleCss = fs.readFileSync(path.resolve('src/style.css'), 'utf8');
    assert.ok(styleCss.includes('@media (max-width: 640px)'));
    assert.ok(styleCss.includes('.bb-nav-instruction-bar'));
    assert.ok(styleCss.includes('.bb-route-unavailable-banner'));
    assert.ok(computeBearingDegrees(12.93, 77.62, 12.94, 77.62) < 5);
    assert.ok(findProgressOnRoute({ lat: 12.961, lng: 77.6375 }, fallbackOrders[0].activeRoute.waypoints));
  });
});
