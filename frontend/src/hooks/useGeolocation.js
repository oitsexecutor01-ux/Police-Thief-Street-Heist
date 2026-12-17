import { useCallback, useEffect, useRef, useState } from 'react';

const GEO_OPTIONS = {
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 15000,
};

/**
 * React hook wrapping the Browser Geolocation API (watchPosition)
 * with permission tracking, high accuracy mode, and clean teardown.
 */
export const useGeolocation = ({ autoStart = true } = {}) => {
  const [position, setPosition] = useState(null);
  const [permissionStatus, setPermissionStatus] = useState(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator
      ? 'prompt'
      : 'unavailable'
  );
  const [error, setError] = useState('');
  const [isTracking, setIsTracking] = useState(false);

  const watchIdRef = useRef(null);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
  }, []);

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermissionStatus('unavailable');
      setError('Geolocation is not supported by this browser.');
      return;
    }

    if (watchIdRef.current !== null) return;

    setError('');
    setIsTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionStatus('granted');
        setError('');
        setPosition({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
          timestamp: pos.timestamp,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionStatus('denied');
          setError('Location permission denied. Enable GPS access to play.');
          stopTracking();
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setPermissionStatus('unavailable');
          setError('GPS signal unavailable. Move to an open area.');
        } else if (err.code === err.TIMEOUT) {
          setError('GPS request timed out. Retrying...');
        } else {
          setError(err.message || 'Unable to retrieve GPS location.');
        }
      },
      GEO_OPTIONS
    );
  }, [stopTracking]);

  useEffect(() => {
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((result) => {
          setPermissionStatus(result.state);
          result.onchange = () => setPermissionStatus(result.state);
        })
        .catch(() => {
          // Permissions API not supported on all browsers
        });
    }

    if (autoStart) {
      startTracking();
    }

    return () => {
      stopTracking();
    };
  }, [autoStart, startTracking, stopTracking]);

  return {
    position,
    permissionStatus,
    error,
    isTracking,
    startTracking,
    stopTracking,
  };
};
