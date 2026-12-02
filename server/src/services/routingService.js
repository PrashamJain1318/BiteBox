/**
 * BiteBox Road-Based Routing & Geometry Service
 * Integrates with Google Maps Routes API v2 (DRIVE travel mode) and provides
 * encoded polyline decoding, distance/bearing math, and route deviation detection.
 */

const GOOGLE_ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const DEFAULT_EARTH_RADIUS_METERS = 6371000;

export const ROUTE_ERROR_CODES = {
  MISSING_API_KEY: 'MISSING_API_KEY',
  ROUTES_API_NOT_ENABLED: 'ROUTES_API_NOT_ENABLED',
  BILLING_NOT_ENABLED: 'BILLING_NOT_ENABLED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  INVALID_COORDINATES: 'INVALID_COORDINATES',
  MISSING_RESTAURANT_COORDINATES: 'MISSING_RESTAURANT_COORDINATES',
  MISSING_DELIVERY_COORDINATES: 'MISSING_DELIVERY_COORDINATES',
  NO_ROUTE_FOUND: 'NO_ROUTE_FOUND',
  NETWORK_ERROR: 'NETWORK_ERROR',
};

/**
 * Normalize coordinate input ({ lat, lng } | { latitude, longitude } | [lat, lng])
 */
export function normalizeCoordinate(coord) {
  if (!coord) return null;

  let lat;
  let lng;

  if (Array.isArray(coord) && coord.length >= 2) {
    lat = Number(coord[0]);
    lng = Number(coord[1]);
  } else if (typeof coord === 'object') {
    lat = Number(coord.lat ?? coord.latitude);
    lng = Number(coord.lng ?? coord.longitude);
  } else {
    return null;
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return { lat, lng };
}

/**
 * Validate coordinate pair and return structured error if missing or out of bounds
 */
export function validateCoordinates(coord, role = 'origin') {
  if (coord === null || coord === undefined) {
    const code =
      role === 'restaurant'
        ? ROUTE_ERROR_CODES.MISSING_RESTAURANT_COORDINATES
        : role === 'destination'
        ? ROUTE_ERROR_CODES.MISSING_DELIVERY_COORDINATES
        : ROUTE_ERROR_CODES.INVALID_COORDINATES;

    const label =
      role === 'restaurant'
        ? 'Restaurant pickup coordinates are missing.'
        : role === 'destination'
        ? 'Delivery address coordinates are missing.'
        : 'Coordinates are missing.';

    return { valid: false, code, message: label };
  }

  const normalized = normalizeCoordinate(coord);
  if (!normalized) {
    return {
      valid: false,
      code: ROUTE_ERROR_CODES.INVALID_COORDINATES,
      message: `Invalid ${role} coordinates provided.`,
    };
  }

  const { lat, lng } = normalized;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
    return {
      valid: false,
      code: ROUTE_ERROR_CODES.INVALID_COORDINATES,
      message: `${role} coordinates (${lat}, ${lng}) are outside valid range.`,
    };
  }

  return { valid: true, coords: normalized };
}

/**
 * Decode Google's encoded polyline string into [[lat, lng], ...] coordinate pairs
 */
export function decodeEncodedPolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];

  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    if (index >= encoded.length) break;

    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push([Number((lat / 1e5).toFixed(6)), Number((lng / 1e5).toFixed(6))]);
  }

  return points;
}

/**
 * Encode [[lat, lng], ...] coordinates using Google Polyline Algorithm
 */
export function encodePolyline(points) {
  if (!Array.isArray(points) || points.length === 0) return '';

  const encodeSigned = (num) => {
    let value = num < 0 ? ~(num << 1) : num << 1;
    let out = '';
    while (value >= 0x20) {
      out += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
      value >>= 5;
    }
    out += String.fromCharCode(value + 63);
    return out;
  };

  let prevLat = 0;
  let prevLng = 0;
  let result = '';

  for (const pt of points) {
    const norm = normalizeCoordinate(pt);
    if (!norm) continue;
    const latE5 = Math.round(norm.lat * 1e5);
    const lngE5 = Math.round(norm.lng * 1e5);
    result += encodeSigned(latE5 - prevLat);
    result += encodeSigned(lngE5 - prevLng);
    prevLat = latE5;
    prevLng = lngE5;
  }

  return result;
}

