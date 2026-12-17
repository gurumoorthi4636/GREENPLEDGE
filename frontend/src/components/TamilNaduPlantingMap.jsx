import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet'
import { MapPin, RotateCcw } from 'lucide-react'

const TAMIL_NADU_BOUNDS = [
  [8.0, 76.2],   // South-West
  [13.6, 80.4],  // North-East
]

const MIN_RADIUS = 6
const MAX_RADIUS = 22

function calcRadius(count, maxCount) {
  if (!count || count <= 0) return MIN_RADIUS
  const ratio = Math.sqrt(count) / Math.sqrt(Math.max(1, maxCount))
  return Math.round((MIN_RADIUS + ratio * (MAX_RADIUS - MIN_RADIUS)) * 10) / 10
}

function MapController({ resetCount }) {
  const map = useMap()
  const didInitRef = useRef(false)

  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true
      map.fitBounds(TAMIL_NADU_BOUNDS, { padding: [16, 16] })
    }

    const invalidate = () => map.invalidateSize({ pan: false })
    const t1 = setTimeout(invalidate, 80)
    const t2 = setTimeout(invalidate, 300)

    let observer
    const container = map.getContainer()
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        invalidate()
      })
      observer.observe(container)
    }

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      if (observer) observer.disconnect()
    }
  }, [map])

  useEffect(() => {
    if (resetCount > 0) {
      map.fitBounds(TAMIL_NADU_BOUNDS, { padding: [16, 16], animate: true })
    }
  }, [resetCount, map])

  return null
}

export default function TamilNaduPlantingMap({
  districts = [],
  districtCoords = {},
  lang = 'en',
  loading = false,
}) {
  const [resetCount, setResetCount] = useState(0)
  const [tilesLoaded, setTilesLoaded] = useState(false)

  useEffect(() => {
    const fallback = setTimeout(() => setTilesLoaded(true), 1200)
    return () => clearTimeout(fallback)
  }, [])

  const markers = useMemo(() => {
    return (districts || [])
      .map((d) => {
        const coords = districtCoords[d.name]
        if (!coords) return null
        const totalPlanted = Number(d.total_planted ?? d.total_trees ?? 0)
        const completedTrees = Number(d.completed_trees ?? d.total_trees ?? 0)
        const co2Kg = Number(d.total_co2_kg ?? 0)
        return {
          ...d,
          coords,
          totalPlanted,
          completedTrees,
          co2Kg,
          countForRadius: totalPlanted,
        }
      })
      .filter(Boolean)
  }, [districts, districtCoords])

  const maxTrees = useMemo(() => {
    return Math.max(1, ...markers.map((m) => m.countForRadius))
  }, [markers])

  const hasData = markers.length > 0 && markers.some((m) => m.totalPlanted > 0 || m.completedTrees > 0)
  const midTrees = Math.max(1, Math.round(maxTrees / 2))

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="text-emerald-700 flex-shrink-0" size={19} />
          <h2 className="font-semibold text-slate-900 truncate">Tamil Nadu Planting Map</h2>
        </div>

        <button
          type="button"
          onClick={() => setResetCount((c) => c + 1)}
          disabled={loading || markers.length === 0}
          className="btn-secondary text-xs py-1.5 px-3 flex-shrink-0"
        >
          <RotateCcw size={13} />
          <span>Reset to Tamil Nadu</span>
        </button>
      </div>

      {loading ? (
        <div
          className="w-full h-[420px] md:h-[520px] rounded-xl border border-slate-200 bg-slate-100 animate-pulse flex flex-col items-center justify-center gap-2 text-slate-400"
          aria-label="Loading map"
        >
          <MapPin size={28} />
          <span className="text-xs font-medium">
            {lang === 'ta' ? 'வரைபடம் ஏற்றப்படுகிறது…' : 'Loading map…'}
          </span>
        </div>
      ) : markers.length === 0 || !hasData ? (
        <div className="w-full h-[420px] md:h-[520px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center px-6 gap-2">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <MapPin size={22} />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            {lang === 'ta' ? 'இன்னும் நடவு தரவுகள் இல்லை' : 'No planting data available yet'}
          </p>
          <p className="text-xs text-slate-500 max-w-xs">
            {lang === 'ta'
              ? 'மரங்கள் நடப்பட்டவுடன் மாவட்ட வட்டங்கள் இங்கே தோன்றும்.'
              : 'District circles will appear here once trees are planted and recorded.'}
          </p>
        </div>
      ) : (
        <div className="relative w-full h-[420px] md:h-[520px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 z-0">
          {!tilesLoaded && (
            <div className="absolute inset-0 z-[500] bg-slate-100/90 animate-pulse flex flex-col items-center justify-center gap-2 text-slate-500 pointer-events-none">
              <MapPin size={26} className="text-emerald-700" />
              <span className="text-xs font-medium">
                {lang === 'ta' ? 'வரைபடம் ஏற்றப்படுகிறது…' : 'Loading map…'}
              </span>
            </div>
          )}

          <MapContainer
            bounds={TAMIL_NADU_BOUNDS}
            boundsOptions={{ padding: [16, 16] }}
            scrollWheelZoom={true}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              eventHandlers={{
                load: () => setTilesLoaded(true),
              }}
            />
            <MapController resetCount={resetCount} />

            {markers.map((d) => {
              const radius = calcRadius(d.countForRadius, maxTrees)
              const districtTitle = lang === 'ta' ? d.name_ta : d.name
              return (
                <CircleMarker
                  key={d.id}
                  center={d.coords}
                  radius={radius}
                  pathOptions={{
                    color: '#15803d',
                    weight: 1.5,
                    fillColor: '#16a34a',
                    fillOpacity: 0.6,
                  }}
                >
                  <Tooltip direction="top" offset={[0, -4]}>
                    <span className="font-medium text-xs">{districtTitle}</span>
                  </Tooltip>
                  <Popup>
                    <div className="text-xs space-y-1 min-w-[165px]">
                      <p className="font-bold text-sm text-slate-900">{districtTitle}</p>
                      <p className="text-slate-700">
                        {lang === 'ta' ? 'மொத்த நடப்பட்ட மரங்கள்' : 'Total trees planted'}:{' '}
                        <strong>{d.totalPlanted.toLocaleString('en-IN')}</strong>
                      </p>
                      <p className="text-emerald-700">
                        {lang === 'ta' ? 'நிறைவடைந்த மரங்கள்' : 'Completed trees'}:{' '}
                        <strong>{d.completedTrees.toLocaleString('en-IN')}</strong>
                      </p>
                      <p className="text-slate-600">
                        {lang === 'ta' ? 'உறிஞ்சப்பட்ட CO₂' : 'CO₂ absorbed'}:{' '}
                        <strong>{d.co2Kg.toLocaleString('en-IN')} kg/yr</strong>
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              )
            })}
          </MapContainer>
        </div>
      )}

      {/* Small Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600/70 border border-emerald-700" />
          <span>
            {lang === 'ta'
              ? 'வட்டத்தின் அளவு = நடப்பட்ட மரங்களின் எண்ணிக்கை'
              : 'Circle size = number of trees'}
          </span>
        </div>
        {hasData && (
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600/60 border border-emerald-700" />
              1+
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-3.5 h-3.5 rounded-full bg-emerald-600/60 border border-emerald-700" />
              {midTrees}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-5 h-5 rounded-full bg-emerald-600/60 border border-emerald-700" />
              {maxTrees}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
