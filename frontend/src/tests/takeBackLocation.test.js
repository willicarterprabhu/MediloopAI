import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMobileDevice,
  haversineDistanceKm,
  formatDistanceLabel,
  sortCollectionPointsByDistance,
  getGeolocationErrorMessage,
  requestCurrentLocation,
} from '../utils/geoLocation.js';

test('1. Location permission granted resolves current latitude and longitude', async () => {
  const mockGeo = {
    getCurrentPosition(success) {
      success({
        coords: { latitude: 13.0418, longitude: 80.2341 },
      });
    },
  };

  const coords = await requestCurrentLocation(mockGeo);
  assert.deepEqual(coords, { latitude: 13.0418, longitude: 80.2341 });
});

test('2. Location permission denied returns clear manual fallback error', async () => {
  const mockGeo = {
    getCurrentPosition(_success, error) {
      error({ code: 1 });
    },
  };

  await assert.rejects(
    () => requestCurrentLocation(mockGeo),
    /permission was denied.*manually/i
  );
});

test('3. Location unavailable and timeout errors return clear fallback messages', async () => {
  const unavailableGeo = {
    getCurrentPosition(_s, err) { err({ code: 2 }); },
  };
  await assert.rejects(
    () => requestCurrentLocation(unavailableGeo),
    /currently unavailable.*manually/i
  );

  const timeoutMsg = getGeolocationErrorMessage({ code: 3 });
  assert.match(timeoutMsg, /timed out/i);
});

test('4. Unsupported browser without geolocation API returns clear fallback error', async () => {
  await assert.rejects(
    () => requestCurrentLocation(null),
    /not supported by your browser.*manually/i
  );
});

test('5 & 6. Haversine distance calculation and nearest-first sorting are accurate', () => {
  // User in T. Nagar (~13.0418, 80.2341)
  const userCoords = { latitude: 13.0418, longitude: 80.2341 };
  const samplePoints = [
    {
      id: 'cp-far',
      name: 'Tambaram Depot',
      latitude: 12.9249,
      longitude: 80.1000,
      acceptsUnidentified: true,
      supportsPickup: false,
    },
    {
      id: 'cp-near',
      name: 'Apollo Pharmacy T. Nagar',
      latitude: 13.0405,
      longitude: 80.2337,
      acceptsUnidentified: true,
      supportsPickup: true,
    },
    {
      id: 'cp-mid',
      name: 'MedPlus Adyar',
      latitude: 13.0012,
      longitude: 80.2565,
      acceptsUnidentified: false,
      supportsPickup: true,
    },
  ];

  const sorted = sortCollectionPointsByDistance(samplePoints, userCoords);
  assert.equal(sorted[0].id, 'cp-near');
  assert.equal(sorted[1].id, 'cp-mid');
  assert.equal(sorted[2].id, 'cp-far');

  // Verify Haversine sanity: T. Nagar to Adyar is ~5.1 km; T. Nagar to Tambaram is ~19.5 km
  const adyarDist = haversineDistanceKm(13.0418, 80.2341, 13.0012, 80.2565);
  assert.ok(adyarDist > 4.5 && adyarDist < 5.8, `Expected ~5.1 km, got ${adyarDist}`);
  assert.equal(formatDistanceLabel(adyarDist), `${adyarDist.toFixed(1)} km away`);
  assert.equal(formatDistanceLabel(0.45), '450 m away');

  // Eligibility flags remain intact after sorting
  assert.equal(sorted[1].acceptsUnidentified, false);
  assert.equal(sorted[1].supportsPickup, true);
});

test('7. Points without coordinates never receive invented distances', () => {
  const userCoords = { latitude: 13.0418, longitude: 80.2341 };
  const pointsWithoutCoords = [
    { id: 'cp-01', name: 'Apollo Pharmacy T. Nagar', acceptsUnidentified: true, supportsPickup: true },
    { id: 'cp-02', name: 'MedPlus Adyar', acceptsUnidentified: false, supportsPickup: true },
  ];

  const result = sortCollectionPointsByDistance(pointsWithoutCoords, userCoords);
  assert.equal(result[0].id, 'cp-01');
  assert.equal(result[0].distanceKm, null);
  assert.equal(result[1].id, 'cp-02');
  assert.equal(result[1].distanceKm, null);
});

test('8. Mobile vs Desktop detection preserves desktop experience', () => {
  assert.equal(
    isMobileDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Mobile Safari/537.36' }, null),
    true
  );
  assert.equal(
    isMobileDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148' }, null),
    true
  );
  assert.equal(
    isMobileDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/125.0.0.0 Safari/537.36' }, null),
    false
  );
});