/**
 * Haversine distance in meters between two lat/lng points
 */
export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return DEFAULT_EARTH_RADIUS_METERS * c;
}

/**
 * Total polyline length in meters
 */
export function computePolylineLengthMeters(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = normalizeCoordinate(coords[i]);
    const b = normalizeCoordinate(coords[i + 1]);
    if (a && b) {
      total += haversineDistanceMeters(a.lat, a.lng, b.lat, b.lng);
    }
  }
  return Math.round(total);
}

/**
 * Initial forward azimuth / bearing in degrees (0 = North, 90 = East)
 */
export function computeBearingDegrees(lat1, lng1, lat2, lng2) {
  if (lat1 === lat2 && lng1 === lng2) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Interpolate position, heading, and remaining distance along a road polyline
 * using real Haversine segment lengths.
 */
export function interpolateAlongRoute(coords, progress) {
  if (!Array.isArray(coords) || coords.length === 0) {
    return null;
  }

  const normalized = coords.map(normalizeCoordinate).filter(Boolean);
  if (normalized.length === 0) return null;

  const totalDistanceMeters = computePolylineLengthMeters(normalized);

  if (normalized.length === 1 || progress <= 0) {
    const heading =
      normalized.length > 1
        ? computeBearingDegrees(
            normalized[0].lat,
            normalized[0].lng,
            normalized[1].lat,
            normalized[1].lng
          )
        : 0;
    return {
      lat: normalized[0].lat,
      lng: normalized[0].lng,
      heading: Math.round(heading),
      distanceCoveredMeters: 0,
      remainingDistanceMeters: totalDistanceMeters,
      totalDistanceMeters,
      segmentIndex: 0,
    };
  }

  if (progress >= 1 || totalDistanceMeters === 0) {
    const lastIdx = normalized.length - 1;
    const prev = normalized[Math.max(0, lastIdx - 1)];
    const last = normalized[lastIdx];
    const heading = computeBearingDegrees(prev.lat, prev.lng, last.lat, last.lng);
    return {
      lat: last.lat,
      lng: last.lng,
      heading: Math.round(heading),
      distanceCoveredMeters: totalDistanceMeters,
      remainingDistanceMeters: 0,
      totalDistanceMeters,
      segmentIndex: Math.max(0, lastIdx - 1),
    };
  }

  const targetDist = progress * totalDistanceMeters;
  let accumulated = 0;

  for (let i = 0; i < normalized.length - 1; i++) {
    const a = normalized[i];
    const b = normalized[i + 1];
    const segLen = haversineDistanceMeters(a.lat, a.lng, b.lat, b.lng);

    if (accumulated + segLen >= targetDist || i === normalized.length - 2) {
      const segT = segLen > 0 ? Math.min(1, Math.max(0, (targetDist - accumulated) / segLen)) : 0;
      const lat = Number((a.lat + (b.lat - a.lat) * segT).toFixed(6));
      const lng = Number((a.lng + (b.lng - a.lng) * segT).toFixed(6));
      const heading = computeBearingDegrees(a.lat, a.lng, b.lat, b.lng);

      return {
        lat,
        lng,
        heading: Math.round(heading),
        distanceCoveredMeters: Math.round(targetDist),
        remainingDistanceMeters: Math.max(0, Math.round(totalDistanceMeters - targetDist)),
        totalDistanceMeters,
        segmentIndex: i,
      };
    }

    accumulated += segLen;
  }

  const last = normalized[normalized.length - 1];
  return {
    lat: last.lat,
    lng: last.lng,
    heading: 0,
    distanceCoveredMeters: totalDistanceMeters,
    remainingDistanceMeters: 0,
    totalDistanceMeters,
    segmentIndex: normalized.length - 2,
  };
}

/**
 * Project a point onto segment A-B in local tangent plane meters
 */
function projectPointToSegmentMeters(p, a, b) {
  const refLatRad = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const metersPerLat = 111320;
  const metersPerLng = 111320 * Math.cos(refLatRad);

  const ax = 0;
  const ay = 0;
  const bx = (b.lng - a.lng) * metersPerLng;
  const by = (b.lat - a.lat) * metersPerLat;
  const px = (p.lng - a.lng) * metersPerLng;
  const py = (p.lat - a.lat) * metersPerLat;

  const abLenSq = bx * bx + by * by;
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / abLenSq)) : 0;

  const projX = ax + t * bx;
  const projY = ay + t * by;
  const dx = px - projX;
  const dy = py - projY;

  return {
    distanceMeters: Math.sqrt(dx * dx + dy * dy),
    t,
    snappedPoint: {
      lat: Number((a.lat + t * (b.lat - a.lat)).toFixed(6)),
      lng: Number((a.lng + t * (b.lng - a.lng)).toFixed(6)),
    },
  };
}

