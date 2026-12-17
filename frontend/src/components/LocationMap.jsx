import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'

function makePinIcon(color) {
  return L.divIcon({
    className: '',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;">
      <div style="width:7px;height:7px;border-radius:9999px;background:#fff;"></div>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

const ANCHOR_ICON = makePinIcon('#15803d')
const CURRENT_ICON = makePinIcon('#0284c7')
const MISMATCH_ICON = makePinIcon('#dc2626')

function RecenterMap({ lat, lng }) {
  const map = useMap()
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], map.getZoom(), { animate: true })
    }
  }, [lat, lng, map])
  return null
}

/**
 * Small Leaflet map showing the fixed planting anchor pin (and optional current checkpoint pin).
 */
export default function LocationMap({
  lat,
  lng,
  placeName,
  compareLat = null,
  compareLng = null,
  compareOk = true,
  compareLabel = 'Current Photo GPS',
  heightClass = 'h-44',
}) {
  const numLat = parseFloat(lat)
  const numLng = parseFloat(lng)
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return null

  const hasCompare = Number.isFinite(parseFloat(compareLat)) && Number.isFinite(parseFloat(compareLng))
  const cLat = hasCompare ? parseFloat(compareLat) : null
  const cLng = hasCompare ? parseFloat(compareLng) : null
  const centerLat = hasCompare ? cLat : numLat
  const centerLng = hasCompare ? cLng : numLng

  return (
    <div className={`${heightClass} w-full rounded-xl overflow-hidden border border-slate-200 z-0 relative`}>
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={16}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap lat={centerLat} lng={centerLng} />
        <Circle
          center={[numLat, numLng]}
          radius={50}
          pathOptions={{ color: '#15803d', fillColor: '#22c55e', fillOpacity: 0.12, weight: 1.5 }}
        />
        <Marker position={[numLat, numLng]} icon={ANCHOR_ICON}>
          <Popup>
            <strong>Anchor Location</strong>
            {placeName ? <><br />{placeName}</> : null}
            <br />
            {numLat.toFixed(5)}, {numLng.toFixed(5)}
          </Popup>
        </Marker>
        {hasCompare && (
          <Marker position={[cLat, cLng]} icon={compareOk ? CURRENT_ICON : MISMATCH_ICON}>
            <Popup>
              <strong>{compareLabel}</strong>
              <br />
              {cLat.toFixed(5)}, {cLng.toFixed(5)}
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  )
}
