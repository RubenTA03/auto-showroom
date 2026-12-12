// Delivery map (Leaflet + OpenStreetMap tiles). Separate chunk: Leaflet is only downloaded on the order page.
// No image markers and no HTML built from data: circle markers and a CSS-drawn vehicle icon.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useI18n } from '../i18n/index.jsx';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export default function TrackingMap({ tracking, label }) {
  const { t } = useI18n();
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const routeKey = tracking.to.id;

  // create the map once per destination
  useEffect(() => {
    const map = L.map(elRef.current, { scrollWheelZoom: true, zoomSnap: 0.25, attributionControl: true });
    let failures = 0;
    L.tileLayer(TILE_URL, { maxZoom: 18, attribution: ATTRIBUTION })
      .on('tileerror', () => { failures += 1; if (failures >= 3) setTilesFailed(true); })
      .on('tileload', () => { failures = 0; })
      .addTo(map);

    const route = tracking.route;
    const line = L.polyline(route, { color: '#d4b26a', weight: 4, opacity: 0.9 }).addTo(map);
    const done = L.polyline([route[0]], { color: '#5fb3a3', weight: 5, opacity: 1 }).addTo(map);
    L.circleMarker([tracking.from.lat, tracking.from.lng], { radius: 7, color: '#0b0e13', weight: 2, fillColor: '#d4b26a', fillOpacity: 1 })
      .bindTooltip(t('order.factory')).addTo(map);
    L.circleMarker([tracking.to.lat, tracking.to.lng], { radius: 7, color: '#0b0e13', weight: 2, fillColor: '#5fb3a3', fillOpacity: 1 })
      .bindTooltip(tracking.to.name).addTo(map);
    const truck = L.marker(tracking.position, {
      icon: L.divIcon({ className: 'truck-icon', iconSize: [26, 26], iconAnchor: [13, 13] }),
      keyboard: false,
      title: t('order.vehicle'),
      alt: t('order.vehicle'),
    }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [28, 28] });
    mapRef.current = map;
    layersRef.current = { truck, done };
    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  // move the vehicle and the "already driven" part of the route
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.truck.setLatLng(tracking.position);
    const route = tracking.route;
    // points already passed + the current position
    const passed = [route[0]];
    let total = 0;
    const seg = [];
    for (let i = 1; i < route.length; i += 1) {
      const d = L.latLng(route[i - 1]).distanceTo(L.latLng(route[i]));
      seg.push(d);
      total += d;
    }
    let target = total * tracking.progress;
    for (let i = 1; i < route.length && target > seg[i - 1]; i += 1) {
      target -= seg[i - 1];
      passed.push(route[i]);
    }
    passed.push(tracking.position);
    layers.done.setLatLngs(tracking.progress > 0 ? passed : [route[0]]);
  }, [tracking.position, tracking.progress, tracking.route]);

  return (
    <div className="map-wrap">
      <div ref={elRef} className="map" role="img" aria-label={label} />
      {tilesFailed && <p className="map-error" role="status">{t('order.mapError')}</p>}
    </div>
  );
}