/**
 * Compute shortest perpendicular distance (in meters) from a GPS point to a road polyline
 */
export function pointToPolylineDistanceMeters(point, coords) {
  const p = normalizeCoordinate(point);
  if (!p || !Array.isArray(coords) || coords.length === 0) return Infinity;

  const normalized = coords.map(normalizeCoordinate).filter(Boolean);
  if (normalized.length === 0) return Infinity;
  if (normalized.length === 1) {
    return haversineDistanceMeters(p.lat, p.lng, normalized[0].lat, normalized[0].lng);
  }

  let minDist = Infinity;
  for (let i = 0; i < normalized.length - 1; i++) {
    const { distanceMeters } = projectPointToSegmentMeters(p, normalized[i], normalized[i + 1]);
    if (distanceMeters < minDist) {
      minDist = distanceMeters;
    }
  }
  return Math.round(minDist * 10) / 10;
}

/**
 * Project a live GPS coordinate onto the planned road route to determine
 * progress, distance covered, remaining distance, and lateral deviation.
 */
export function findProgressOnRoute(point, coords) {
  const p = normalizeCoordinate(point);
  if (!p || !Array.isArray(coords) || coords.length < 2) return null;

  const normalized = coords.map(normalizeCoordinate).filter(Boolean);
  if (normalized.length < 2) return null;

  const totalDistanceMeters = computePolylineLengthMeters(normalized);
  let bestDist = Infinity;
  let bestDistanceCovered = 0;
  let bestSnapped = normalized[0];
  let bestHeading = 0;
  let accumulated = 0;

  for (let i = 0; i < normalized.length - 1; i++) {
    const a = normalized[i];
    const b = normalized[i + 1];
    const segLen = haversineDistanceMeters(a.lat, a.lng, b.lat, b.lng);
    const proj = projectPointToSegmentMeters(p, a, b);

    if (proj.distanceMeters < bestDist) {
      bestDist = proj.distanceMeters;
      bestDistanceCovered = accumulated + proj.t * segLen;
      bestSnapped = proj.snappedPoint;
      bestHeading = computeBearingDegrees(a.lat, a.lng, b.lat, b.lng);
    }

    accumulated += segLen;
  }

  const progress =
    totalDistanceMeters > 0 ? Math.min(1, Math.max(0, bestDistanceCovered / totalDistanceMeters)) : 0;

  return {
    progress,
    distanceCoveredMeters: Math.round(bestDistanceCovered),
    remainingDistanceMeters: Math.max(0, Math.round(totalDistanceMeters - bestDistanceCovered)),
    totalDistanceMeters,
    deviationMeters: Math.round(bestDist * 10) / 10,
    snappedPoint: bestSnapped,
    heading: Math.round(bestHeading),
  };
}

