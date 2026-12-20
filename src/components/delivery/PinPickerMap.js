"use client";

/**
 * Map to place one pin: click anywhere to move it, or drag it. Client-only (load with next/dynamic, ssr: false).
 * Props:
 *   value        { lat, lng } | null   — the pin
 *   onChange     ({ lat, lng }) => void
 *   approximate  { lat, lng, radiusKm } | null — dashed circle around an address-based guess
 *   readOnly     boolean
 *   height       css height (default 320)
 */

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDIA_CENTRE = { lat: 22.5, lng: 73.5 };

const pinIcon = L.divIcon({
    className: "",
    html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:#1d4ed8;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 22],
});

function ClickToPlace({ onChange, readOnly }) {
    useMapEvents({
        click(e) {
            if (!readOnly) onChange?.({ lat: e.latlng.lat, lng: e.latlng.lng });
        },
    });
    return null;
}

function Recenter({ point, zoom }) {
    const map = useMap();
    useEffect(() => {
        if (point) map.setView([point.lat, point.lng], Math.max(map.getZoom(), zoom));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [point?.lat, point?.lng]);
    return null;
}

export default function PinPickerMap({ value, onChange, approximate, readOnly = false, height = 320 }) {
    const start = value || approximate || INDIA_CENTRE;
    const startZoom = value ? 16 : approximate ? 13 : 6;
    const handlers = useMemo(
        () => ({
            dragend(e) {
                const ll = e.target.getLatLng();
                onChange?.({ lat: ll.lat, lng: ll.lng });
            },
        }),
        [onChange]
    );

    return (
        <div style={{ height, width: "100%", borderRadius: 8, overflow: "hidden" }}>
            <MapContainer center={[start.lat, start.lng]} zoom={startZoom} style={{ height: "100%", width: "100%" }}>
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <ClickToPlace onChange={onChange} readOnly={readOnly} />
                <Recenter point={value} zoom={15} />
                {approximate && (
                    <Circle
                        center={[approximate.lat, approximate.lng]}
                        radius={Math.max(300, (approximate.radiusKm || 1) * 1000)}
                        pathOptions={{ color: "#d97706", dashArray: "6 6", fillOpacity: 0.08 }}
                    />
                )}
                {value && (
                    <Marker
                        position={[value.lat, value.lng]}
                        icon={pinIcon}
                        draggable={!readOnly}
                        eventHandlers={handlers}
                    />
                )}
            </MapContainer>
        </div>
    );
}
