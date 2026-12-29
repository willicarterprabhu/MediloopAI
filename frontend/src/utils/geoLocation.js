/**
 * Geolocation & geographic distance utilities for Medicine Take-Back.
 * Uses browser Geolocation API on demand (never continuous/silent tracking)
 * and calculates distances with the Haversine formula.
 */

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Detects whether the current device is a mobile phone/handheld browser.
 * Desktop browsers return false so the desktop Take-Back experience remains unchanged.
 */
export function isMobileDevice(nav = typeof navigator !== 'undefined' ? navigator : null, win = typeof window !== 'undefined' ? window : null) {
  if (!nav) return false;
  if (nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean') {
    return nav.userAgentData.mobile;
  }
  const ua = nav.userAgent || '';
  if (/Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return true;
  }
  if (win && typeof win.matchMedia === 'function') {
    const coarsePointer = win.matchMedia('(pointer: coarse)').matches;
    const narrowScreen = win.innerWidth > 0 && win.innerWidth <= 768;
    return coarsePointer && narrowScreen;
  }
  return false;
}

/**
 * Calculates great-circle distance in kilometers between two coordinates using Haversine formula.
 * Returns null if any coordinate is invalid.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return null;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Formats a distance in km for display (e.g., "1.2 km away" or "450 m away").
 */
export function formatDistanceLabel(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return null;
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m away`;
  }
  return `${distanceKm.toFixed(1)} km away`;
}

/**
 * Attaches computed distanceKm (when collection point has valid latitude & longitude)
 * and sorts points nearest-first. Points without coordinates keep their relative order
 * after points with coordinates, and never receive invented distances.
 */
export function sortCollectionPointsByDistance(points, userCoords) {
  if (!Array.isArray(points)) return [];
  if (
    !userCoords ||
    !Number.isFinite(userCoords.latitude) ||
    !Number.isFinite(userCoords.longitude)
  ) {
    return points.map(pt => ({ ...pt, distanceKm: null }));
  }

  const enriched = points.map((pt, index) => {
    const lat = Number(pt.latitude);
    const lon = Number(pt.longitude);
    const hasCoords =
      pt.latitude !== null &&
      pt.latitude !== undefined &&
      pt.longitude !== null &&
      pt.longitude !== undefined &&
      Number.isFinite(lat) &&
      Number.isFinite(lon);

    const distanceKm = hasCoords
      ? haversineDistanceKm(userCoords.latitude, userCoords.longitude, lat, lon)
      : null;

    return {
      ...pt,
      distanceKm,
      _originalIndex: index,
    };
  });

  enriched.sort((a, b) => {
    const aHas = Number.isFinite(a.distanceKm);
    const bHas = Number.isFinite(b.distanceKm);
    if (aHas && bHas) return a.distanceKm - b.distanceKm;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    return a._originalIndex - b._originalIndex;
  });

  return enriched.map(({ _originalIndex, ...rest }) => rest);
}

/**
 * Maps browser GeolocationPositionError codes (or missing API) to clear user-facing messages.
 */
export function getGeolocationErrorMessage(error) {
  if (!error) {
    return 'Unable to retrieve your current location. Please select a collection point manually.';
  }
  switch (error.code) {
    case 1: // PERMISSION_DENIED
      return 'Location permission was denied. You can select an authorized collection point manually below.';
    case 2: // POSITION_UNAVAILABLE
      return 'Your current location is currently unavailable. Please select a collection point manually below.';
    case 3: // TIMEOUT
      return 'Location request timed out. Please try again or select a collection point manually below.';
    default:
      return error.message || 'Unable to retrieve your current location. Please select a collection point manually below.';
  }
}

/**
 * One-shot wrapper around navigator.geolocation.getCurrentPosition.
 * Never polls or tracks continuously.
 */
export function requestCurrentLocation(geo = typeof navigator !== 'undefined' ? navigator.geolocation : null) {
  return new Promise((resolve, reject) => {
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      reject(new Error('Geolocation is not supported by your browser. Please select a collection point manually below.'));
      return;
    }

    geo.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (err) => {
        reject(new Error(getGeolocationErrorMessage(err)));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}
