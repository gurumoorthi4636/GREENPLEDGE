import { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import ProgressTracker from '../components/ProgressTracker'
import LocationMap from '../components/LocationMap'
import { captureHighAccuracyGPS, reverseGeocodeNominatim, haversineMetres } from '../utils/geo'
import {
  enqueuePendingUpload,
  getOfflineSavedMessage,
  getStorageErrorMessage,
  isNetworkOfflineError,
} from '../utils/offlineQueue'
import { SkeletonCard } from '../components/Skeleton'
import {
  MapPin, Camera, Loader, CheckCircle2, AlertTriangle, Stethoscope, Lock,
  TrendingUp, Minus, TrendingDown, Clock, ShieldAlert, Sparkles, RefreshCw, Navigation,
  HeartHandshake, Award
} from 'lucide-react'

function GrowthHealthBadge({ status, lang }) {
  const styles = {
    healthy:       'bg-emerald-50 text-emerald-700 border-emerald-200',
    minor_issue:   'bg-amber-50 text-amber-800 border-amber-200',
    serious_issue: 'bg-red-50 text-red-700 border-red-200',
    unavailable:   'bg-slate-100 text-slate-600 border-slate-200',
    pending:       'bg-slate-100 text-slate-600 border-slate-200',
  }
  const labels = {
    en: {
      healthy:       'Healthy',
      minor_issue:   'Minor Issue',
      serious_issue: 'Serious Issue',
      unavailable:   'Unavailable',
      pending:       'Pending',
    },
    ta: {
      healthy:       'ஆரோக்கியம்',
      minor_issue:   'சிறிய பிரச்சினை',
      serious_issue: 'தீவிர பிரச்சினை',
      unavailable:   'கிடைக்கவில்லை',
      pending:       'நிலுவையில்',
    },
  }
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${styles[status] || styles.unavailable}`}>
      {labels[lang]?.[status] || status}
    </span>
  )
}

function TrendBadge({ trend, lang }) {
  const cfg = {
    improved: {
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: TrendingUp,
      en: 'Improved',
      ta: 'மேம்பட்டுள்ளது',
    },
    same: {
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: Minus,
      en: 'Same / Stable',
      ta: 'சீரான நிலை',
    },
    declined: {
      cls: 'bg-red-50 text-red-700 border-red-200',
      icon: TrendingDown,
      en: 'Declined',
      ta: 'குறைந்துள்ளது',
    },
  }[trend] || {
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Minus,
    en: trend,
    ta: trend,
  }
  const Icon = cfg.icon
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${cfg.cls}`}>
      <Icon size={14} />
      {lang === 'ta' ? cfg.ta : cfg.en}
    </span>
  )
}

