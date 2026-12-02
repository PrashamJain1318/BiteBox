import { loadGoogleMaps } from '../components/maps/useGoogleMaps';
import {
  computePolylineLengthMeters,
  decodePolyline,
  isValidCoordinatePair,
  normalizePoint,
} from '../utils/polyline';

function stripHtmlInstructions(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<div[^>]*>/gi, ' • ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapDirectionsStatusToError(status, detailMessage = '') {
  switch (status) {
    case 'ZERO_RESULTS':
    case 'NOT_FOUND':
      return {
        code: 'NO_ROUTE_FOUND',
        message: 'No driving route found between the restaurant and delivery location.',
      };
    case 'REQUEST_DENIED':
      return {
        code: 'ROUTES_API_NOT_ENABLED',
        message:
          detailMessage ||
          'Google Directions / Routes API is not enabled or authorized for this API key.',
      };
    case 'OVER_QUERY_LIMIT':
      return {
        code: 'QUOTA_EXCEEDED',
        message: 'Google Maps routing quota exceeded. Please try again shortly.',
      };
    case 'INVALID_REQUEST':
      return {
        code: 'INVALID_COORDINATES',
        message: 'Invalid coordinates supplied for route calculation.',
      };
    default:
      return {
        code: 'NETWORK_ERROR',
        message:
          detailMessage || `Unable to calculate road route (${status || 'UNKNOWN_ERROR'}).`,
      };
  }
}

function encodeLatLngPoints(points) {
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
  for (const [lat, lng] of points) {
    const latE5 = Math.round(lat * 1e5);
    const lngE5 = Math.round(lng * 1e5);
    result += encodeSigned(latE5 - prevLat);
    result += encodeSigned(lngE5 - prevLng);
    prevLat = latE5;
    prevLng = lngE5;
  }
  return result;
}

/**
 * Compute road-based driving route using Google Maps JavaScript SDK
 * (Tries modern `routes` library `Route.computeRoutes` first, then `DirectionsService`).
 */
