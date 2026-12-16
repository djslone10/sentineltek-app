import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export default function LeafletMap({
  center = [48.2973, 4.0744],
  checkpoints = [],
  agents = [],
  activeTourCheckpointIds = [],
  onMapClick = null,
  heightClass = 'h-[430px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Gestion du clic sur la carte (utile pour placer un pointeau NFC)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e) => {
      if (onMapClick) {
        onMapClick({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onMapClick]);

  // Mise à jour des marqueurs (pointeaux, parcours et agents GPS)
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    // 1. Tracé du parcours sélectionné
    if (activeTourCheckpointIds.length > 1) {
      const routeCoords = activeTourCheckpointIds
        .map((id) => checkpoints.find((c) => c.id === id))
        .filter((c) => c && c.lat != null && c.lng != null)
        .map((c) => [c.lat, c.lng]);

      if (routeCoords.length > 1) {
        L.polyline(routeCoords, {
          color: '#38bdf8',
          weight: 3,
          dashArray: '8, 8',
          opacity: 0.85,
        }).addTo(group);
      }
    }

    // 2. Pointeaux NFC + cercle de tolérance GPS
    checkpoints.forEach((cp, index) => {
      if (cp.lat == null || cp.lng == null) return;
      boundsPoints.push([cp.lat, cp.lng]);

      L.circle([cp.lat, cp.lng], {
        radius: cp.tolerance_m || 60,
        color: '#38bdf8',
        fillColor: '#0ea5e9',
        fillOpacity: 0.08,
        weight: 1,
      }).addTo(group);

      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="background:#0f172a;border:2px solid #38bdf8;color:#e0f2fe;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;box-shadow:0 2px 8px rgba(0,0,0,0.45);">${index + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([cp.lat, cp.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;color:#0f172a;">
            <strong>${cp.name}</strong><br/>
            UID NFC : <code>${cp.nfc_uid}</code><br/>
            Tolérance GPS : ${cp.tolerance_m || 60} m
          </div>`
        )
        .addTo(group);
    });

    // 3. Agents géolocalisés en direct
    agents.forEach((ag) => {
      if (ag.lat == null || ag.lng == null) return;
      if (!ag.on_duty && !ag.sos_active) return;
      boundsPoints.push([ag.lat, ag.lng]);

      const bgColor = ag.sos_active ? '#ef4444' : '#10b981';
      const pulseHtml = ag.sos_active
        ? `<div class="sos-pulse" style="position:absolute;inset:-6px;border-radius:9999px;border:3px solid #ef4444;"></div>`
        : '';

      const initials = (ag.name || 'AG')
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="position:relative;width:36px;height:36px;">
          ${pulseHtml}
          <div style="position:relative;background:${bgColor};border:2px solid #ffffff;color:#ffffff;width:36px;height:36px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;box-shadow:0 3px 10px rgba(0,0,0,0.5);">
            ${initials}
          </div>
        </div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const lastSeenStr = ag.last_seen
        ? new Date(ag.last_seen).toLocaleTimeString('fr-FR')
        : '—';

      L.marker([ag.lat, ag.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;color:#0f172a;">
            <strong>${ag.name}</strong> (${ag.role})<br/>
            Statut : ${ag.sos_active ? '<b style="color:#dc2626">ALERTE SOS !</b>' : '<b style="color:#059669">En service</b>'}<br/>
            GPS : ${ag.lat.toFixed(5)}, ${ag.lng.toFixed(5)}<br/>
            Dernier ping : ${lastSeenStr}
          </div>`
        )
        .addTo(group);
    });

    if (boundsPoints.length > 0) {
      map.fitBounds(boundsPoints, { padding: [45, 45], maxZoom: 17 });
    }
  }, [checkpoints, agents, activeTourCheckpointIds]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-800 z-0`}
    />
  );
}
