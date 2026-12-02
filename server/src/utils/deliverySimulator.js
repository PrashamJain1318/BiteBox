import {
  assignDeliveryPartner,
  releaseDeliveryPartner,
} from '../models/DeliveryPartner.js';
import {
  ROUTE_ERROR_CODES,
  computeDrivingRoute,
  computePolylineLengthMeters,
  decodeEncodedPolyline,
  findProgressOnRoute,
  interpolateAlongRoute,
  normalizeCoordinate,
  pointToPolylineDistanceMeters,
  validateCoordinates,
} from '../services/routingService.js';

// Configurable timing & threshold constants
export const DEMO_ASSIGNMENT_MIN_SECONDS =
  parseInt(process.env.DEMO_ASSIGNMENT_MIN_SECONDS, 10) || 15;
export const DEMO_ASSIGNMENT_MAX_SECONDS =
  parseInt(process.env.DEMO_ASSIGNMENT_MAX_SECONDS, 10) || 20;

export const DEMO_PREP_MIN_SECONDS =
  parseInt(process.env.DEMO_PREP_MIN_SECONDS, 10) || 150;
export const DEMO_PREP_MAX_SECONDS =
  parseInt(process.env.DEMO_PREP_MAX_SECONDS, 10) || 240;

export const ROUTE_DEVIATION_THRESHOLD_METERS =
  Number(process.env.ROUTE_DEVIATION_THRESHOLD_METERS) || 80;

// Default restaurant / destination metadata (Koramangala / Indiranagar) — NO straight-line waypoints
export const DEFAULT_DEMO_ROUTE = {
  restaurant: {
    name: 'BiteBox Partner Kitchen (Koramangala)',
    lat: 12.9352,
    lng: 77.6245,
  },
  destination: {
    address: 'Customer Delivery Address (Indiranagar)',
    lat: 12.9784,
    lng: 77.6408,
  },
  waypoints: [],
};

/**
 * Determine active & next navigation step from Google route steps using distance covered
 */
export function resolveNavigationSteps(steps, distanceCoveredMeters = 0) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      currentStepIndex: -1,
      currentStep: null,
      nextStep: null,
      distanceToNextStepMeters: 0,
    };
  }

  let idx = steps.findIndex((step, i) => {
    const end = Number(step.cumulativeDistanceEndMeters ?? 0);
    return distanceCoveredMeters < end || i === steps.length - 1;
  });

  if (idx < 0) idx = steps.length - 1;

  const currentStep = steps[idx];
  const nextStep = idx + 1 < steps.length ? steps[idx + 1] : null;
  const endMeters = Number(currentStep?.cumulativeDistanceEndMeters ?? 0);
  const distanceToNextStepMeters = Math.max(0, Math.round(endMeters - distanceCoveredMeters));

  return {
    currentStepIndex: idx,
    currentStep,
    nextStep,
    distanceToNextStepMeters,
  };
}

/**
 * Calculate dynamic ETA based on order status, kitchen prep, and actual road route duration
 */
