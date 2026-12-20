// ─── OpenStreetMap Leaflet Components ─────────────────────────────────────
// 100% free map integration using react-leaflet + OpenStreetMap tiles.
// LocationPicker: click to place a marker and reverse-geocode the address.
// LocationDisplay: read-only map showing a report's location.

import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, Popup } from 'react-leaflet';
import L from 'leaflet';
import { MapPin, Loader } from 'lucide-react';
import type { GeoPoint, Report } from '../../types';
import { cn, CATEGORY_EMOJI } from '../../utils/helpers';
import { ReportImage } from '../common/ReportImage';

// Fix Leaflet's default icon paths broken by Vite bundling
delete (L.Icon.Default.prototype as { _getIconUrl?: () => void })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

/** Muted charcoal lost marker icon */
export const lostIcon = L.divIcon({
  className: '',
  html: `<div style="
    width: 26px; height: 26px;
    background: #27272a;
    border: 2px solid #ffffff;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 2px 8px rgba(0,0,0,0.8);
  "></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 26],
});

/** Solid white found marker icon */
export const foundIcon = L.divIcon({
  className: '',
  html: `<div style="
    width: 26px; height: 26px;
    background: #ffffff;
    border: 2px solid #27272a;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 2px 8px rgba(255,255,255,0.25);
  "></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 26],
});

