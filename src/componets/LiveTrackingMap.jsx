import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  RotateCw,
  Flag,
  Navigation,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Clock,
  Route as RouteIcon,
} from 'lucide-react';
import { loadGoogleMaps } from '../components/maps/useGoogleMaps';
import { computeGoogleMapsJsRoute } from '../services/routeNavigationService';
import {
  computePolylineLengthMeters,
  decodePolyline,
  formatDistance,
  formatDurationSummary,
  formatEtaClockTime,
  interpolateAlongRoadPolyline,
  isValidCoordinatePair,
  resolveActiveNavigationStep,
} from '../utils/polyline';
import '../style.css';

const BITEBOX_ORANGE = '#FF7900';

// Directional top-down scooter / navigation arrow SVG path for Google Maps Marker rotation
const RIDER_ARROW_SVG_PATH =
  'M 0 -14 L 10 10 L 0 5 L -10 10 Z';

function getManeuverIcon(maneuver = '') {
  const m = String(maneuver).toUpperCase();
  if (m.includes('LEFT')) return CornerUpLeft;
  if (m.includes('RIGHT')) return CornerUpRight;
  if (m.includes('UTURN') || m.includes('ROUNDABOUT')) return RotateCw;
  if (m.includes('ARRIVE') || m.includes('DESTINATION')) return Flag;
  return ArrowUp;
}

function getRestaurantPinIcon(maps) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48">
    <path d="M20 2C10.6 2 3 9.6 3 19c0 12.2 17 27 17 27s17-14.8 17-27C37 9.6 29.4 2 20 2z" fill="#FF7900" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="20" cy="18" r="9" fill="#FFFFFF"/>
    <path d="M16 13v6a2 2 0 0 0 2 2v4h1.5v-4a2 2 0 0 0 2-2v-6h-1.2v4h-1v-4H18v4h-.8v-4H16zm7.5 0c-1.1 0-2 1.2-2 2.8 0 1.2.5 2.2 1.3 2.6V25h1.5v-6.6c.7-.4 1.2-1.4 1.2-2.6 0-1.6-.9-2.8-2-2.8z" fill="#FF7900"/>
  </svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(38, 46),
    anchor: new maps.Point(19, 45),
  };
}

function getDestinationPinIcon(maps) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48">
    <path d="M20 2C10.6 2 3 9.6 3 19c0 12.2 17 27 17 27s17-14.8 17-27C37 9.6 29.4 2 20 2z" fill="#16A34A" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="20" cy="18" r="9" fill="#FFFFFF"/>
    <path d="M20 12.5l-6 5v6.5h4.2v-4h3.6v4H26v-6.5l-6-5z" fill="#16A34A"/>
  </svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(38, 46),
    anchor: new maps.Point(19, 45),
  };
}

/**
 * LiveTrackingMap Component
 * Renders actual Google Maps road-based delivery routes (#FF7900, 6px, 0.9 opacity),
 * turn-by-turn navigation steps, smooth on-route simulated rider movement,
 * live GPS coordinate tracking, and explicit routing failure/retry states.
 */