/**
 * Parse Google Routes API duration strings (e.g. "542s" -> 542)
 */
export function parseGoogleDurationSeconds(durationStr) {
  if (typeof durationStr === 'number' && Number.isFinite(durationStr)) {
    return Math.max(0, Math.round(durationStr));
  }
  if (typeof durationStr !== 'string') return 0;
  const match = durationStr.match(/^([\d.]+)s$/);
  return match ? Math.max(0, Math.round(Number(match[1]))) : 0;
}

/**
 * Classify Google Routes API HTTP / RPC error payloads into user-safe diagnostic codes
 */
export function classifyGoogleRoutesError(status, payload) {
  const message = payload?.error?.message || payload?.message || '';
  const lowerMsg = message.toLowerCase();
  const reason =
    payload?.error?.details?.find((d) => d.reason)?.reason ||
    payload?.error?.status ||
    '';

  if (
    lowerMsg.includes('billing') ||
    reason === 'BILLING_DISABLED'
  ) {
    return {
      code: ROUTE_ERROR_CODES.BILLING_NOT_ENABLED,
      message: 'Google Maps billing is not enabled for this API project.',
    };
  }

  if (
    status === 429 ||
    reason === 'RATE_LIMIT_EXCEEDED' ||
    reason === 'RESOURCE_EXHAUSTED' ||
    lowerMsg.includes('quota')
  ) {
    return {
      code: ROUTE_ERROR_CODES.QUOTA_EXCEEDED,
      message: 'Google Routes API quota exceeded. Please retry shortly.',
    };
  }

  if (
    status === 403 ||
    reason === 'ACCESS_DENIED' ||
    reason === 'SERVICE_DISABLED' ||
    lowerMsg.includes('permission denied') ||
    lowerMsg.includes('not been used') ||
    lowerMsg.includes('not enabled')
  ) {
    return {
      code: ROUTE_ERROR_CODES.ROUTES_API_NOT_ENABLED,
      message:
        'Google Routes API is not enabled or lacks permission for this API key.',
    };
  }

  if (status === 400 || lowerMsg.includes('invalid')) {
    return {
      code: ROUTE_ERROR_CODES.INVALID_COORDINATES,
      message: message || 'Invalid route coordinates or request.',
    };
  }

  return {
    code: ROUTE_ERROR_CODES.NETWORK_ERROR,
    message: message || `Google Routes API returned status ${status}.`,
  };
}

/**
 * Normalize a Google Routes API route object into BiteBox's canonical route structure
 */
export function normalizeGoogleRouteResponse(route, origin, destination, source = 'google_routes_api') {
  const encodedPolyline = route?.polyline?.encodedPolyline || '';
  const decodedWaypoints = decodeEncodedPolyline(encodedPolyline);

  if (decodedWaypoints.length < 2) {
    return {
      success: false,
      error: {
        code: ROUTE_ERROR_CODES.NO_ROUTE_FOUND,
        message: 'Routing response did not include road polyline geometry.',
      },
    };
  }

  const leg = Array.isArray(route.legs) && route.legs.length > 0 ? route.legs[0] : null;
  const distanceMeters =
    Number(route.distanceMeters || leg?.distanceMeters) ||
    computePolylineLengthMeters(decodedWaypoints);
  const durationSeconds =
    parseGoogleDurationSeconds(route.duration || leg?.duration) ||
    Math.max(60, Math.round(distanceMeters / 7.5)); // fallback ~27 km/h only if duration omitted

  const rawSteps = Array.isArray(leg?.steps) ? leg.steps : [];
  let runningDist = 0;

  const steps = rawSteps
    .map((step, index) => {
      const stepDist = Number(step.distanceMeters) || 0;
      const stepDur = parseGoogleDurationSeconds(step.staticDuration);
      const stepStart = normalizeCoordinate(step.startLocation?.latLng);
      const stepEnd = normalizeCoordinate(step.endLocation?.latLng);
      const startDist = runningDist;
      runningDist += stepDist;

      return {
        index,
        instruction: String(step.navigationInstruction?.instructions || '').trim(),
        maneuver: step.navigationInstruction?.maneuver || 'MANEUVER_UNSPECIFIED',
        distanceMeters: stepDist,
        durationSeconds: stepDur,
        startLocation: stepStart,
        endLocation: stepEnd,
        cumulativeDistanceStartMeters: startDist,
        cumulativeDistanceEndMeters: runningDist,
      };
    })
    .filter((s) => s.instruction || s.distanceMeters > 0);

  return {
    success: true,
    route: {
      status: 'ready',
      source,
      error: null,
      origin,
      destination,
      encodedPolyline,
      waypoints: decodedWaypoints,
      distanceMeters,
      durationSeconds,
      steps,
      calculatedAt: new Date(),
    },
  };
}

