import { SERRA_GEOFENCE } from '../config/grinchConfig';

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function getDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function evaluateSerraLocation(coords) {
  const lat = Number(coords?.latitude);
  const lng = Number(coords?.longitude);
  const accuracyMeters =
    typeof coords?.accuracy === 'number' && Number.isFinite(coords.accuracy)
      ? Math.round(coords.accuracy)
      : null;

  const distanceKm = getDistanceKm(lat, lng, SERRA_GEOFENCE.lat, SERRA_GEOFENCE.lng);
  const inSerra = distanceKm <= SERRA_GEOFENCE.radiusKm;

  return {
    status: 'granted',
    inSerra,
    distanceKm,
    accuracyMeters,
    lat,
    lng,
    checkedAt: Date.now(),
    errorCode: null,
    errorMessage: '',
  };
}

function getPositionPromise(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function mapGeolocationError(err) {
  const code = err?.code;
  if (code === 1) {
    return {
      status: 'denied',
      inSerra: false,
      distanceKm: null,
      accuracyMeters: null,
      lat: null,
      lng: null,
      checkedAt: Date.now(),
      errorCode: 'denied',
      errorMessage:
        'Necesitamos permiso de ubicación para comprobar si estás en Serra y conectarte con el repartidor.',
    };
  }
  if (code === 3) {
    return {
      status: 'error',
      inSerra: false,
      distanceKm: null,
      accuracyMeters: null,
      lat: null,
      lng: null,
      checkedAt: Date.now(),
      errorCode: 'timeout',
      errorMessage: 'No se pudo obtener tu señal GPS a tiempo. Comprueba la ubicación e inténtalo de nuevo.',
    };
  }
  return {
    status: 'error',
    inSerra: false,
    distanceKm: null,
    accuracyMeters: null,
    lat: null,
    lng: null,
    checkedAt: Date.now(),
    errorCode: 'unavailable',
    errorMessage: 'No hemos podido detectar tu ubicación ahora mismo. Revisa el GPS del dispositivo e inténtalo otra vez.',
  };
}

/**
 * Requests user geolocation (trying high-accuracy GPS first and falling back
 * to network/Wi-Fi location if indoors so it never hangs unnecessarily).
 */
export async function requestSerraLocation({ forceFresh = false } = {}) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      status: 'error',
      inSerra: false,
      distanceKm: null,
      accuracyMeters: null,
      lat: null,
      lng: null,
      checkedAt: Date.now(),
      errorCode: 'unsupported',
      errorMessage: 'Tu navegador no soporta geolocalización.',
    };
  }

  try {
    const pos = await getPositionPromise({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: forceFresh ? 0 : 20000,
    });
    return evaluateSerraLocation(pos.coords);
  } catch (firstErr) {
    // If permission was explicitly denied, don't retry
    if (firstErr?.code === 1) {
      return mapGeolocationError(firstErr);
    }

    // Fallback to lower-accuracy network/Wi-Fi positioning (much faster indoors)
    try {
      const fallbackPos = await getPositionPromise({
        enableHighAccuracy: false,
        timeout: 7000,
        maximumAge: forceFresh ? 10000 : 45000,
      });
      return evaluateSerraLocation(fallbackPos.coords);
    } catch (secondErr) {
      return mapGeolocationError(secondErr);
    }
  }
}