export function calculateDynamicEta({
  orderStatus,
  elapsedSeconds = 0,
  assignmentDurationSeconds = 18,
  prepDurationSeconds = 180,
  routeDurationSeconds = 0,
  remainingRouteDistanceMeters = 0,
  totalRouteDistanceMeters = 0,
  liveRouteDurationSeconds = null,
  now = Date.now(),
}) {
  if (orderStatus === 'delivered' || orderStatus === 'cancelled') {
    return {
      etaAvailable: orderStatus === 'delivered',
      remainingSeconds: 0,
      remainingPrepSeconds: 0,
      remainingTransitSeconds: 0,
      estimatedDeliveryAt: orderStatus === 'delivered' ? new Date(now) : null,
    };
  }

  const effectiveTransitSeconds =
    typeof liveRouteDurationSeconds === 'number' && liveRouteDurationSeconds > 0
      ? liveRouteDurationSeconds
      : routeDurationSeconds;

  if (!effectiveTransitSeconds || effectiveTransitSeconds <= 0) {
    return {
      etaAvailable: false,
      remainingSeconds: null,
      remainingPrepSeconds: null,
      remainingTransitSeconds: null,
      estimatedDeliveryAt: null,
    };
  }

  const prepEndSeconds = assignmentDurationSeconds + prepDurationSeconds;
  let remainingPrepSeconds = 0;
  let remainingTransitSeconds = effectiveTransitSeconds;

  if (orderStatus === 'placed' || orderStatus === 'confirmed' || orderStatus === 'preparing') {
    remainingPrepSeconds = Math.max(0, prepEndSeconds - elapsedSeconds);
  } else if (orderStatus === 'out_for_delivery') {
    remainingPrepSeconds = 0;
    if (
      typeof liveRouteDurationSeconds === 'number' &&
      liveRouteDurationSeconds > 0 &&
      totalRouteDistanceMeters > 0
    ) {
      // Scale recalculated duration proportionally to remaining distance on that active route
      const ratio = Math.min(1, Math.max(0, remainingRouteDistanceMeters / totalRouteDistanceMeters));
      remainingTransitSeconds = Math.max(30, Math.round(liveRouteDurationSeconds * ratio));
    } else if (totalRouteDistanceMeters > 0) {
      const ratio = Math.min(1, Math.max(0, remainingRouteDistanceMeters / totalRouteDistanceMeters));
      remainingTransitSeconds = Math.max(30, Math.round(effectiveTransitSeconds * ratio));
    }
  }

  const remainingSeconds = Math.max(0, Math.round(remainingPrepSeconds + remainingTransitSeconds));
  return {
    etaAvailable: true,
    remainingSeconds,
    remainingPrepSeconds: Math.round(remainingPrepSeconds),
    remainingTransitSeconds: Math.round(remainingTransitSeconds),
    estimatedDeliveryAt: new Date(now + remainingSeconds * 1000),
  };
}

/**
 * Initialize tracking & simulation schedule for a new order (never creates straight-line waypoints)
 */
export const createSimulationSchedule = (placedAt = new Date(), customOptions = {}) => {
  const assignmentDurationSeconds =
    customOptions.assignmentDurationSeconds ||
    Math.floor(
      DEMO_ASSIGNMENT_MIN_SECONDS +
        Math.random() * (DEMO_ASSIGNMENT_MAX_SECONDS - DEMO_ASSIGNMENT_MIN_SECONDS + 1)
    );

  const prepDurationSeconds =
    customOptions.prepDurationSeconds ||
    Math.floor(
      DEMO_PREP_MIN_SECONDS +
        Math.random() * (DEMO_PREP_MAX_SECONDS - DEMO_PREP_MIN_SECONDS + 1)
    );

  const restCoords = normalizeCoordinate(customOptions.restaurantCoordinates) || {
    lat: DEFAULT_DEMO_ROUTE.restaurant.lat,
    lng: DEFAULT_DEMO_ROUTE.restaurant.lng,
  };
  const destCoords = normalizeCoordinate(customOptions.destinationCoordinates) || null;

  const restaurantInfo = {
    name: customOptions.restaurantName || DEFAULT_DEMO_ROUTE.restaurant.name,
    lat: restCoords.lat,
    lng: restCoords.lng,
  };
  const destinationInfo = {
    address: customOptions.destinationAddress || DEFAULT_DEMO_ROUTE.destination.address,
    lat: destCoords?.lat ?? null,
    lng: destCoords?.lng ?? null,
  };

  const routeResult = customOptions.routeResult || null;
  let activeRoute;
  let totalDeliveryDurationSeconds = Number(customOptions.totalDeliveryDurationSeconds) || 0;
  let estimatedDeliveryAt = null;

  if (routeResult?.success && routeResult.route) {
    const route = routeResult.route;
    if (!totalDeliveryDurationSeconds) {
      totalDeliveryDurationSeconds =
        assignmentDurationSeconds + prepDurationSeconds + (route.durationSeconds || 0);
    }
    estimatedDeliveryAt = new Date(placedAt.getTime() + totalDeliveryDurationSeconds * 1000);

    activeRoute = {
      status: 'ready',
      source: route.source || 'google_routes_api',
      error: null,
      encodedPolyline: route.encodedPolyline || '',
      waypoints: route.waypoints || [],
      distanceMeters: route.distanceMeters || computePolylineLengthMeters(route.waypoints),
      durationSeconds: route.durationSeconds || 0,
      steps: route.steps || [],
      restaurant: restaurantInfo,
      destination: destinationInfo,
      calculatedAt: route.calculatedAt || new Date(),
      lastRecalculatedAt: null,
      recalculationCount: 0,
    };
  } else {
    const errorInfo = routeResult?.error || {
      code: destCoords
        ? ROUTE_ERROR_CODES.NETWORK_ERROR
        : ROUTE_ERROR_CODES.MISSING_DELIVERY_COORDINATES,
      message: destCoords
        ? 'Road route has not been computed yet.'
        : 'Delivery address coordinates are missing.',
    };

    if (totalDeliveryDurationSeconds > 0) {
      estimatedDeliveryAt = new Date(placedAt.getTime() + totalDeliveryDurationSeconds * 1000);
    }

    activeRoute = {
      status: routeResult ? 'unavailable' : 'pending',
      source: 'unavailable',
      error: errorInfo,
      encodedPolyline: '',
      waypoints: [],
      distanceMeters: 0,
      durationSeconds: 0,
      steps: [],
      restaurant: restaurantInfo,
      destination: destinationInfo,
      calculatedAt: null,
      lastRecalculatedAt: null,
      recalculationCount: 0,
    };
  }

  return {
    assignmentDurationSeconds,
    prepDurationSeconds,
    totalDeliveryDurationSeconds,
    estimatedDeliveryAt,
    trackingMode: 'simulated',
    demoSimulation: true,
    activeRoute,
    demoRoute: {
      restaurant: restaurantInfo,
      destination: destinationInfo,
      waypoints: activeRoute.waypoints,
    },
  };
};