/**
 * Compute a road-based driving route between origin and destination
 * using Google Routes API v2 (`DRIVE` travel mode).
 */
export async function computeDrivingRoute(originInput, destinationInput, options = {}) {
  const originCheck = validateCoordinates(originInput, options.originRole || 'restaurant');
  if (!originCheck.valid) {
    return {
      success: false,
      error: { code: originCheck.code, message: originCheck.message },
    };
  }

  const destCheck = validateCoordinates(destinationInput, options.destinationRole || 'destination');
  if (!destCheck.valid) {
    return {
      success: false,
      error: { code: destCheck.code, message: destCheck.message },
    };
  }

  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    return {
      success: false,
      error: {
        code: ROUTE_ERROR_CODES.MISSING_API_KEY,
        message: 'Server Google Maps API key (GOOGLE_MAPS_API_KEY) is missing.',
      },
    };
  }

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      success: false,
      error: {
        code: ROUTE_ERROR_CODES.NETWORK_ERROR,
        message: 'Fetch client unavailable for routing request.',
      },
    };
  }

  const timeoutMs = Number(options.timeoutMs) || 6000;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(GOOGLE_ROUTES_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey.trim(),
        'X-Goog-FieldMask': [
          'routes.duration',
          'routes.distanceMeters',
          'routes.polyline.encodedPolyline',
          'routes.legs.duration',
          'routes.legs.distanceMeters',
          'routes.legs.steps.distanceMeters',
          'routes.legs.steps.staticDuration',
          'routes.legs.steps.polyline.encodedPolyline',
          'routes.legs.steps.navigationInstruction',
          'routes.legs.steps.startLocation',
          'routes.legs.steps.endLocation',
        ].join(','),
      },
      body: JSON.stringify({
        origin: {
          location: {
            latLng: {
              latitude: originCheck.coords.lat,
              longitude: originCheck.coords.lng,
            },
          },
        },
        destination: {
          location: {
            latLng: {
              latitude: destCheck.coords.lat,
              longitude: destCheck.coords.lng,
            },
          },
        },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        computeAlternativeRoutes: false,
        languageCode: 'en-US',
        units: 'METRIC',
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        error: classifyGoogleRoutesError(response.status, data),
      };
    }

    const firstRoute = Array.isArray(data?.routes) ? data.routes[0] : null;
    if (!firstRoute) {
      return {
        success: false,
        error: {
          code: ROUTE_ERROR_CODES.NO_ROUTE_FOUND,
          message: 'No driving route found between the restaurant and delivery address.',
        },
      };
    }

    return normalizeGoogleRouteResponse(
      firstRoute,
      originCheck.coords,
      destCheck.coords,
      'google_routes_api'
    );
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      success: false,
      error: {
        code: ROUTE_ERROR_CODES.NETWORK_ERROR,
        message: isAbort
          ? 'Routing request timed out. Please retry.'
          : err?.message || 'Network error while contacting Google Routes API.',
      },
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