// ─── Reverse Geocoding via OpenStreetMap Nominatim (free) ─────────────────
async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { 'Accept-Language': 'en' } }
    );
    const data = await res.json();
    return (
      data.display_name ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`
    );
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}

// ─── Click Handler Inner Component ───────────────────────────────────────────
function ClickHandler({
  onLocationSelect,
}: {
  onLocationSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// ─── Location Picker ─────────────────────────────────────────────────────────

interface LocationPickerProps {
  value: GeoPoint | null;
  onChange: (location: GeoPoint) => void;
  className?: string;
  type?: 'lost' | 'found';
}

export function LocationPicker({ value, onChange, className, type = 'lost' }: LocationPickerProps) {
  const [geocoding, setGeocoding] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629]; // India center

  // Try to get user's geolocation on mount
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => setUserLocation([pos.coords.latitude, pos.coords.longitude]),
      () => {}
    );
  }, []);

  const handleSelect = async (lat: number, lng: number) => {
    setGeocoding(true);
    const addressName = await reverseGeocode(lat, lng);
    onChange({ lat, lng, addressName });
    setGeocoding(false);
  };

  const center = value
    ? ([value.lat, value.lng] as [number, number])
    : userLocation || DEFAULT_CENTER;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="map-container" style={{ height: '240px' }}>
        <MapContainer
          center={center}
          zoom={value ? 14 : 5}
          style={{ height: '100%', width: '100%' }}
          attributionControl={false}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          />
          <ClickHandler onLocationSelect={handleSelect} />
          {value && (
            <Marker position={[value.lat, value.lng]} icon={type === 'found' ? foundIcon : lostIcon}>
              <Popup>{value.addressName}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      {/* Address display */}
      <div className={cn(
        'flex items-center gap-2 px-3 py-2 rounded-lg text-xs border',
        'bg-black border',
        value ? 'border-zinc-800 text-zinc-300' : 'border-zinc-900 text-zinc-500'
      )}>
        {geocoding ? (
          <Loader size={13} className="animate-spin text-white" />
        ) : (
          <MapPin size={13} className={value ? 'text-white' : 'text-zinc-650'} />
        )}
        <span className="truncate">
          {geocoding ? 'Fetching address...' : value ? value.addressName : 'Tap the map to set location'}
        </span>
      </div>
    </div>
  );
}

// ─── Location Display (Read-only) ─────────────────────────────────────────────

interface LocationDisplayProps {
  location: GeoPoint;
  type?: 'lost' | 'found';
  height?: number;
  className?: string;
}

export function LocationDisplay({
  location,
  type = 'lost',
  height = 200,
  className,
}: LocationDisplayProps) {
  return (
    <div className={cn('map-container', className)} style={{ height }}>
      <MapContainer
        center={[location.lat, location.lng]}
        zoom={14}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={false}
        attributionControl={false}
        dragging={false}
        zoomControl={false}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='© OpenStreetMap contributors'
        />
        <Marker
          position={[location.lat, location.lng]}
          icon={type === 'found' ? foundIcon : lostIcon}
        >
          <Popup>{location.addressName}</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}

// ─── Dashboard Map (View all reports) ─────────────────────────────────────────

interface DashboardMapProps {
  reports: Report[];
  onViewReport: (reportId: string) => void;
  onChatWithReporter: (report: Report) => void;
  currentUserId?: string;
  height?: string;
}

export function DashboardMap({
  reports,
  onViewReport,
  onChatWithReporter,
  currentUserId,
  height = '480px',
}: DashboardMapProps) {
  const DEFAULT_CENTER: [number, number] = [17.4485, 78.3741]; // Hyderabad center (matches seeded data)
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);

  // Center on first active report if available to keep focus on relevant items
  useEffect(() => {
    if (reports.length > 0) {
      setCenter([reports[0].location.lat, reports[0].location.lng]);
    }
  }, [reports]);

  return (
    <div className="map-container relative animate-fade-in" style={{ height }}>
      <MapContainer
        center={center}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        attributionControl={false}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {reports.map((report) => {
          const isOwner = currentUserId === report.reporterId;
          const markerIcon = report.type === 'found' ? foundIcon : lostIcon;

          return (
            <Marker
              key={report.reportId}
              position={[report.location.lat, report.location.lng]}
              icon={markerIcon}
            >
              <Popup maxWidth={280} minWidth={220}>
                <div className="flex flex-col gap-2 p-1 font-sans text-slate-200">
                  {/* Photo thumbnail */}
                  {report.imageUrls && report.imageUrls.length > 0 ? (
                    <div className="aspect-video w-full rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
                      <ReportImage
                        src={report.imageUrls[0]}
                        alt={report.title}
                        className="w-full h-full object-cover"
                        fallbackIcon={<span className="text-3xl">{CATEGORY_EMOJI[report.category] || '📦'}</span>}
                      />
                    </div>
                  ) : (
                    <div className="aspect-video w-full rounded-lg bg-zinc-900 flex items-center justify-center border border-zinc-800">
                      <span className="text-3xl">{CATEGORY_EMOJI[report.category] || '📦'}</span>
                    </div>
                  )}

                  {/* Meta details */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={cn(
                        'text-[10px] px-1.5 py-0.5 rounded font-black uppercase border',
                        report.type === 'lost'
                          ? 'bg-zinc-900 text-zinc-400 border-zinc-800'
                          : 'bg-white text-black border-white'
                      )}>
                        {report.type}
                      </span>
                      <span className="text-[10px] text-zinc-300 bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-900 font-semibold">
                        {CATEGORY_EMOJI[report.category]} {report.category}
                      </span>
                      {report.status === 'Resolved' && (
                        <span className="text-[10px] bg-zinc-900 text-zinc-400 border border-zinc-800 px-1.5 py-0.5 rounded font-semibold">
                          Resolved
                        </span>
                      )}
                    </div>
                    <h3 className="text-white font-bold text-sm leading-tight truncate">{report.title}</h3>
                    <p className="text-slate-400 text-xs line-clamp-2 leading-normal">{report.description}</p>
                  </div>

                  <div className="text-[10px] text-slate-500 space-y-0.5 border-t border-zinc-900 pt-1.5">
                    <div>📅 Reported: {report.dateString}</div>
                    <div className="truncate">📍 {report.location.addressName}</div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 mt-1 pt-1.5 border-t border-zinc-900">
                    <button
                      className="flex-1 py-1.5 px-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-semibold transition-all border border-zinc-800"
                      onClick={() => onViewReport(report.reportId)}
                    >
                      Details
                    </button>
                    {!isOwner && report.status !== 'Resolved' && (
                      <button
                        className="flex-1 py-1.5 px-2 rounded-lg bg-white hover:bg-zinc-200 text-black text-[11px] font-black transition-all flex items-center justify-center"
                        onClick={() => onChatWithReporter(report)}
                      >
                        Chat
                      </button>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