/**
 * Attach or replace the road route on an order while preserving original restaurant pickup info
 */
export function applyRouteToOrder(order, routeResult, options = {}) {
  if (!order) return order;

  const existingRestaurant =
    order.activeRoute?.restaurant?.lat !== undefined
      ? order.activeRoute.restaurant
      : order.demoRoute?.restaurant || DEFAULT_DEMO_ROUTE.restaurant;

  const existingDestination =
    order.activeRoute?.destination?.lat !== undefined
      ? order.activeRoute.destination
      : order.demoRoute?.destination || {
          address: order.deliveryAddress?.fullAddress || 'Delivery Address',
          lat: order.deliveryAddress?.coordinates?.lat ?? null,
          lng: order.deliveryAddress?.coordinates?.lng ?? null,
        };

  if (!routeResult?.success || !routeResult.route) {
    order.activeRoute = {
      status: 'unavailable',
      source: 'unavailable',
      error: routeResult?.error || {
        code: ROUTE_ERROR_CODES.NO_ROUTE_FOUND,
        message: 'Unable to calculate a road route.',
      },
      encodedPolyline: '',
      waypoints: [],
      distanceMeters: 0,
      durationSeconds: 0,
      steps: [],
      restaurant: existingRestaurant,
      destination: existingDestination,
    };
    if (order.demoRoute) {
      order.demoRoute.waypoints = [];
    }
    return order;
  }

  const route = routeResult.route;
  const isRecalculation = Boolean(options.isRecalculation);
  const prevCount = order.activeRoute?.recalculationCount || 0;
  const now = new Date();

  order.activeRoute = {
    status: 'ready',
    source: route.source || 'google_routes_api',
    error: null,
    encodedPolyline: route.encodedPolyline || '',
    waypoints: route.waypoints || [],
    distanceMeters: route.distanceMeters || computePolylineLengthMeters(route.waypoints),
    durationSeconds: route.durationSeconds || 0,
    steps: route.steps || [],
    restaurant: existingRestaurant,
    destination: existingDestination,
    calculatedAt: order.activeRoute?.calculatedAt || now,
    lastRecalculatedAt: isRecalculation ? now : order.activeRoute?.lastRecalculatedAt || null,
    recalculationCount: isRecalculation ? prevCount + 1 : prevCount,
  };

  // Sync demoRoute metadata without erasing original restaurant pickup coordinates
  order.demoRoute = {
    restaurant: existingRestaurant,
    destination: existingDestination,
    waypoints: route.waypoints || [],
  };

  // Update dynamic total duration & ETA based on real road route duration
  const assignmentSec = order.assignmentDurationSeconds || 18;
  const prepSec = order.prepDurationSeconds || 180;
  const placedMs = new Date(order.placedAt || order.createdAt || now).getTime();
  const elapsedSec = Math.max(0, Math.floor((now.getTime() - placedMs) / 1000));

  if (order.orderStatus === 'out_for_delivery') {
    order.estimatedDeliveryAt = new Date(now.getTime() + (route.durationSeconds || 0) * 1000);
    order.totalDeliveryDurationSeconds = elapsedSec + (route.durationSeconds || 0);
  } else {
    order.totalDeliveryDurationSeconds = assignmentSec + prepSec + (route.durationSeconds || 0);
    order.estimatedDeliveryAt = new Date(placedMs + order.totalDeliveryDurationSeconds * 1000);
  }

  return order;
}