export default function CheckpointUpload() {
  const { plantingId } = useParams()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const [planting, setPlanting] = useState(null)
  const [day, setDay] = useState(1)
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState(null)
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [placeName, setPlaceName] = useState('')
  const [resolvingPlace, setResolvingPlace] = useState(false)
  const [locationOk, setLocationOk] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fetchingGPS, setFetchingGPS] = useState(false)

  const [growth, setGrowth] = useState(null)
  const [loadingGrowth, setLoadingGrowth] = useState(true)
  const [refreshingGrowth, setRefreshingGrowth] = useState(false)

  useEffect(() => {
    axios.get(`${API}/plantings/${plantingId}`)
      .then(r => {
        setPlanting(r.data)
        const p = r.data.progress
        const requestedDay = parseInt(searchParams.get('day') || '', 10)
        if ([1, 15, 30].includes(requestedDay) && !p[`day${requestedDay}`]) {
          setDay(requestedDay)
        } else if (!p.day1) setDay(1)
        else if (!p.day15) setDay(15)
        else if (!p.day30) setDay(30)
      })
      .catch(() => toast.error('Could not load planting'))
  }, [plantingId, searchParams])

  // Always require fresh GPS and photo selection when switching checkpoint day
  const selectDay = (d) => {
    setDay(d)
    setPhoto(null)
    setPreview(null)
    setLat('')
    setLng('')
    setGpsAccuracy(null)
    setPlaceName('')
    setLocationOk(false)
  }

  const loadGrowthAnalysis = () => {
    setLoadingGrowth(true)
    axios.get(`${API}/growth-analysis/${plantingId}`, { params: { lang } })
      .then(r => setGrowth(r.data))
      .catch(() => setGrowth(null))
      .finally(() => setLoadingGrowth(false))
  }

  useEffect(() => {
    loadGrowthAnalysis()
  }, [plantingId, lang])

  const handleRefreshGrowth = async () => {
    setRefreshingGrowth(true)
    try {
      const { data } = await axios.post(`${API}/growth-analysis/${plantingId}/refresh`, null, {
        params: { lang },
      })
      setGrowth(data)
    } catch {
      // Keep UI graceful
    } finally {
      setRefreshingGrowth(false)
    }
  }

  const handlePhotoChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return toast.error('Photo must be under 10 MB')
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
  }

  const captureGPS = async () => {
    setFetchingGPS(true)
    setPlaceName('')
    try {
      const coords = await captureHighAccuracyGPS()
      setLat(coords.lat)
      setLng(coords.lng)
      setGpsAccuracy(coords.accuracy)
      setLocationOk(true)
      toast.success('Fresh GPS location captured')
      setResolvingPlace(true)
      const resolved = await reverseGeocodeNominatim(coords.lat, coords.lng)
      setPlaceName(resolved)
      setResolvingPlace(false)
    } catch (err) {
      setLocationOk(false)
      setResolvingPlace(false)
      toast.error(err.message || 'GPS failed – please enable location')
    } finally {
      setFetchingGPS(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!photo) return toast.error('Please select a photo')
    if (!locationOk || lat === '' || lng === '') {
      return toast.error('Fresh GPS location is required for every upload')
    }
    setLoading(true)
    const capturedAt = new Date().toISOString()

    const saveOffline = async () => {
      try {
        await enqueuePendingUpload({
          type: 'checkpoint',
          planting_id: parseInt(plantingId, 10),
          user_id: user.id,
          day,
          species: planting?.species_name || '',
          place_name: placeName || '',
          language: lang,
          photo,
          photo_name: photo.name,
          photo_type: photo.type,
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          captured_at: capturedAt,
        })
        toast.success(getOfflineSavedMessage(lang))
        navigate('/my-trees')
      } catch (storageErr) {
        toast.error(getStorageErrorMessage(storageErr, lang))
      }
    }

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await saveOffline()
        return
      }

      const fd = new FormData()
      fd.append('day', String(day))
      fd.append('lat', String(lat))
      fd.append('lng', String(lng))
      fd.append('user_id', String(user.id))
      fd.append('uploaded_by', String(user.id))
      fd.append('place_name', placeName || '')
      fd.append('language', lang)
      fd.append('captured_at', capturedAt)
      fd.append('photo', photo)
      const { data } = await axios.post(`${API}/plantings/${plantingId}/checkpoint`, fd)
      if (data.location_ok) {
        toast.success(data.message)
      } else {
        toast.error(data.verification_message || data.message, { duration: 6000 })
      }
      navigate('/my-trees')
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await saveOffline()
      } else {
        toast.error(err.response?.data?.detail || 'Upload failed')
      }
    } finally {
      setLoading(false)
    }
  }

  if (!planting) return <div className="max-w-2xl mx-auto"><SkeletonCard rows={5} /></div>

  const alreadyDone = planting.progress[`day${day}`]
  const existingCheckpoint = (planting.checkpoints || []).find(c => c.day === day)
  const isLocked = day !== 1 && (planting.days_elapsed ?? 0) < day
  const unlockDate = new Date(new Date(planting.planted_at).getTime() + day * 86400000)
  const distanceFromAnchor =
    locationOk && lat !== '' && lng !== ''
      ? Math.round(haversineMetres(planting.lat, planting.lng, parseFloat(lat), parseFloat(lng)))
      : null
  const within50m = distanceFromAnchor !== null ? distanceFromAnchor <= 50 : null

  const reloadPlanting = () => {
    axios.get(`${API}/plantings/${plantingId}`)
      .then(r => setPlanting(r.data))
      .catch(() => {})
  }

  const handleOpenAdoption = async () => {
    try {
      const { data } = await axios.post(`${API}/adoptions/open`, {
        planting_id: planting.id,
        owner_id: user.id,
      })
      toast.success(data.message)
      reloadPlanting()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not open for adoption')
    }
  }

  const handleCancelAdoption = async () => {
    if (!planting.adoption_id) return
    try {
      const { data } = await axios.post(`${API}/adoptions/${planting.adoption_id}/cancel`, {
        owner_id: user.id,
      })
      toast.success(data.message)
      reloadPlanting()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not cancel adoption')
    }
  }

  const isOwner = user?.id === planting.user_id

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Checkpoint Upload Card */}
      <div className="card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {planting.planting_number ? `Planting ${planting.planting_number}` : `Planting #${planting.id}`} · Checkpoint Upload
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {lang === 'ta' ? planting.species_name_ta : planting.species_name} · {planting.district_name}
            </p>
            {(planting.owner_name || planting.adopter_name) && (
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                <span>
                  {lang === 'ta' ? 'உரிமையாளர்' : 'Owner'}: <strong className="text-slate-700">{planting.owner_name}</strong>
                </span>
                {planting.adopter_name && (
                  <span>
                    · {lang === 'ta' ? 'தத்தெடுத்தவர்' : 'Adopter'}: <strong className="text-emerald-700">{planting.adopter_name}</strong>
                  </span>
                )}
                {planting.tree_guardian_earned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-semibold">
                    <Award size={11} /> {lang === 'ta' ? 'மரக் காவலர்' : 'Tree Guardian'}
                  </span>
                )}
              </p>
            )}
            {planting.place_name && (
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <MapPin size={12} className="text-emerald-700" />
                <span>Anchor: {planting.place_name}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {isOwner && planting.status === 'active' && planting.adoption_status !== 'adopted' && (
              planting.adoption_status === 'open' ? (
                <button
                  type="button"
                  onClick={handleCancelAdoption}
                  className="btn-secondary py-2 px-3 text-xs text-red-700 border-red-200 hover:bg-red-50"
                >
                  <HeartHandshake size={14} />
                  {lang === 'ta' ? 'தத்தெடுப்பை ரத்து செய்' : 'Cancel Adoption'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenAdoption}
                  className="btn-secondary py-2 px-3 text-xs"
                >
                  <HeartHandshake size={14} className="text-emerald-700" />
                  {lang === 'ta' ? 'தத்தெடுக்க திறந்துவை' : 'Open for Adoption'}
                </button>
              )
            )}
            <Link
              to={`/plant-doctor?plantingId=${plantingId}`}
              className="btn-secondary py-2 px-3.5 text-xs"
            >
              <Stethoscope size={15} className="text-emerald-700" />
              <span>{t('plantDoctor')}</span>
            </Link>
          </div>
        </div>

        <ProgressTracker progress={planting.progress} />

        <div className="flex gap-2">
          {[1, 15, 30].map(d => {
            const done = planting.progress[`day${d}`]
            const locked = !done && d !== 1 && (planting.days_elapsed ?? 0) < d
            return (
              <button key={d}
                type="button"
                onClick={() => selectDay(d)}
                disabled={done}
                className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-1
                  ${day === d
                    ? 'bg-emerald-700 text-white'
                    : done
                      ? 'bg-emerald-50 text-emerald-700 cursor-not-allowed'
                      : locked
                        ? 'bg-slate-100 text-slate-400 hover:bg-slate-200/70'
                        : 'bg-slate-100 text-slate-600 hover:bg-emerald-50'}`}>
                <span>Day {d}</span>
                {done && <CheckCircle2 size={14} />}
                {locked && <Lock size={13} />}
              </button>
            )
          })}
        </div>

        {alreadyDone ? (
          <div className={`p-4 rounded-xl border text-sm space-y-2 ${
            existingCheckpoint && !existingCheckpoint.location_ok
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Day {day} checkpoint is already uploaded.</span>
              {existingCheckpoint && (
                <span className={existingCheckpoint.location_ok ? 'badge-completed' : 'badge-flagged'}>
                  {existingCheckpoint.location_ok ? 'Location verified' : 'Location mismatch'}
                </span>
              )}
            </div>
            {existingCheckpoint && !existingCheckpoint.location_ok && (
              <p className="text-xs">
                This photo was taken {Math.round(existingCheckpoint.distance_metres ?? 0)} metres away from your planted tree.
              </p>
            )}
          </div>
        ) : isLocked ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-sm text-slate-600 space-y-1">
            <Lock size={20} className="mx-auto text-slate-400 mb-1" />
            <p className="font-semibold text-slate-800">Day {day} checkpoint is locked</p>
            <p className="text-xs">
              Unlocks on {unlockDate.toLocaleDateString()} ({Math.max(1, day - (planting.days_elapsed ?? 0))} day(s) remaining).
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Photo of your tree (Day {day})
              </label>
              <label className="block w-full cursor-pointer">
                <div className={`w-full h-48 rounded-xl border border-dashed flex items-center justify-center overflow-hidden
                  ${preview ? 'border-emerald-400' : 'border-slate-300 hover:border-emerald-500'}`}>
                  {preview ? (
                    <img src={preview} alt="preview" className="h-full w-full object-cover" />
                  ) : (
                    <div className="text-center text-slate-400">
                      <Camera size={32} className="mx-auto mb-2" />
                      <p className="text-sm">Tap to take photo or choose from gallery</p>
                    </div>
                  )}
                </div>
                <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
                       className="hidden" onChange={handlePhotoChange} />
              </label>
            </div>

            <div className="space-y-2.5">
              <button type="button" onClick={captureGPS}
                className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed
                  text-sm font-medium transition-colors
                  ${locationOk
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 text-slate-600 hover:border-emerald-500'}`}>
                {fetchingGPS
                  ? <><Loader size={16} className="animate-spin"/> Capturing fresh high-accuracy GPS…</>
                  : locationOk
                    ? <><CheckCircle2 size={16}/> Fresh GPS captured ({parseFloat(lat).toFixed(5)}, {parseFloat(lng).toFixed(5)})</>
                    : <><Navigation size={16}/> Capture Fresh GPS Location (required)</>}
              </button>

              {locationOk && (
                <div className={`p-3 rounded-xl border space-y-2.5 text-xs ${
                  within50m ? 'bg-emerald-50/60 border-emerald-200' : 'bg-red-50/70 border-red-200'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {resolvingPlace ? 'Looking up place name…' : placeName || 'Place name unavailable'}
                      </p>
                      <p className="text-slate-600 font-mono">
                        {parseFloat(lat).toFixed(6)}, {parseFloat(lng).toFixed(6)}
                        {gpsAccuracy ? ` (±${gpsAccuracy} m)` : ''}
                      </p>
                    </div>
                    {within50m ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                        <CheckCircle2 size={12} /> Location verified ({distanceFromAnchor} m)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-semibold">
                        <AlertTriangle size={12} /> Location mismatch
                      </span>
                    )}
                  </div>

                  {!within50m && (
                    <p className="text-red-700 font-medium">
                      This photo was taken {distanceFromAnchor} metres away from your planted tree.
                    </p>
                  )}

                  <LocationMap
                    lat={planting.lat}
                    lng={planting.lng}
                    placeName={planting.place_name}
                    compareLat={lat}
                    compareLng={lng}
                    compareOk={Boolean(within50m)}
                    compareLabel={`Day ${day} Photo GPS`}
                    heightClass="h-44"
                  />
                </div>
              )}
            </div>

            {day !== 1 && (
              <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
                <span>Your Day {day} photo must be taken within 50 metres of your original planting anchor location.</span>
              </div>
            )}

            <button type="submit" disabled={loading || !photo || !locationOk}
              className="btn-primary w-full">
              {loading ? t('loading') : `Upload Day ${day} Photo`}
            </button>
          </form>
        )}
      </div>

      {/* Growth Analysis Section (Day 1 to Day 30) */}
      <div className="card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp size={19} className="text-emerald-700" />
              {t('growthAnalysis')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'ta'
                ? 'நாள் 1 முதல் நாள் 30 வரையிலான கன்று வளர்ச்சி கண்காணிப்பு'
                : 'Day 1 to Day 30 sapling health & growth score progression'}
            </p>
          </div>

          {growth?.timeline?.some(item => item.status === 'unavailable') && (
            <button
              type="button"
              onClick={handleRefreshGrowth}
              disabled={refreshingGrowth}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <RefreshCw size={13} className={refreshingGrowth ? 'animate-spin' : ''} />
              <span>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry Analysis'}</span>
            </button>
          )}
        </div>

        {loadingGrowth ? (
          <SkeletonCard rows={4} />
        ) : !growth ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600 text-center">
            {lang === 'ta' ? 'தற்போது கிடைக்கவில்லை' : 'Not available right now'}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Multi-checkpoint AI Comparison Summary */}
            {growth.comparison?.eligible ? (
              growth.comparison.available ? (
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-emerald-700" />
                      {lang === 'ta' ? 'ஒப்பீட்டு வளர்ச்சி பகுப்பாய்வு' : 'AI Growth Comparison'}
                    </span>
                    <TrendBadge trend={growth.comparison.trend} lang={lang} />
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {growth.comparison.explanation}
                  </p>
                  {growth.comparison.care_tip && (
                    <div className="text-xs text-emerald-900 bg-white/90 border border-emerald-200/80 rounded-lg px-3 py-2">
                      <strong className="font-semibold">
                        {lang === 'ta' ? 'பராமரிப்பு குறிப்பு: ' : 'Practical care tip: '}
                      </strong>
                      {growth.comparison.care_tip}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">
                    {lang === 'ta' ? 'ஒப்பீட்டு பகுப்பாய்வு: ' : 'AI Comparison: '}
                  </span>
                  {growth.comparison.message}
                </div>
              )
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                {growth.comparison?.message}
              </div>
            )}

            {/* Day 1 / Day 15 / Day 30 Timeline */}
            <div className="space-y-3">
              {growth.timeline.map(item => (
                <div
                  key={item.day}
                  className={`p-3.5 rounded-xl border flex items-start gap-3.5 ${
                    item.status === 'pending'
                      ? 'bg-slate-50/70 border-dashed border-slate-200'
                      : 'bg-white border-slate-200/80'
                  }`}
                >
                  {/* Thumbnail or Pending Icon */}
                  {item.uploaded && item.photo_url ? (
                    <img
                      src={`${API}${item.photo_url}`}
                      alt={`Day ${item.day}`}
                      className="w-16 h-16 rounded-xl object-cover flex-shrink-0 border border-slate-200 bg-slate-100"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center flex-shrink-0 text-slate-400">
                      <Clock size={18} />
                      <span className="text-[10px] font-medium mt-0.5">
                        {lang === 'ta' ? `நாள் ${item.day}` : `Day ${item.day}`}
                      </span>
                    </div>
                  )}

                  {/* Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {lang === 'ta' ? `நாள் ${item.day}` : `Day ${item.day}`}
                        </span>
                        <GrowthHealthBadge status={item.status === 'pending' ? 'pending' : item.health_status} lang={lang} />
                      </div>
                      {item.growth_score !== null && item.growth_score !== undefined && (
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full tabular-nums">
                          {lang === 'ta' ? `மதிப்பெண்: ${item.growth_score}/100` : `Score: ${item.growth_score}/100`}
                        </span>
                      )}
                    </div>

                    {item.status === 'pending' ? (
                      <p className="text-xs text-slate-500 mt-1.5">{item.pending_note}</p>
                    ) : (
                      <>
                        {item.condition && (
                          <p className="text-xs font-medium text-slate-700 mt-1">{item.condition}</p>
                        )}
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.observation}</p>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Growth Score Line Chart */}
            {growth.chart_data?.length > 0 && (
              <div className="pt-2">
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">
                  {lang === 'ta' ? 'வளர்ச்சி மதிப்பெண் வரைபடம் (0–100)' : 'Growth Score Trend (0–100)'}
                </h3>
                <div className="h-44 w-full bg-slate-50/70 border border-slate-200/70 rounded-xl p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={growth.chart_data} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(val) => [`${val}/100`, lang === 'ta' ? 'வளர்ச்சி மதிப்பெண்' : 'Growth Score']}
                      />
                      <Line
                        type="monotone"
                        dataKey="growth_score"
                        stroke="#047857"
                        strokeWidth={2.5}
                        dot={{ r: 5, fill: '#047857', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Disclaimer */}
            <div className="flex items-start gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
              <ShieldAlert size={15} className="flex-shrink-0 mt-0.5 text-slate-400" />
              <span>{growth.disclaimer}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
