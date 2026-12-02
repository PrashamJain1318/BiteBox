/**
 * Frontend Road Polyline & Navigation Geometry Utilities
 */

const EARTH_RADIUS_METERS = 6371000;

export function normalizePoint(pt) {
  if (!pt) return null;
  let lat;
  let lng;
  if (Array.isArray(pt) && pt.length >= 2) {
    lat = Number(pt[0]);
    lng = Number(pt[1]);
  } else if (typeof pt === 'object') {
    if (typeof pt.lat === 'function' && typeof pt.lng === 'function') {
      lat = Number(pt.lat());
      lng = Number(pt.lng());
    } else {
      lat = Number(pt.lat ?? pt.latitude);
      lng = Number(pt.lng ?? pt.longitude);
    }
  } else {
    return null;
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export function isValidCoordinatePair(pt) {
  const norm = normalizePoint(pt);
  if (!norm) return false;
  const { lat, lng } = norm;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/**
 * Decode a Google encoded polyline string into [[lat, lng], ...] coordinates
 */
export function decodePolyline(encoded) {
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

    lat += result & 1 ? ~(result >> 1) : result >> 1;

    if (index >= encoded.length) break;

    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([Number((lat / 1e5).toFixed(6)), Number((lng / 1e5).toFixed(6))]);
  }

  return points;
}

export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function computePolylineLengthMeters(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = normalizePoint(coords[i]);
    const b = normalizePoint(coords[i + 1]);
    if (a && b) {
      total += haversineDistanceMeters(a.lat, a.lng, b.lat, b.lng);
    }
  }
  return Math.round(total);
}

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
 * Interpolate rider coordinate, heading, and remaining distance along a road polyline
 */
export function interpolateAlongRoadPolyline(coords, progress) {
  if (!Array.isArray(coords) || coords.length === 0) return null;
  const normalized = coords.map(normalizePoint).filter(Boolean);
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
  };
}

/**
 * Resolve active and next turn-by-turn navigation step along the route
 */
export function resolveActiveNavigationStep(steps, distanceCoveredMeters = 0) {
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
  const distanceToNextStepMeters = Math.max(
    0,
    Math.round(Number(currentStep?.cumulativeDistanceEndMeters ?? 0) - distanceCoveredMeters)
  );

  return {
    currentStepIndex: idx,
    currentStep,
    nextStep,
    distanceToNextStepMeters,
  };
}

export function formatDistance(meters) {
  const val = Number(meters);
  if (!Number.isFinite(val) || val <= 0) return '0 m';
  if (val < 1000) return `${Math.round(val)} m`;
  return `${(val / 1000).toFixed(1)} km`;
}

export function formatDurationSummary(seconds) {
  const val = Number(seconds);
  if (!Number.isFinite(val) || val <= 0) return 'Arriving';
  const mins = Math.max(1, Math.round(val / 60));
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} hr ${remMins} min` : `${hrs} hr`;
}

export function formatEtaClockTime(dateInput) {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
