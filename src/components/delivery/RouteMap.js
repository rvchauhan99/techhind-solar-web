"use client";

/**
 * Delivery route map (client-only: load with next/dynamic, ssr: false).
 * Props:
 *   warehouse  { lat, lng, name } | null        start of the route
 *   end        { lat, lng, label } | null       fixed end, when not back at the warehouse
 *   points     [{ id, lat, lng, title, subtitle, selected, seq, accuracy, priority, muted }]
 *   geometry   [[lat, lng], …] | null           road line of the planned route
 *   onPointClick (id) => void                   click a pin (e.g. select / unselect an order)
 *   height     css height (default 520)
 */

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDIA_CENTRE = [22.5, 73.5];
const PRIORITY_RING = { high: "#dc2626", medium: "#d97706", low: "#64748b" };

function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function pointIcon(p) {
    const approx = p.accuracy && p.accuracy !== "exact";
    const ring = PRIORITY_RING[p.priority] || PRIORITY_RING.medium;
    if (p.seq != null) {
        // Planned stop: numbered badge
        const bg = approx ? "#b45309" : "#1d4ed8";
        return L.divIcon({
            className: "",
            html: `<div style="min-width:24px;height:24px;padding:0 4px;border-radius:12px;background:${bg};color:#fff;font:600 12px/24px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)">${esc(p.seq)}</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
        });
    }
    const size = p.selected ? 16 : 11;
    const fill = p.muted ? "#cbd5e1" : p.selected ? "#2563eb" : "#94a3b8";
    const border = approx ? `2px dashed ${ring}` : `2px solid ${p.selected ? ring : "#fff"}`;
    return L.divIcon({
        className: "",
        html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${fill};border:${border};box-shadow:0 1px 3px rgba(0,0,0,.35)"></div>`,
        iconSize: [size + 4, size + 4],
        iconAnchor: [(size + 4) / 2, (size + 4) / 2],
    });
}

const warehouseIcon = L.divIcon({
    className: "",
    html: `<div style="width:30px;height:30px;border-radius:6px;background:#111827;color:#fff;font:700 14px/30px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.5)">W</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
});

const endIcon = L.divIcon({
    className: "",
    html: `<div style="width:26px;height:26px;border-radius:6px;background:#059669;color:#fff;font:700 13px/26px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.5)">E</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
});

/** Fit the view to everything on the map whenever the set of points or the line changes. */
function FitBounds({ boundsKey, latlngs }) {
    const map = useMap();
    useEffect(() => {
        if (!latlngs.length) return;
        if (latlngs.length === 1) {
            map.setView(latlngs[0], 11);
            return;
        }
        map.fitBounds(L.latLngBounds(latlngs), { padding: [30, 30], maxZoom: 13 });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [boundsKey]);
    return null;
}

export default function RouteMap({ warehouse, end, points = [], geometry = null, onPointClick, height = 520 }) {
    // Zoom to the planned route when there is one, else to every pin (never on a selection click).
    const planned = points.filter((p) => p.seq != null && p.lat != null);
    const focus = planned.length ? "route" : "all";
    const latlngs = useMemo(() => {
        const out = [];
        if (warehouse?.lat != null) out.push([warehouse.lat, warehouse.lng]);
        if (end?.lat != null) out.push([end.lat, end.lng]);
        const src = focus === "route" ? planned : points;
        for (const p of src) if (p.lat != null) out.push([p.lat, p.lng]);
        if (focus === "route" && geometry?.length) {
            const step = Math.max(1, Math.floor(geometry.length / 200));
            for (let i = 0; i < geometry.length; i += step) out.push(geometry[i]);
        }
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [warehouse, end, points, geometry, focus]);

    // Re-fit when the warehouse, the route or what is in focus changes — not on every selection click.
    const boundsKey = `${warehouse?.lat},${warehouse?.lng}|${focus}|${focus === "all" ? points.length : ""}|${geometry?.length || 0}|${geometry?.[0]?.join(",") || ""}`;

    return (
        <div style={{ height, width: "100%", borderRadius: 8, overflow: "hidden" }}>
            <MapContainer center={INDIA_CENTRE} zoom={6} style={{ height: "100%", width: "100%" }} preferCanvas>
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <FitBounds boundsKey={boundsKey} latlngs={latlngs} />
                {geometry?.length > 1 && (
                    <>
                        <Polyline positions={geometry} pathOptions={{ color: "#ffffff", weight: 7, opacity: 0.9 }} />
                        <Polyline positions={geometry} pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.9 }} />
                    </>
                )}
                {points.map((p) =>
                    p.lat == null ? null : (
                        <Marker
                            key={p.id}
                            position={[p.lat, p.lng]}
                            icon={pointIcon(p)}
                            zIndexOffset={p.seq != null ? 1000 : p.selected ? 500 : 0}
                            eventHandlers={onPointClick ? { click: () => onPointClick(p.id) } : undefined}
                        >
                            <Tooltip direction="top" offset={[0, -8]}>
                                <div style={{ fontWeight: 600 }}>{p.title}</div>
                                {p.subtitle && <div>{p.subtitle}</div>}
                            </Tooltip>
                        </Marker>
                    )
                )}
                {warehouse?.lat != null && (
                    <Marker position={[warehouse.lat, warehouse.lng]} icon={warehouseIcon} zIndexOffset={2000}>
                        <Tooltip direction="top" offset={[0, -12]}>
                            {warehouse.name || "Warehouse"}
                        </Tooltip>
                    </Marker>
                )}
                {end?.lat != null && (
                    <Marker position={[end.lat, end.lng]} icon={endIcon} zIndexOffset={1900}>
                        <Tooltip direction="top" offset={[0, -12]}>
                            {end.label || "Route end"}
                        </Tooltip>
                    </Marker>
                )}
            </MapContainer>
        </div>
    );
}