/**
 * Interpolate coordinate position along a decoded road polyline
 * @param {Array<[number, number]>} waypoints
 * @param {number} progress (0.0 to 1.0)
 * @returns {{ lat: number, lng: number } | null}
 */
export const interpolateRoutePosition = (waypoints, progress) => {
  const result = interpolateAlongRoute(waypoints, progress);
  if (!result) return null;
  return { lat: result.lat, lng: result.lng };
};

/**
 * Apply an authorized real GPS location update from a delivery partner app.
 * Automatically detects route deviation (> threshold) and recalculates the road route
 * while preserving original restaurant pickup information.
 */
export async function applyLiveRiderLocation(order, gpsPayload, options = {}) {
  const coordCheck = validateCoordinates(gpsPayload, 'rider');
  if (!coordCheck.valid) {
    return {
      success: false,
      error: { code: coordCheck.code, message: coordCheck.message },
    };
  }

  const riderCoords = coordCheck.coords;
  const thresholdMeters =
    Number(options.deviationThresholdMeters) || ROUTE_DEVIATION_THRESHOLD_METERS;
  const routeComputer = options.routeComputer || computeDrivingRoute;
  const now = gpsPayload.timestamp ? new Date(gpsPayload.timestamp) : new Date();

  order.trackingMode = 'live_gps';
  order.demoSimulation = false;
  order.liveRiderLocation = {
    lat: riderCoords.lat,
    lng: riderCoords.lng,
    heading: Number.isFinite(Number(gpsPayload.heading)) ? Number(gpsPayload.heading) : 0,
    speedKmh: Number.isFinite(Number(gpsPayload.speedKmh)) ? Number(gpsPayload.speedKmh) : 0,
    accuracyMeters: Number.isFinite(Number(gpsPayload.accuracyMeters))
      ? Number(gpsPayload.accuracyMeters)
      : undefined,
    updatedAt: now,
  };

  if (order.orderStatus === 'confirmed' || order.orderStatus === 'preparing') {
    // Do not force status backwards, only record live coordinates
  }

  const activeWaypoints = getOrderRouteWaypoints(order);
  const destCoords = normalizeCoordinate(
    order.activeRoute?.destination ||
      order.demoRoute?.destination ||
      order.deliveryAddress?.coordinates
  );

  let deviationMeters = 0;
  let recalculated = false;
  let recalculationError = null;

  if (activeWaypoints.length >= 2) {
    deviationMeters = pointToPolylineDistanceMeters(riderCoords, activeWaypoints);
  }

  // Trigger route recalculation if rider deviated significantly (> threshold) or no route exists yet
  const needsRecalc =
    Boolean(destCoords) &&
    (activeWaypoints.length < 2 || deviationMeters > thresholdMeters);

  if (needsRecalc) {
    const routeResult = await routeComputer(riderCoords, destCoords, {
      originRole: 'rider',
      destinationRole: 'destination',
    });

    if (routeResult.success) {
      applyRouteToOrder(order, routeResult, { isRecalculation: activeWaypoints.length >= 2 });
      recalculated = true;
    } else {
      recalculationError = routeResult.error;
    }
  } else if (activeWaypoints.length >= 2 && order.activeRoute?.status === 'ready') {
    // Minor GPS jitter within threshold: update ETA proportionally without calling Routes API
    const progressInfo = findProgressOnRoute(riderCoords, activeWaypoints);
    if (progressInfo && order.activeRoute.durationSeconds > 0) {
      const ratio =
        progressInfo.totalDistanceMeters > 0
          ? progressInfo.remainingDistanceMeters / progressInfo.totalDistanceMeters
          : 0;
      const remainingTransit = Math.max(
        15,
        Math.round(order.activeRoute.durationSeconds * ratio)
      );
      order.estimatedDeliveryAt = new Date(now.getTime() + remainingTransit * 1000);
    }
  }

  return {
    success: true,
    recalculated,
    deviationMeters,
    thresholdMeters,
    recalculationError,
    liveRiderLocation: order.liveRiderLocation,
  };
}

