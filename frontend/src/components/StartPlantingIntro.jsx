import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import skyBgUrl from '../assets/intro/sky-bg.webp'
import grassFieldUrl from '../assets/intro/grass-field.webp'
import soilPatchUrl from '../assets/intro/soil-patch.webp'
import plantDay1Url from '../assets/intro/plant-day1.webp'
import plantDay15Url from '../assets/intro/plant-day15.webp'
import plantDay30Url from '../assets/intro/plant-day30.webp'

const INTRO_ASSETS = [
  skyBgUrl,
  grassFieldUrl,
  soilPatchUrl,
  plantDay1Url,
  plantDay15Url,
  plantDay30Url,
]

function preloadIntroImages(urls) {
  return Promise.all(
    urls.map(
      (src) =>
        new Promise((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve(src)
          img.onerror = () => reject(new Error(`Failed to load ${src}`))
          img.src = src
        }),
    ),
  )
}

function SvgFallbackScene({ phase }) {
  const grassBlades = Array.from({ length: 24 }, (_, idx) => ({
    left: `${idx * 4.3}%`,
    height: 38 + (idx % 4) * 14,
    delay: `${(idx % 5) * 0.35}s`,
  }))

  return (
    <div className="relative w-full flex-1 flex items-end justify-center pb-14 sm:pb-16">
      <svg viewBox="0 0 360 280" className="w-72 sm:w-96 h-auto overflow-visible z-10" aria-hidden="true">
        <ellipse cx="180" cy="248" rx="68" ry="14" fill="#6b4423" opacity="0.88" />
        <ellipse cx="180" cy="244" rx="52" ry="9" fill="#85562e" opacity="0.9" />

        <g
          style={{
            animation: 'gpPersonPlant 2.7s ease-in-out forwards',
            transformOrigin: '130px 210px',
          }}
        >
          <path d="M116 244 L124 198 L138 244" stroke="#1e3a2f" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M126 198 Q144 166 164 176" stroke="#15803d" strokeWidth="22" strokeLinecap="round" fill="none" />
          <circle cx="170" cy="154" r="14" fill="#f3c6a5" />
          <path d="M156 150 Q170 134 184 150" fill="#1f2937" />
          <path d="M156 176 L176 218" stroke="#f3c6a5" strokeWidth="8" strokeLinecap="round" />
        </g>

        <ellipse
          cx="180"
          cy="240"
          rx="5"
          ry="7"
          fill="#92400e"
          className="transition-opacity duration-500"
          style={{
            animation: 'gpSeedDrop 2.4s ease-out forwards',
            opacity: phase === 'planting' ? 1 : 0,
          }}
        />

        <g
          className="transition-all duration-700"
          style={{
            opacity: phase === 'day1' ? 1 : 0,
            transform: phase === 'day1' ? 'scale(1)' : 'scale(0.5)',
            transformOrigin: '180px 244px',
          }}
        >
          <path d="M180 244 Q179 224 180 212" stroke="#15803d" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M180 216 Q164 206 162 216 Q172 224 180 216 Z" fill="#22c55e" />
          <path d="M180 214 Q196 204 198 214 Q188 222 180 214 Z" fill="#16a34a" />
        </g>

        <g
          className="transition-all duration-700"
          style={{
            opacity: phase === 'day15' ? 1 : 0,
            transform: phase === 'day15' ? 'scale(1)' : 'scale(0.65)',
            transformOrigin: '180px 244px',
          }}
        >
          <path d="M180 244 Q177 195 180 156" stroke="#15803d" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M180 210 Q148 192 142 208 Q160 222 180 210 Z" fill="#22c55e" />
          <path d="M180 198 Q212 180 218 196 Q200 210 180 198 Z" fill="#16a34a" />
          <path d="M180 176 Q152 158 148 172 Q164 184 180 176 Z" fill="#4ade80" />
          <path d="M180 166 Q206 150 210 164 Q194 176 180 166 Z" fill="#22c55e" />
          <circle cx="180" cy="150" r="14" fill="#16a34a" />
        </g>

        <g
          className="transition-all duration-700"
          style={{
            opacity: phase === 'day30' ? 1 : 0,
            transform: phase === 'day30' ? 'scale(1)' : 'scale(0.75)',
            transformOrigin: '180px 244px',
          }}
        >
          <path d="M174 244 L177 148 L183 148 L186 244 Z" fill="#78350f" />
          <path d="M180 176 L148 144" stroke="#78350f" strokeWidth="6" strokeLinecap="round" />
          <path d="M180 166 L212 138" stroke="#78350f" strokeWidth="6" strokeLinecap="round" />
          <circle cx="148" cy="132" r="32" fill="#16a34a" />
          <circle cx="212" cy="128" r="32" fill="#15803d" />
          <circle cx="180" cy="106" r="42" fill="#22c55e" />
          <circle cx="164" cy="116" r="24" fill="#4ade80" opacity="0.65" />
        </g>
      </svg>

      <div className="absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-[#15803d] to-[#22c55e]/90 pointer-events-none">
        {grassBlades.map((g, i) => (
          <div
            key={i}
            className="gp-grass-sway absolute bottom-6 w-2 rounded-t-full bg-[#16a34a]"
            style={{
              left: g.left,
              height: `${g.height}px`,
              animationDelay: g.delay,
            }}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * Full-screen ~8.2s Start Planting photo-layered intro animation with SVG fallback.
 * Plays only when navigated to from inside the app and at most once every 3 minutes.
 */
export default function StartPlantingIntro({ lang = 'en', onDone }) {
  const [mode, setMode] = useState('loading') // 'loading' | 'photo' | 'svg'
  const [phase, setPhase] = useState('planting') // 'planting' | 'day1' | 'day15' | 'day30'

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  useEffect(() => {
    let active = true
    const safetyTimer = setTimeout(() => {
      if (active) setMode((prev) => (prev === 'loading' ? 'svg' : prev))
    }, 3000)

    preloadIntroImages(INTRO_ASSETS)
      .then(() => {
        if (active) setMode('photo')
      })
      .catch(() => {
        if (active) setMode('svg')
      })
      .finally(() => clearTimeout(safetyTimer))

    return () => {
      active = false
      clearTimeout(safetyTimer)
    }
  }, [])

  useEffect(() => {
    if (mode === 'loading') return undefined
    const t1 = setTimeout(() => setPhase('day1'), 2100)
    const t2 = setTimeout(() => setPhase('day15'), 4000)
    const t3 = setTimeout(() => setPhase('day30'), 6000)
    const t4 = setTimeout(() => onDone?.(), 8200)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
      clearTimeout(t4)
    }
  }, [mode, onDone])

  const label =
    phase === 'day1'
      ? (lang === 'ta' ? 'நாள் 1 · சிறு முளை' : 'Day 1 · Tiny Sprout')
      : phase === 'day15'
        ? (lang === 'ta' ? 'நாள் 15 · வளரும் செடி' : 'Day 15 · Medium Plant')
        : phase === 'day30'
          ? (lang === 'ta' ? 'நாள் 30 · இளம் மரம்' : 'Day 30 · Small Tree')
          : (lang === 'ta' ? 'மண்ணில் விதை நடப்படுகிறது…' : 'Planting a native seed…')

  const handleImgError = () => setMode('svg')

  const overlay = (
    <div
      className="fixed inset-0 w-screen h-screen flex flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#d8eef8] via-[#eaf6ee] to-[#d6efdc]"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        minHeight: '100dvh',
        zIndex: 99999,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Start Planting Introduction"
    >
      {/* Photo-realistic background scene */}
      {mode === 'photo' && (
        <div className="pointer-events-none absolute inset-0 w-full h-full overflow-hidden" aria-hidden="true">
          {/* Sky photo full screen */}
          <img
            src={skyBgUrl}
            alt=""
            onError={handleImgError}
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Soft low-opacity clouds & morning sunlight */}
          <div
            className="absolute -top-16 right-[-8%] w-72 h-72 sm:w-[28rem] sm:h-[28rem] rounded-full opacity-45 blur-2xl"
            style={{
              background: 'radial-gradient(circle, rgba(255,248,214,0.85) 0%, rgba(255,248,214,0) 70%)',
            }}
          />
          <div
            className="absolute top-[10%] left-[6%] w-44 sm:w-64 h-16 sm:h-20 rounded-full bg-white/40 blur-2xl"
          />
          <div
            className="absolute top-[17%] right-[16%] w-52 sm:w-72 h-16 sm:h-24 rounded-full bg-white/35 blur-2xl"
          />

          {/* Real grass field covering the bottom section edge-to-edge with gentle breeze */}
          <div
            className="absolute bottom-0 inset-x-0 h-[44vh] sm:h-[46vh] overflow-hidden"
            style={{
              WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.88) 16%, #000 32%)',
              maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.88) 16%, #000 32%)',
            }}
          >
            <img
              src={grassFieldUrl}
              alt=""
              onError={handleImgError}
              className="gp-photo-grass-sway w-full h-full object-cover object-bottom"
            />
          </div>
        </div>
      )}

      {/* Top-right Skip Button pinned above everything */}
      <button
        type="button"
        onClick={onDone}
        className="absolute top-4 right-4 sm:top-6 sm:right-6 z-40 px-4 py-1.5 rounded-full bg-white/95 hover:bg-white text-[#111111] border border-emerald-200 shadow-sm text-xs font-medium transition-colors"
      >
        {lang === 'ta' ? 'தவிர்' : 'Skip'}
      </button>

      {/* Stage Label */}
      <div className="relative z-40 text-center px-4 pt-16 sm:pt-14">
        <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-white/90 backdrop-blur border border-emerald-200 text-[#14532D] text-sm sm:text-base font-semibold shadow-sm transition-all duration-500">
          {label}
        </span>
      </div>

      {/* Main Stage Composition */}
      {mode === 'svg' ? (
        <SvgFallbackScene phase={phase} />
      ) : mode === 'photo' ? (
        <>
          <div className="relative z-10 w-full flex-1 flex items-end justify-center pb-[7vh] sm:pb-[8vh] pointer-events-none">
            <div className="relative w-72 sm:w-96 h-[48vh] sm:h-[52vh] flex items-end justify-center">
              {/* Soft ground shadow tucked beneath soil mound */}
              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-48 sm:w-60 h-6 rounded-full bg-[#0e2611]/50 blur-md z-0" />

              {/* Seed dropping cleanly into center of soil */}
              {phase === 'planting' && (
                <div
                  className="absolute bottom-12 sm:bottom-14 left-1/2 z-20 w-3.5 h-5 rounded-full shadow-md"
                  style={{
                    background: 'radial-gradient(circle at 35% 30%, #a16207, #451a03)',
                    animation: 'gpPhotoSeedDrop 2.0s ease-in forwards',
                  }}
                />
              )}

              {/* Day 1: Tiny real sprout growing from soil */}
              <div
                className="absolute bottom-12 sm:bottom-14 left-1/2 w-24 sm:w-28 z-20 transition-all duration-1000 ease-out"
                style={{
                  opacity: phase === 'day1' ? 1 : 0,
                  transform: phase === 'day1'
                    ? 'translateX(-50%) scale(1)'
                    : 'translateX(-50%) scale(0.35)',
                  transformOrigin: 'bottom center',
                }}
              >
                <img
                  src={plantDay1Url}
                  alt=""
                  onError={handleImgError}
                  className="gp-plant-sway w-full h-auto object-contain"
                  style={{ filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.2))' }}
                />
              </div>

              {/* Day 15: Medium real young plant */}
              <div
                className="absolute bottom-12 sm:bottom-14 left-1/2 w-44 sm:w-56 z-20 transition-all duration-1000 ease-out"
                style={{
                  opacity: phase === 'day15' ? 1 : 0,
                  transform: phase === 'day15'
                    ? 'translateX(-50%) scale(1)'
                    : 'translateX(-50%) scale(0.7)',
                  transformOrigin: 'bottom center',
                }}
              >
                <img
                  src={plantDay15Url}
                  alt=""
                  onError={handleImgError}
                  className="gp-plant-sway w-full h-auto object-contain"
                  style={{ filter: 'drop-shadow(0 8px 12px rgba(0,0,0,0.22))' }}
                />
              </div>

              {/* Day 30: Small real healthy tree */}
              <div
                className="absolute bottom-12 sm:bottom-14 left-1/2 w-56 sm:w-72 z-20 transition-all duration-1000 ease-out"
                style={{
                  opacity: phase === 'day30' ? 1 : 0,
                  transform: phase === 'day30'
                    ? 'translateX(-50%) scale(1)'
                    : 'translateX(-50%) scale(0.8)',
                  transformOrigin: 'bottom center',
                }}
              >
                <img
                  src={plantDay30Url}
                  alt=""
                  onError={handleImgError}
                  className="gp-plant-sway w-full h-auto object-contain"
                  style={{ filter: 'drop-shadow(0 10px 14px rgba(0,0,0,0.24))' }}
                />
              </div>

              {/* Soil patch mound with radial-masked soft edges blending into grass */}
              <img
                src={soilPatchUrl}
                alt=""
                onError={handleImgError}
                className="relative z-10 w-56 sm:w-72 h-auto object-contain"
                style={{
                  WebkitMaskImage:
                    'radial-gradient(ellipse 52% 46% at 50% 54%, #000 45%, rgba(0,0,0,0.68) 68%, transparent 94%)',
                  maskImage:
                    'radial-gradient(ellipse 52% 46% at 50% 54%, #000 45%, rgba(0,0,0,0.68) 68%, transparent 94%)',
                }}
              />
            </div>
          </div>

          {/* Foreground grass strip sitting in front of the soil's lower half */}
          <div
            className="pointer-events-none absolute bottom-0 inset-x-0 h-[15vh] sm:h-[18vh] z-30 overflow-hidden"
            aria-hidden="true"
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 30%, rgba(0,0,0,0.9) 58%, #000 80%)',
              maskImage:
                'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 30%, rgba(0,0,0,0.9) 58%, #000 80%)',
            }}
          >
            <img
              src={grassFieldUrl}
              alt=""
              onError={handleImgError}
              className="gp-photo-grass-sway w-full h-full object-cover object-bottom"
            />
          </div>
        </>
      ) : (
        <div className="relative z-10 flex-1" />
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay
}
