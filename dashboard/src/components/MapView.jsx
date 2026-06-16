import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { STAGES } from "../config.js";

const STAGE_COLORS = Object.fromEntries(STAGES.map((s) => [s.key, s.color]));

const FALLBACK_COLORS = {
  inbox: "#E8B931",
  hold: "#3B82F6",
  consider: "#D4622B",
  untoured: "#7C68AE",
  toured: "#2E8B57",
  pass: "#8B8B8B",
};

function getColor(stage) {
  return FALLBACK_COLORS[stage] || "#999";
}

function createIcon(stage) {
  const color = getColor(stage);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40">
    <path d="M14 0C6.3 0 0 6.3 0 14c0 10.5 14 26 14 26s14-15.5 14-26C28 6.3 21.7 0 14 0z" fill="${color}" stroke="#fff" stroke-width="1.5"/>
    <circle cx="14" cy="14" r="5" fill="#fff"/>
  </svg>`;
  return L.divIcon({
    html: svg,
    className: "map-pin",
    iconSize: [28, 40],
    iconAnchor: [14, 40],
    popupAnchor: [0, -40],
  });
}

function formatPrice(price) {
  if (price == null) return "N/A";
  return `$${price.toLocaleString()}`;
}

export default function MapView({ listings, onSelect }) {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  const prevListingKey = useRef("");

  onSelectRef.current = onSelect;

  useEffect(() => {
    if (mapRef.current) return;

    mapRef.current = L.map(mapContainer.current, {
      center: [37.55, -119.75],
      zoom: 10,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(mapRef.current);

    markersRef.current = L.layerGroup().addTo(mapRef.current);

    return () => {
      mapRef.current.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markersRef.current) return;

    markersRef.current.clearLayers();

    const withCoords = listings.filter((l) => l.latitude && l.longitude);

    for (const listing of withCoords) {
      const marker = L.marker([listing.latitude, listing.longitude], {
        icon: createIcon(listing.stage),
      });

      const stageLabel = STAGES.find((s) => s.key === listing.stage)?.label || listing.stage;

      marker.bindPopup(`
        <div style="font-family: 'DM Sans', sans-serif; min-width: 180px;">
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">${listing.address}</div>
          <div style="color: #666; font-size: 12px; margin-bottom: 6px;">${listing.city} ${listing.zip}</div>
          <div style="font-size: 16px; font-weight: 600; margin-bottom: 4px;">${formatPrice(listing.price)}</div>
          <div style="font-size: 12px; color: #666; margin-bottom: 6px;">
            ${listing.beds ?? "—"} bd / ${listing.baths ?? "—"} ba / ${listing.sqft ? listing.sqft.toLocaleString() + " sqft" : "—"} / ${listing.lot_acres ? listing.lot_acres + " ac" : "—"}
          </div>
          <div style="font-size: 11px; font-weight: 600; color: ${getColor(listing.stage)};">${stageLabel}</div>
        </div>
      `);

      marker.on("click", () => {
        onSelectRef.current(listing);
      });

      marker.addTo(markersRef.current);
    }

    const listingKey = withCoords.map((l) => l.id).sort().join(",");
    if (listingKey !== prevListingKey.current && withCoords.length > 0) {
      const bounds = L.latLngBounds(withCoords.map((l) => [l.latitude, l.longitude]));
      mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      prevListingKey.current = listingKey;
    }
  }, [listings]);

  return (
    <div
      ref={mapContainer}
      style={{ width: "100%", height: "calc(100vh - 140px)", borderRadius: "8px" }}
    />
  );
}
