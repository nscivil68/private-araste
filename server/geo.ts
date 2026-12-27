import type { GeoPoint, ServiceArea } from '../src/shared/types.ts';

const EARTH_RADIUS_M = 6371000;

export function haversineDistanceM(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isPointInPolygon(pt: GeoPoint, polygon: GeoPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const intersect =
      yi > pt.lat !== yj > pt.lat && pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function doesServiceAreaCover(
  area: ServiceArea | undefined,
  pt: GeoPoint
): { covered: boolean; distanceM: number; travelFee: number } {
  if (!area || !area.isActive) {
    return { covered: false, distanceM: Infinity, travelFee: 0 };
  }
  const distanceM = haversineDistanceM(area.center, pt);
  let covered = false;
  if (area.mode === 'radius') {
    covered = distanceM <= area.radiusM;
  } else {
    covered = isPointInPolygon(pt, area.polygon);
  }
  const distanceKm = distanceM / 1000;
  const billableKm = Math.max(0, Math.ceil(distanceKm - area.travelFeeRule.freeKm));
  const travelFee = billableKm * area.travelFeeRule.perKm;
  return { covered, distanceM, travelFee };
}

export function deterministicFuzzLocation(providerId: string, loc: GeoPoint, fuzzM: number): GeoPoint {
  if (!fuzzM || fuzzM <= 0) return loc;
  let hash = 0;
  for (let i = 0; i < providerId.length; i++) {
    hash = (hash * 31 + providerId.charCodeAt(i)) % 3600;
  }
  const angle = (hash / 3600) * Math.PI * 2;
  const dLat = (Math.cos(angle) * fuzzM) / 111320;
  const dLng = (Math.sin(angle) * fuzzM) / (111320 * Math.cos((loc.lat * Math.PI) / 180));
  return {
    lat: Number((loc.lat + dLat).toFixed(5)),
    lng: Number((loc.lng + dLng).toFixed(5)),
  };
}