export async function computeGoogleMapsJsRoute(originInput, destinationInput) {
  if (!isValidCoordinatePair(originInput)) {
    return {
      success: false,
      error: {
        code: originInput ? 'INVALID_COORDINATES' : 'MISSING_RESTAURANT_COORDINATES',
        message: originInput
          ? 'Restaurant origin coordinates are invalid.'
          : 'Restaurant pickup coordinates are missing.',
      },
    };
  }

  if (!isValidCoordinatePair(destinationInput)) {
    return {
      success: false,
      error: {
        code: destinationInput ? 'INVALID_COORDINATES' : 'MISSING_DELIVERY_COORDINATES',
        message: destinationInput
          ? 'Delivery destination coordinates are invalid.'
          : 'Delivery address coordinates are missing.',
      },
    };
  }

  const origin = normalizePoint(originInput);
  const destination = normalizePoint(destinationInput);

  let maps;
  try {
    maps = await loadGoogleMaps();
  } catch (err) {
    const msg = err?.message || '';
    const isMissingKey = msg.toLowerCase().includes('missing');
    return {
      success: false,
      error: {
        code: isMissingKey ? 'MISSING_API_KEY' : 'NETWORK_ERROR',
        message: msg || 'Failed to load Google Maps JavaScript API.',
      },
    };
  }

  // 1. Try modern Google Maps JS Routes Library (`importLibrary('routes')`) when available
  if (typeof maps.importLibrary === 'function') {
    try {
      const routesLib = await maps.importLibrary('routes');
      if (routesLib?.Route?.computeRoutes) {
        const { routes } = await routesLib.Route.computeRoutes({
          origin: { lat: origin.lat, lng: origin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_AWARE',
          fields: ['path', 'distanceMeters', 'durationMillis', 'legs'],
        });

        const firstRoute = Array.isArray(routes) ? routes[0] : null;
        if (firstRoute && Array.isArray(firstRoute.path) && firstRoute.path.length >= 2) {
          const waypoints = firstRoute.path
            .map((p) => normalizePoint(p))
            .filter(Boolean)
            .map((p) => [p.lat, p.lng]);

          const leg = firstRoute.legs?.[0];
          const rawSteps = Array.isArray(leg?.steps) ? leg.steps : [];
          let runningDist = 0;
          const steps = rawSteps.map((step, index) => {
            const dist = Number(step.distanceMeters) || 0;
            const dur = Math.round((Number(step.durationMillis) || 0) / 1000);
            const startDist = runningDist;
            runningDist += dist;
            return {
              index,
              instruction: stripHtmlInstructions(step.instructions || step.navigationInstruction?.instructions || ''),
              maneuver: step.maneuver || step.navigationInstruction?.maneuver || 'MANEUVER_UNSPECIFIED',
              distanceMeters: dist,
              durationSeconds: dur,
              startLocation: normalizePoint(step.startLocation),
              endLocation: normalizePoint(step.endLocation),
              cumulativeDistanceStartMeters: startDist,
              cumulativeDistanceEndMeters: runningDist,
            };
          });

          const distanceMeters =
            Number(firstRoute.distanceMeters) || computePolylineLengthMeters(waypoints);
          const durationSeconds = Math.max(
            60,
            Math.round((Number(firstRoute.durationMillis) || 0) / 1000)
          );

          return {
            success: true,
            route: {
              source: 'google_directions_js',
              encodedPolyline: encodeLatLngPoints(waypoints),
              waypoints,
              distanceMeters,
              durationSeconds,
              steps,
            },
          };
        }
      }
    } catch {
      // Fall through to DirectionsService if Route.computeRoutes is unavailable or denied
    }
  }

  // 2. Fallback to Google Maps JS DirectionsService
  if (!maps.DirectionsService) {
    return {
      success: false,
      error: {
        code: 'ROUTES_API_NOT_ENABLED',
        message: 'Google Maps DirectionsService is unavailable in the loaded SDK.',
      },
    };
  }

  return new Promise((resolve) => {
    const service = new maps.DirectionsService();
    service.route(
      {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode: maps.TravelMode.DRIVING,
        unitSystem: maps.UnitSystem.METRIC,
        provideRouteAlternatives: false,
      },
      (result, status) => {
        if (status !== 'OK' || !result?.routes?.length) {
          resolve({
            success: false,
            error: mapDirectionsStatusToError(status),
          });
          return;
        }

        const primaryRoute = result.routes[0];
        const overviewPolyline =
          typeof primaryRoute.overview_polyline === 'string'
            ? primaryRoute.overview_polyline
            : primaryRoute.overview_polyline?.points || '';

        let waypoints = overviewPolyline ? decodePolyline(overviewPolyline) : [];
        if (waypoints.length < 2 && Array.isArray(primaryRoute.overview_path)) {
          waypoints = primaryRoute.overview_path
            .map((p) => normalizePoint(p))
            .filter(Boolean)
            .map((p) => [p.lat, p.lng]);
        }

        if (waypoints.length < 2) {
          resolve({
            success: false,
            error: {
              code: 'NO_ROUTE_FOUND',
              message: 'Directions response returned no road coordinates.',
            },
          });
          return;
        }

        const leg = primaryRoute.legs?.[0];
        const distanceMeters =
          Number(leg?.distance?.value) || computePolylineLengthMeters(waypoints);
        const durationSeconds =
          Number(leg?.duration?.value) || Math.max(60, Math.round(distanceMeters / 7.5));

        let runningDist = 0;
        const steps = (Array.isArray(leg?.steps) ? leg.steps : []).map((step, index) => {
          const dist = Number(step.distance?.value) || 0;
          const dur = Number(step.duration?.value) || 0;
          const startDist = runningDist;
          runningDist += dist;
          return {
            index,
            instruction: stripHtmlInstructions(step.instructions || ''),
            maneuver: step.maneuver || 'MANEUVER_UNSPECIFIED',
            distanceMeters: dist,
            durationSeconds: dur,
            startLocation: normalizePoint(step.start_location),
            endLocation: normalizePoint(step.end_location),
            cumulativeDistanceStartMeters: startDist,
            cumulativeDistanceEndMeters: runningDist,
          };
        });

        resolve({
          success: true,
          route: {
            source: 'google_directions_js',
            encodedPolyline: overviewPolyline || encodeLatLngPoints(waypoints),
            waypoints,
            distanceMeters,
            durationSeconds,
            steps,
          },
        });
      }
    );
  });
}