export default function LiveTrackingMap({
  tracking = null,
  activeStep = 1,
  orderId = '',
  onRouteResolved = null,
  onRetryRoute = null,
}) {
  const mapContainerRef = useRef(null);
  const mapEngineRef = useRef(null); // 'google' | 'leaflet' | 'unavailable'
  const googleMapInstanceRef = useRef(null);
  const leafletMapInstanceRef = useRef(null);
  const hasAutoFittedRouteRef = useRef('');

  const markersRef = useRef({
    kitchen: null,
    destination: null,
    rider: null,
    routePolyline: null,
    routeCasingPolyline: null,
  });

  const [mapEngine, setMapEngine] = useState('loading');
  const [mapLoadError, setMapLoadError] = useState(null);
  const [clientRoute, setClientRoute] = useState(null);
  const [clientRouteError, setClientRouteError] = useState(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);
  const [showAllSteps, setShowAllSteps] = useState(false);
  const [smoothProgress, setSmoothProgress] = useState(0);

  const clientAttemptKeyRef = useRef('');

  const restaurant = tracking?.restaurant || null;
  const destination = tracking?.destination || null;
  const isSimulated = tracking?.isSimulated !== false;

  // Determine effective road route (from backend Google Routes API or verified client Google Maps JS route)
  const effectiveRoute = useMemo(() => {
    if (tracking?.routeStatus === 'ready') {
      const decoded =
        tracking.encodedPolyline && (!tracking.route || tracking.route.length < 2)
          ? decodePolyline(tracking.encodedPolyline)
          : tracking.route || [];
      if (decoded.length >= 2) {
        return {
          status: 'ready',
          source: tracking.routeSource || 'google_routes_api',
          waypoints: decoded,
          steps: Array.isArray(tracking.steps) ? tracking.steps : [],
          distanceMeters:
            tracking.totalDistanceMeters || computePolylineLengthMeters(decoded),
          durationSeconds: tracking.routeDurationSeconds || 0,
        };
      }
    }

    if (clientRoute?.waypoints?.length >= 2) {
      return {
        status: 'ready',
        source: clientRoute.source || 'google_directions_js',
        waypoints: clientRoute.waypoints,
        steps: clientRoute.steps || [],
        distanceMeters: clientRoute.distanceMeters || 0,
        durationSeconds: clientRoute.durationSeconds || 0,
      };
    }

    return {
      status: 'unavailable',
      source: 'unavailable',
      waypoints: [],
      steps: [],
      distanceMeters: 0,
      durationSeconds: 0,
    };
  }, [tracking, clientRoute]);

  const routeWaypoints = effectiveRoute.waypoints;
  const hasReadyRoute = effectiveRoute.status === 'ready' && routeWaypoints.length >= 2;
  const effectiveRouteError = hasReadyRoute
    ? null
    : clientRouteError || tracking?.routeError || null;

  // Attempt client-side Google Maps JS routing if backend route is unavailable (e.g., server key referrer-restricted)
  const attemptClientRouteResolution = useCallback(
    async (forceRetry = false) => {
      if (!isValidCoordinatePair(restaurant) || !isValidCoordinatePair(destination)) {
        setClientRouteError({
          code: !isValidCoordinatePair(restaurant)
            ? 'MISSING_RESTAURANT_COORDINATES'
            : 'MISSING_DELIVERY_COORDINATES',
          message: !isValidCoordinatePair(restaurant)
            ? 'Restaurant pickup coordinates are missing.'
            : 'Delivery address coordinates are missing.',
        });
        return;
      }

      const originPt =
        !isSimulated && isValidCoordinatePair(tracking?.currentLocation)
          ? tracking.currentLocation
          : restaurant;

      const attemptKey = `${orderId}:${originPt.lat},${originPt.lng}->${destination.lat},${destination.lng}`;
      if (!forceRetry && clientAttemptKeyRef.current === attemptKey) {
        return;
      }
      clientAttemptKeyRef.current = attemptKey;

      setIsCalculatingRoute(true);
      setClientRouteError(null);

      try {
        const result = await computeGoogleMapsJsRoute(originPt, destination);
        if (result.success && result.route) {
          setClientRoute(result.route);
          setClientRouteError(null);
          if (typeof onRouteResolved === 'function') {
            onRouteResolved(result.route);
          }
        } else {
          setClientRoute(null);
          setClientRouteError(
            result.error || {
              code: 'NO_ROUTE_FOUND',
              message: 'Unable to calculate a road-based route.',
            }
          );
        }
      } catch (err) {
        setClientRouteError({
          code: 'NETWORK_ERROR',
          message: err?.message || 'Network failure calculating route.',
        });
      } finally {
        setIsCalculatingRoute(false);
      }
    },
    [orderId, restaurant, destination, isSimulated, tracking?.currentLocation, onRouteResolved]
  );

  useEffect(() => {
    if (tracking?.routeStatus === 'ready') {
      setClientRoute(null);
      setClientRouteError(null);
      return;
    }

    if (tracking && tracking.routeStatus !== 'ready') {
      attemptClientRouteResolution(false);
    }
  }, [tracking, attemptClientRouteResolution]);

  const handleRetryClick = async () => {
    setIsCalculatingRoute(true);
    setClientRouteError(null);
    if (typeof onRetryRoute === 'function') {
      await onRetryRoute();
    }
    await attemptClientRouteResolution(true);
  };

  // Sync smooth simulated animation along the road polyline during out_for_delivery
  useEffect(() => {
    if (!hasReadyRoute) {
      setSmoothProgress(0);
      return;
    }

    if (!isSimulated) {
      setSmoothProgress(tracking?.routeProgress || 0);
      return;
    }

    if (activeStep < 4) {
      setSmoothProgress(0);
      return;
    }
    if (activeStep === 5) {
      setSmoothProgress(1);
      return;
    }

    // Active simulated delivery (`out_for_delivery`): smoothly glide along the road polyline
    const serverProgress = Number(tracking?.simulationProgress) || 0;
    const transitSeconds = Math.max(
      60,
      effectiveRoute.durationSeconds || tracking?.routeDurationSeconds || 300
    );
    const ratePerMs = 1 / (transitSeconds * 1000);

    setSmoothProgress((prev) => (Math.abs(prev - serverProgress) > 0.08 ? serverProgress : prev));

    let lastTs = performance.now();
    let frameId;

    const tick = (now) => {
      const dt = Math.min(250, now - lastTs);
      lastTs = now;
      setSmoothProgress((prev) => Math.min(1, Math.max(serverProgress, prev + dt * ratePerMs)));
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [
    hasReadyRoute,
    isSimulated,
    activeStep,
    tracking?.simulationProgress,
    tracking?.routeProgress,
    tracking?.routeDurationSeconds,
    effectiveRoute.durationSeconds,
  ]);

  // Compute current rider position, heading, remaining road distance, and active navigation step
  const riderTelemetry = useMemo(() => {
    if (!isSimulated && isValidCoordinatePair(tracking?.currentLocation)) {
      const totalDist = effectiveRoute.distanceMeters || 0;
      const remDist =
        typeof tracking?.remainingDistanceMeters === 'number'
          ? tracking.remainingDistanceMeters
          : totalDist;
      const coveredDist = Math.max(0, totalDist - remDist);
      const nav = resolveActiveNavigationStep(effectiveRoute.steps, coveredDist);

      return {
        location: tracking.currentLocation,
        heading: tracking.heading || 0,
        remainingDistanceMeters: remDist,
        distanceCoveredMeters: coveredDist,
        totalDistanceMeters: totalDist,
        progress: tracking.routeProgress || 0,
        ...nav,
      };
    }

    if (hasReadyRoute) {
      const interp = interpolateAlongRoadPolyline(routeWaypoints, smoothProgress);
      if (interp) {
        const totalDist = effectiveRoute.distanceMeters || interp.totalDistanceMeters;
        const scale =
          interp.totalDistanceMeters > 0 ? totalDist / interp.totalDistanceMeters : 1;
        const covered = Math.round(interp.distanceCoveredMeters * scale);
        const remaining = Math.max(0, totalDist - covered);
        const nav = resolveActiveNavigationStep(effectiveRoute.steps, covered);

        return {
          location: { lat: interp.lat, lng: interp.lng },
          heading: interp.heading,
          remainingDistanceMeters: remaining,
          distanceCoveredMeters: covered,
          totalDistanceMeters: totalDist,
          progress: smoothProgress,
          ...nav,
        };
      }
    }

    return {
      location: isValidCoordinatePair(restaurant) ? restaurant : null,
      heading: 0,
      remainingDistanceMeters: 0,
      distanceCoveredMeters: 0,
      totalDistanceMeters: 0,
      progress: 0,
      currentStepIndex: -1,
      currentStep: null,
      nextStep: null,
      distanceToNextStepMeters: 0,
    };
  }, [
    isSimulated,
    tracking?.currentLocation,
    tracking?.heading,
    tracking?.remainingDistanceMeters,
    tracking?.routeProgress,
    hasReadyRoute,
    routeWaypoints,
    smoothProgress,
    effectiveRoute.distanceMeters,
    effectiveRoute.steps,
    restaurant,
  ]);

  // Compute displayed status text & ETA
  const statusBanner = useMemo(() => {
    if (activeStep === 0) return 'Order Cancelled';
    if (activeStep === 1) return 'Order Placed • Assigning delivery partner';
    if (activeStep === 2) return 'Order Confirmed • Valet heading to kitchen';
    if (activeStep === 3) return 'Food Preparing in Kitchen';
    if (activeStep === 5) return 'Delivered • Enjoy your meal!';
    if (!hasReadyRoute) return 'Out for Delivery • Waiting for road route';
    return `Rider is on the way • ${formatDistance(riderTelemetry.remainingDistanceMeters)} left`;
  }, [activeStep, hasReadyRoute, riderTelemetry.remainingDistanceMeters]);

  const remainingEtaSeconds = useMemo(() => {
    if (activeStep === 5 || activeStep === 0) return 0;
    if (!isSimulated && typeof tracking?.remainingSeconds === 'number') {
      return tracking.remainingSeconds;
    }
    if (activeStep === 4 && effectiveRoute.durationSeconds > 0) {
      return Math.max(0, Math.round(effectiveRoute.durationSeconds * (1 - smoothProgress)));
    }
    if (typeof tracking?.remainingSeconds === 'number') {
      return tracking.remainingSeconds;
    }
    return null;
  }, [
    activeStep,
    isSimulated,
    tracking?.remainingSeconds,
    effectiveRoute.durationSeconds,
    smoothProgress,
  ]);

  // Camera actions
  const handleCenterRider = () => {
    const loc = riderTelemetry.location;
    if (!loc) return;
    if (mapEngineRef.current === 'google' && googleMapInstanceRef.current) {
      googleMapInstanceRef.current.panTo({ lat: loc.lat, lng: loc.lng });
      googleMapInstanceRef.current.setZoom(16);
    } else if (mapEngineRef.current === 'leaflet' && leafletMapInstanceRef.current) {
      leafletMapInstanceRef.current.setView([loc.lat, loc.lng], 16, { animate: true });
    }
  };

  const fitMapToPoints = useCallback((points) => {
    if (!points || points.length === 0) return;
    if (mapEngineRef.current === 'google' && googleMapInstanceRef.current && window.google) {
      const bounds = new window.google.maps.LatLngBounds();
      points.forEach(([lat, lng]) => bounds.extend({ lat, lng }));
      googleMapInstanceRef.current.fitBounds(bounds, {
        top: 48,
        right: 48,
        bottom: 96,
        left: 48,
      });
    } else if (mapEngineRef.current === 'leaflet' && leafletMapInstanceRef.current) {
      const bounds = L.latLngBounds(points);
      leafletMapInstanceRef.current.fitBounds(bounds, { padding: [48, 48] });
    }
  }, []);

  const handleFitRoute = () => {
    if (hasReadyRoute) {
      fitMapToPoints(routeWaypoints);
      return;
    }
    const pts = [];
    if (isValidCoordinatePair(restaurant)) pts.push([restaurant.lat, restaurant.lng]);
    if (isValidCoordinatePair(destination)) pts.push([destination.lat, destination.lng]);
    if (isValidCoordinatePair(riderTelemetry.location)) {
      pts.push([riderTelemetry.location.lat, riderTelemetry.location.lng]);
    }
    fitMapToPoints(pts);
  };

  // 1. Initialize Google Map (or Leaflet only if Maps SDK itself fails to load)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    let isMounted = true;
    const initialCenter = isValidCoordinatePair(restaurant)
      ? { lat: restaurant.lat, lng: restaurant.lng }
      : { lat: 12.9352, lng: 77.6245 };

    async function initMap() {
      try {
        const maps = await loadGoogleMaps();
        if (!isMounted || !mapContainerRef.current) return;

        container.innerHTML = '';
        const map = new maps.Map(container, {
          center: initialCenter,
          zoom: 14,
          mapTypeId: maps.MapTypeId.ROADMAP,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          gestureHandling: 'greedy',
        });

        // Road route casing + primary BiteBox Orange polyline (#FF7900, 6px, 0.9 opacity)
        const routeCasingPolyline = new maps.Polyline({
          path: [],
          geodesic: false,
          strokeColor: '#FFFFFF',
          strokeOpacity: 0.85,
          strokeWeight: 9,
          zIndex: 4,
          map,
        });

        const routePolyline = new maps.Polyline({
          path: [],
          geodesic: false,
          strokeColor: BITEBOX_ORANGE,
          strokeOpacity: 0.9,
          strokeWeight: 6,
          zIndex: 10,
          map,
        });

        const kitchenMarker = new maps.Marker({
          position: initialCenter,
          map: isValidCoordinatePair(restaurant) ? map : null,
          title: restaurant?.name || 'Restaurant Pickup',
          icon: getRestaurantPinIcon(maps),
          zIndex: 20,
        });

        const destMarker = new maps.Marker({
          position: isValidCoordinatePair(destination)
            ? { lat: destination.lat, lng: destination.lng }
            : initialCenter,
          map: isValidCoordinatePair(destination) ? map : null,
          title: destination?.address || 'Delivery Destination',
          icon: getDestinationPinIcon(maps),
          zIndex: 20,
        });

        const riderMarker = new maps.Marker({
          position: initialCenter,
          map: null,
          title: tracking?.deliveryPartner?.name || 'Delivery Partner',
          icon: {
            path: RIDER_ARROW_SVG_PATH,
            scale: 1.5,
            rotation: 0,
            fillColor: BITEBOX_ORANGE,
            fillOpacity: 1,
            strokeColor: '#1E293B',
            strokeWeight: 2,
            anchor: new maps.Point(0, 0),
          },
          zIndex: 9999,
        });

        googleMapInstanceRef.current = map;
        mapEngineRef.current = 'google';
        markersRef.current = {
          kitchen: kitchenMarker,
          destination: destMarker,
          rider: riderMarker,
          routePolyline,
          routeCasingPolyline,
        };

        if (isMounted) {
          setMapEngine('google');
          setMapLoadError(null);
        }
        return;
      } catch (googleErr) {
        if (isMounted) {
          setMapLoadError(googleErr?.message || 'Google Maps SDK failed to load.');
        }
      }

      // Secondary OpenStreetMap display fallback ONLY if Google Maps JS SDK cannot load
      try {
        if (!isMounted || !mapContainerRef.current) return;
        container.innerHTML = '';
        if (container._leaflet_id) delete container._leaflet_id;

        const map = L.map(container, {
          center: [initialCenter.lat, initialCenter.lng],
          zoom: 14,
          zoomControl: true,
          scrollWheelZoom: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        const routePolyline = L.polyline([], {
          color: BITEBOX_ORANGE,
          weight: 6,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);

        const kitchenIcon = L.divIcon({
          className: 'bitebox-map-marker kitchen-pin',
          html: `<div class="pin-bubble orange"><span>🍴</span></div><div class="pin-label">Kitchen</div>`,
          iconSize: [42, 54],
          iconAnchor: [21, 54],
        });
        const kitchenMarker = L.marker([initialCenter.lat, initialCenter.lng], {
          icon: kitchenIcon,
        }).addTo(map);

        const destIcon = L.divIcon({
          className: 'bitebox-map-marker destination-pin',
          html: `<div class="pin-bubble green"><span>🏠</span></div><div class="pin-label">You</div>`,
          iconSize: [42, 54],
          iconAnchor: [21, 54],
        });
        const destMarker = L.marker([initialCenter.lat, initialCenter.lng], {
          icon: destIcon,
        }).addTo(map);

        const riderIcon = L.divIcon({
          className: 'bitebox-map-marker rider-pin',
          html: `<div class="rider-pin-wrap"><div class="rider-radar-wave"></div><div class="pin-bubble rider"><span>🛵</span></div></div>`,
          iconSize: [46, 56],
          iconAnchor: [23, 56],
        });
        const riderMarker = L.marker([initialCenter.lat, initialCenter.lng], {
          icon: riderIcon,
          zIndexOffset: 1000,
        });

        setTimeout(() => map.invalidateSize(), 200);

        leafletMapInstanceRef.current = map;
        mapEngineRef.current = 'leaflet';
        markersRef.current = {
          kitchen: kitchenMarker,
          destination: destMarker,
          rider: riderMarker,
          routePolyline,
          routeCasingPolyline: null,
        };

        if (isMounted) setMapEngine('leaflet');
      } catch {
        if (isMounted) setMapEngine('unavailable');
      }
    }

    initMap();

    const resizeObserver = new ResizeObserver(() => {
      if (mapEngineRef.current === 'leaflet' && leafletMapInstanceRef.current) {
        leafletMapInstanceRef.current.invalidateSize();
      } else if (
        mapEngineRef.current === 'google' &&
        googleMapInstanceRef.current &&
        window.google
      ) {
        window.google.maps.event.trigger(googleMapInstanceRef.current, 'resize');
      }
    });
    resizeObserver.observe(container);

    return () => {
      isMounted = false;
      resizeObserver.disconnect();
      if (leafletMapInstanceRef.current) {
        leafletMapInstanceRef.current.remove();
        leafletMapInstanceRef.current = null;
      }
      googleMapInstanceRef.current = null;
      mapEngineRef.current = null;
      hasAutoFittedRouteRef.current = '';
    };
  }, [orderId]);

  // 2. Sync markers, road polyline, and auto-fit bounds when route or endpoints update
  useEffect(() => {
    const engine = mapEngineRef.current;
    if (!engine) return;

    const { kitchen, destination: destM, routePolyline, routeCasingPolyline } = markersRef.current;

    if (engine === 'google' && window.google) {
      const map = googleMapInstanceRef.current;
      if (kitchen && isValidCoordinatePair(restaurant)) {
        kitchen.setPosition({ lat: restaurant.lat, lng: restaurant.lng });
        kitchen.setTitle(restaurant.name || 'Restaurant Pickup');
        kitchen.setMap(map);
      }
      if (destM && isValidCoordinatePair(destination)) {
        destM.setPosition({ lat: destination.lat, lng: destination.lng });
        destM.setTitle(destination.address || 'Delivery Destination');
        destM.setMap(map);
      }

      const path = hasReadyRoute
        ? routeWaypoints.map(([lat, lng]) => ({ lat, lng }))
        : [];
      if (routeCasingPolyline) routeCasingPolyline.setPath(path);
      if (routePolyline) routePolyline.setPath(path);

      const fitSignature = hasReadyRoute
        ? `route:${routeWaypoints.length}:${routeWaypoints[0]?.[0]}:${routeWaypoints[routeWaypoints.length - 1]?.[0]}`
        : `pts:${restaurant?.lat},${restaurant?.lng}:${destination?.lat},${destination?.lng}`;

      if (hasAutoFittedRouteRef.current !== fitSignature) {
        hasAutoFittedRouteRef.current = fitSignature;
        if (hasReadyRoute) {
          fitMapToPoints(routeWaypoints);
        } else {
          const pts = [];
          if (isValidCoordinatePair(restaurant)) pts.push([restaurant.lat, restaurant.lng]);
          if (isValidCoordinatePair(destination)) pts.push([destination.lat, destination.lng]);
          fitMapToPoints(pts);
        }
      }
    } else if (engine === 'leaflet') {
      const map = leafletMapInstanceRef.current;
      if (kitchen && isValidCoordinatePair(restaurant)) {
        kitchen.setLatLng([restaurant.lat, restaurant.lng]);
      }
      if (destM && isValidCoordinatePair(destination)) {
        destM.setLatLng([destination.lat, destination.lng]);
      }
      if (routePolyline) {
        routePolyline.setLatLngs(hasReadyRoute ? routeWaypoints : []);
      }
      const fitSignature = hasReadyRoute
        ? `route:${routeWaypoints.length}`
        : `pts:${restaurant?.lat},${destination?.lat}`;
      if (hasAutoFittedRouteRef.current !== fitSignature && map) {
        hasAutoFittedRouteRef.current = fitSignature;
        if (hasReadyRoute) {
          fitMapToPoints(routeWaypoints);
        }
      }
    }
  }, [mapEngine, restaurant, destination, hasReadyRoute, routeWaypoints, fitMapToPoints]);

  // 3. Sync Rider Marker position & heading rotation
  useEffect(() => {
    const engine = mapEngineRef.current;
    if (!engine) return;
    const { rider } = markersRef.current;
    if (!rider) return;

    const showRider =
      Boolean(tracking?.deliveryPartner) &&
      isValidCoordinatePair(riderTelemetry.location) &&
      (hasReadyRoute || !isSimulated);

    if (engine === 'google' && window.google) {
      const map = googleMapInstanceRef.current;
      if (!showRider) {
        rider.setMap(null);
        return;
      }
      rider.setPosition({
        lat: riderTelemetry.location.lat,
        lng: riderTelemetry.location.lng,
      });
      rider.setIcon({
        path: RIDER_ARROW_SVG_PATH,
        scale: 1.5,
        rotation: riderTelemetry.heading || 0,
        fillColor: BITEBOX_ORANGE,
        fillOpacity: 1,
        strokeColor: '#1E293B',
        strokeWeight: 2,
        anchor: new window.google.maps.Point(0, 0),
      });
      if (!rider.getMap()) {
        rider.setMap(map);
      }
    } else if (engine === 'leaflet') {
      const map = leafletMapInstanceRef.current;
      if (!showRider) {
        if (map && map.hasLayer(rider)) map.removeLayer(rider);
        return;
      }
      rider.setLatLng([riderTelemetry.location.lat, riderTelemetry.location.lng]);
      if (map && !map.hasLayer(rider)) {
        rider.addTo(map);
      }
    }
  }, [
    mapEngine,
    tracking?.deliveryPartner,
    riderTelemetry.location,
    riderTelemetry.heading,
    hasReadyRoute,
    isSimulated,
  ]);

  const partnerName = tracking?.deliveryPartner?.name || 'BiteBox Valet Rider';
  const activeNavStep = riderTelemetry.currentStep;
  const nextNavStep = riderTelemetry.nextStep;
  const displayedInstruction =
    activeStep === 5
      ? 'Arrived at delivery destination'
      : activeNavStep?.instruction || nextNavStep?.instruction || null;
  const ManeuverIcon = getManeuverIcon(
    activeNavStep?.maneuver || nextNavStep?.maneuver
  );

  const etaClock =
    remainingEtaSeconds !== null && activeStep < 5 && activeStep > 0
      ? formatEtaClockTime(Date.now() + remainingEtaSeconds * 1000)
      : null;

  const progressPct = Math.round((riderTelemetry.progress || 0) * 100);

  return (
    <div className="live-tracking-map-wrapper">
      {/* Map Toolbar & Telemetry Header */}
      <div className="tracking-map-toolbar">
        <div className="telemetry-info-group">
          <div className="telemetry-status-badge">
            <span
              className={`live-indicator-dot ${!hasReadyRoute ? 'warning' : ''}`}
            />
            <strong>{statusBanner}</strong>
          </div>
          <div className="telemetry-stats-row">
            {hasReadyRoute && (
              <>
                <span className="stat-pill">
                  📍 <strong>{formatDistance(riderTelemetry.remainingDistanceMeters)}</strong>{' '}
                  remaining
                </span>
                {remainingEtaSeconds !== null && activeStep < 5 && activeStep > 0 && (
                  <span className="stat-pill">
                    <Clock size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                    <strong>{formatDurationSummary(remainingEtaSeconds)}</strong>
                    {etaClock ? ` (ETA ${etaClock})` : ''}
                  </span>
                )}
                {activeStep === 4 && (
                  <span className="stat-pill speed">
                    🧭 <strong>{progressPct}%</strong> route completed
                  </span>
                )}
              </>
            )}
            <span className="stat-pill engine-badge">
              {mapEngine === 'google'
                ? '🌐 Google Maps'
                : mapEngine === 'leaflet'
                ? '🗺️ OpenStreetMap'
                : '⏳ Loading Map'}
            </span>
            {!isSimulated && tracking?.lastLocationUpdatedAt && (
              <span className="stat-pill live-gps-pill">
                📡 Live GPS • Updated{' '}
                {new Date(tracking.lastLocationUpdatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        <div className="map-actions-group">
          <button
            type="button"
            className="map-action-pill-btn"
            onClick={handleCenterRider}
            disabled={!riderTelemetry.location}
            title="Focus camera on delivery rider"
          >
            🛵 Center on Rider
          </button>
          <button
            type="button"
            className="map-action-pill-btn"
            onClick={handleFitRoute}
            title="Fit full route between restaurant and delivery address"
          >
            🗺️ Fit Route
          </button>
        </div>
      </div>

      {/* Turn-by-Turn Next Navigation Instruction Bar (only from real Google route steps) */}
      {hasReadyRoute && displayedInstruction && (
        <div className="bb-nav-instruction-bar">
          <div className="bb-nav-instruction-main">
            <div className="bb-nav-maneuver-icon">
              <ManeuverIcon size={18} />
            </div>
            <div className="bb-nav-instruction-copy">
              <span className="bb-nav-instruction-label">
                {activeStep === 4 ? 'Next Turn-by-Turn Step' : 'Planned Road Route'}
                {riderTelemetry.distanceToNextStepMeters > 0 && activeStep === 4
                  ? ` • In ${formatDistance(riderTelemetry.distanceToNextStepMeters)}`
                  : ''}
              </span>
              <strong>{displayedInstruction}</strong>
            </div>
          </div>

          <div className="bb-nav-instruction-right">
            <div className="bb-nav-progress-track" aria-label={`Route progress ${progressPct}%`}>
              <div
                className="bb-nav-progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {effectiveRoute.steps.length > 0 && (
              <button
                type="button"
                className="bb-nav-steps-toggle"
                onClick={() => setShowAllSteps((v) => !v)}
              >
                <RouteIcon size={13} />
                <span>Steps ({effectiveRoute.steps.length})</span>
                {showAllSteps ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expandable Turn-by-Turn Step List */}
      {hasReadyRoute && showAllSteps && effectiveRoute.steps.length > 0 && (
        <div className="bb-nav-steps-drawer">
          <ol className="bb-nav-steps-list">
            {effectiveRoute.steps.map((step, idx) => {
              const StepIcon = getManeuverIcon(step.maneuver);
              const isCurrent = idx === riderTelemetry.currentStepIndex && activeStep === 4;
              const isPast = idx < riderTelemetry.currentStepIndex && activeStep >= 4;
              return (
                <li
                  key={`${step.index}-${idx}`}
                  className={`bb-nav-step-item ${isCurrent ? 'current' : ''} ${
                    isPast ? 'completed' : ''
                  }`}
                >
                  <span className="bb-nav-step-icon">
                    <StepIcon size={14} />
                  </span>
                  <span className="bb-nav-step-text">{step.instruction}</span>
                  <span className="bb-nav-step-dist">
                    {formatDistance(step.distanceMeters)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Main Map Canvas Viewport */}
      <div className="tracking-map-viewport">
        <div
          ref={mapContainerRef}
          className="tracking-map-element"
          id="tracking-live-map-canvas"
        />

        {/* Explicit Route Unavailable Overlay (NO straight-line fallback) */}
        {!hasReadyRoute && (
          <div className="bb-route-unavailable-banner" role="alert">
            <div className="bb-route-unavailable-body">
              <AlertTriangle size={20} color="#D97706" />
              <div>
                <strong>
                  {isCalculatingRoute
                    ? 'Calculating Google Maps road route...'
                    : 'Road route unavailable'}
                </strong>
                <p>
                  {isCalculatingRoute
                    ? 'Fetching real street-by-street navigation from Google Maps...'
                    : effectiveRouteError?.message ||
                      mapLoadError ||
                      'Could not compute a road-based route between the restaurant and delivery address.'}
                  {effectiveRouteError?.code && !isCalculatingRoute
                    ? ` (${effectiveRouteError.code})`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="bb-route-retry-btn"
              onClick={handleRetryClick}
              disabled={isCalculatingRoute}
            >
              <RefreshCw size={14} className={isCalculatingRoute ? 'spin' : ''} />
              <span>{isCalculatingRoute ? 'Retrying...' : 'Retry Route'}</span>
            </button>
          </div>
        )}

        {/* Floating Rider Status Widget (only shown when partner is assigned) */}
        {tracking?.deliveryPartner && (
          <div className="rider-floating-hud">
            <div className="rider-hud-left">
              <span className="hud-rider-icon">
                <Navigation size={20} color="#FF7900" />
              </span>
              <div>
                <strong>{partnerName}</strong>
                <p>
                  {activeStep === 4
                    ? hasReadyRoute
                      ? isSimulated
                        ? 'Simulated Demo • Moving along Google road route'
                        : 'Live GPS • En route on road network'
                      : 'Waiting for road route telemetry'
                    : activeStep === 5
                    ? 'Order Delivered'
                    : 'Waiting at Restaurant Kitchen'}
                </p>
              </div>
            </div>
            {riderTelemetry.location && (
              <div className="rider-hud-coords">
                {isSimulated ? 'Simulated Demo: ' : 'Live GPS: '}
                {riderTelemetry.location.lat.toFixed(4)},{' '}
                {riderTelemetry.location.lng.toFixed(4)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