/**
 * Helper to resolve decoded road waypoints from an order (never invents straight-line points)
 */
export function getOrderRouteWaypoints(order) {
  if (!order) return [];

  if (order.activeRoute?.status === 'ready') {
    if (Array.isArray(order.activeRoute.waypoints) && order.activeRoute.waypoints.length >= 2) {
      return order.activeRoute.waypoints;
    }
    if (order.activeRoute.encodedPolyline) {
      return decodeEncodedPolyline(order.activeRoute.encodedPolyline);
    }
  }

  if (Array.isArray(order.demoRoute?.waypoints) && order.demoRoute.waypoints.length >= 2) {
    return order.demoRoute.waypoints;
  }

  return [];
}

/**
 * Evaluate order progress and return full navigation + tracking payload
 * @param {Object} order - Mongoose Order doc or fallback object
 * @returns {Promise<Object>} Tracking details payload
 */
export const evaluateOrderTracking = async (order) => {
  if (!order) return null;

  const orderId = order.orderId;
  const isCancelled = order.orderStatus === 'cancelled';
  const isDelivered = order.orderStatus === 'delivered';
  const isLiveGps = order.trackingMode === 'live_gps' && Boolean(order.liveRiderLocation?.lat);

  const placedTime = new Date(order.placedAt || order.createdAt || Date.now()).getTime();
  const now = Date.now();
  const elapsedSeconds = Math.max(0, Math.floor((now - placedTime) / 1000));

  const assignmentSeconds = order.assignmentDurationSeconds || 18;
  const prepSeconds = order.prepDurationSeconds || 180;
  const waypoints = getOrderRouteWaypoints(order);
  const hasReadyRoute = waypoints.length >= 2 && order.activeRoute?.status !== 'unavailable';

  const routeDistanceMeters =
    order.activeRoute?.distanceMeters || (hasReadyRoute ? computePolylineLengthMeters(waypoints) : 0);
  const routeDurationSeconds = order.activeRoute?.durationSeconds || 0;

  // Determine lifecycle schedule durations
  const explicitTotal = Number(order.totalDeliveryDurationSeconds) || 0;
  const prepStart = assignmentSeconds + 40;
  const outForDeliveryStart =
    explicitTotal > 0
      ? Math.max(prepStart + 30, Math.floor(explicitTotal * 0.4))
      : assignmentSeconds + prepSeconds;
  const lifecycleTotalSeconds =
    explicitTotal > 0
      ? explicitTotal
      : outForDeliveryStart + (routeDurationSeconds > 0 ? routeDurationSeconds : 420);

  let currentStatus = order.orderStatus || 'placed';
  let hasChanges = false;

  if (!isCancelled && !isDelivered && !isLiveGps) {
    if (elapsedSeconds >= assignmentSeconds && !order.deliveryPartner) {
      const partner = await assignDeliveryPartner(orderId);
      order.deliveryPartner = partner;
      order.deliveryPartnerAssignedAt = new Date();
      if (currentStatus === 'placed') {
        currentStatus = 'confirmed';
        order.orderStatus = 'confirmed';
      }
      hasChanges = true;
    }

    if (elapsedSeconds >= lifecycleTotalSeconds && hasReadyRoute) {
      if (currentStatus !== 'delivered') {
        currentStatus = 'delivered';
        order.orderStatus = 'delivered';
        order.deliveryCompletedAt = new Date();
        order.deliveredAt = new Date();
        await releaseDeliveryPartner(orderId);
        hasChanges = true;
      }
    } else if (elapsedSeconds >= lifecycleTotalSeconds && explicitTotal > 0) {
      // Legacy unit-test schedule completion when no external route is attached
      if (currentStatus !== 'delivered') {
        currentStatus = 'delivered';
        order.orderStatus = 'delivered';
        order.deliveryCompletedAt = new Date();
        order.deliveredAt = new Date();
        await releaseDeliveryPartner(orderId);
        hasChanges = true;
      }
    } else if (elapsedSeconds >= outForDeliveryStart) {
      if (currentStatus !== 'out_for_delivery') {
        currentStatus = 'out_for_delivery';
        order.orderStatus = 'out_for_delivery';
        hasChanges = true;
      }
    } else if (elapsedSeconds >= prepStart) {
      if (currentStatus !== 'preparing') {
        currentStatus = 'preparing';
        order.orderStatus = 'preparing';
        hasChanges = true;
      }
    } else if (elapsedSeconds >= assignmentSeconds) {
      if (currentStatus !== 'confirmed') {
        currentStatus = 'confirmed';
        order.orderStatus = 'confirmed';
        hasChanges = true;
      }
    }
  }

  if (hasChanges && typeof order.save === 'function') {
    try {
      await order.save();
    } catch (saveErr) {
      console.warn('⚠️ Order status persistence warning:', saveErr.message);
    }
  }

  const restaurantInfo =
    (order.activeRoute?.restaurant?.lat !== undefined && order.activeRoute.restaurant) ||
    (order.demoRoute?.restaurant?.lat !== undefined && order.demoRoute.restaurant) ||
    DEFAULT_DEMO_ROUTE.restaurant;

  const destinationInfo =
    (order.activeRoute?.destination?.lat !== undefined && order.activeRoute.destination) ||
    (order.demoRoute?.destination?.lat !== undefined && order.demoRoute.destination) || {
      address: order.deliveryAddress?.fullAddress || 'Delivery Address',
      lat: order.deliveryAddress?.coordinates?.lat ?? null,
      lng: order.deliveryAddress?.coordinates?.lng ?? null,
    };

  let simulationProgress = 0;
  let routeProgress = 0;
  let heading = 0;
  let distanceCoveredMeters = 0;
  let remainingDistanceMeters = routeDistanceMeters;
  let currentLocation = {
    lat: restaurantInfo.lat,
    lng: restaurantInfo.lng,
  };
  let deviationMeters = 0;

  if (isLiveGps) {
    currentLocation = {
      lat: order.liveRiderLocation.lat,
      lng: order.liveRiderLocation.lng,
    };
    heading = order.liveRiderLocation.heading || 0;

    if (hasReadyRoute) {
      const progressInfo = findProgressOnRoute(currentLocation, waypoints);
      if (progressInfo) {
        routeProgress = progressInfo.progress;
        distanceCoveredMeters = progressInfo.distanceCoveredMeters;
        remainingDistanceMeters = progressInfo.remainingDistanceMeters;
        deviationMeters = progressInfo.deviationMeters;
        if (!order.liveRiderLocation.heading) {
          heading = progressInfo.heading;
        }
      }
    }
    if (currentStatus === 'delivered') {
      routeProgress = 1;
      remainingDistanceMeters = 0;
    }
  } else if (currentStatus === 'out_for_delivery') {
    const transitDuration = Math.max(1, lifecycleTotalSeconds - outForDeliveryStart);
    const transitElapsed = Math.max(0, elapsedSeconds - outForDeliveryStart);
    simulationProgress = Math.min(1, Math.max(0, transitElapsed / transitDuration));
    routeProgress = hasReadyRoute ? simulationProgress : 0;

    if (hasReadyRoute) {
      const state = interpolateAlongRoute(waypoints, simulationProgress);
      if (state) {
        currentLocation = { lat: state.lat, lng: state.lng };
        heading = state.heading;
        distanceCoveredMeters = state.distanceCoveredMeters;
        remainingDistanceMeters = state.remainingDistanceMeters;
      }
    }
  } else if (currentStatus === 'delivered') {
    simulationProgress = 1;
    routeProgress = 1;
    remainingDistanceMeters = 0;
    distanceCoveredMeters = routeDistanceMeters;
    if (hasReadyRoute) {
      const lastPoint = waypoints[waypoints.length - 1];
      currentLocation = { lat: lastPoint[0], lng: lastPoint[1] };
    } else if (destinationInfo?.lat && destinationInfo?.lng) {
      currentLocation = { lat: destinationInfo.lat, lng: destinationInfo.lng };
    }
  }

  // Dynamic ETA calculation (uses actual road duration when available; preserves explicit test schedules)
  const effectiveDurationForEta =
    routeDurationSeconds > 0
      ? routeDurationSeconds
      : explicitTotal > 0
      ? Math.max(0, explicitTotal - outForDeliveryStart)
      : 0;

  const eta = calculateDynamicEta({
    orderStatus: currentStatus,
    elapsedSeconds,
    assignmentDurationSeconds: assignmentSeconds,
    prepDurationSeconds: Math.max(0, outForDeliveryStart - assignmentSeconds),
    routeDurationSeconds: effectiveDurationForEta,
    remainingRouteDistanceMeters: remainingDistanceMeters,
    totalRouteDistanceMeters: routeDistanceMeters,
    liveRouteDurationSeconds: isLiveGps ? routeDurationSeconds : null,
    now,
  });

  // Preserve fixed estimatedDeliveryAt when explicitTotal was passed without a Google route (legacy test support)
  let remainingSeconds = eta.remainingSeconds;
  let estimatedDeliveryAt = eta.estimatedDeliveryAt;
  if (!hasReadyRoute && explicitTotal > 0 && currentStatus !== 'delivered' && currentStatus !== 'cancelled') {
    const estTime = order.estimatedDeliveryAt
      ? new Date(order.estimatedDeliveryAt).getTime()
      : placedTime + explicitTotal * 1000;
    remainingSeconds = Math.max(0, Math.floor((estTime - now) / 1000));
    estimatedDeliveryAt = new Date(estTime);
  }

  const steps = Array.isArray(order.activeRoute?.steps) ? order.activeRoute.steps : [];
  const navSteps = resolveNavigationSteps(steps, distanceCoveredMeters);

  return {
    orderId: order.orderId,
    orderStatus: currentStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    deliveryPartner: order.deliveryPartner || null,
    deliveryPartnerAssignedAt: order.deliveryPartnerAssignedAt || null,
    placedAt: order.placedAt || order.createdAt,
    estimatedDeliveryAt,
    remainingSeconds,
    etaAvailable: Boolean(estimatedDeliveryAt),
    deliveryCompletedAt: order.deliveryCompletedAt || null,

    // Mode & source labeling
    trackingMode: isLiveGps ? 'live_gps' : 'simulated',
    isSimulated: !isLiveGps,
    demoTracking: !isLiveGps,
    lastLocationUpdatedAt: isLiveGps ? order.liveRiderLocation.updatedAt : null,

    // Road route & navigation payload
    routeStatus: hasReadyRoute
      ? 'ready'
      : order.activeRoute?.status || 'unavailable',
    routeSource: hasReadyRoute
      ? order.activeRoute?.source || 'google_routes_api'
      : 'unavailable',
    routeError: hasReadyRoute ? null : order.activeRoute?.error || null,
    encodedPolyline: hasReadyRoute ? order.activeRoute?.encodedPolyline || '' : '',
    route: hasReadyRoute ? waypoints : [],
    steps,
    currentStepIndex: navSteps.currentStepIndex,
    currentStep: navSteps.currentStep,
    nextStep: navSteps.nextStep,
    distanceToNextStepMeters: navSteps.distanceToNextStepMeters,
    totalDistanceMeters: routeDistanceMeters,
    remainingDistanceMeters,
    distanceCoveredMeters,
    routeDurationSeconds,
    routeProgress,
    recalculationCount: order.activeRoute?.recalculationCount || 0,
    lastRecalculatedAt: order.activeRoute?.lastRecalculatedAt || null,
    deviationMeters,

    restaurant: restaurantInfo,
    destination: destinationInfo,
    currentLocation,
    heading,
    speedKmh: isLiveGps
      ? order.liveRiderLocation.speedKmh || 0
      : currentStatus === 'out_for_delivery' && hasReadyRoute
      ? 26
      : 0,
    simulationProgress,
  };
};
