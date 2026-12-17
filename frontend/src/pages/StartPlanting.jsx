import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { captureHighAccuracyGPS, reverseGeocodeNominatim } from '../utils/geo'
import {
  enqueuePendingUpload,
  getOfflineSavedMessage,
  getStorageErrorMessage,
  isNetworkOfflineError,
} from '../utils/offlineQueue'
import LocationMap from '../components/LocationMap'
import StartPlantingIntro from '../components/StartPlantingIntro'
import {
  MapPin, Loader, Sparkles, Activity, Sprout, CheckCircle2, Info,
  Camera, ImagePlus, X, Navigation
} from 'lucide-react'

const MONTHS = [
  { value: 1,  en: 'January',   ta: 'ஜனவரி' },
  { value: 2,  en: 'February',  ta: 'பிப்ரவரி' },
  { value: 3,  en: 'March',     ta: 'மார்ச்' },
  { value: 4,  en: 'April',     ta: 'ஏப்ரல்' },
  { value: 5,  en: 'May',       ta: 'மே' },
  { value: 6,  en: 'June',      ta: 'ஜூன்' },
  { value: 7,  en: 'July',      ta: 'ஜூலை' },
  { value: 8,  en: 'August',    ta: 'ஆகஸ்ட்' },
  { value: 9,  en: 'September', ta: 'செப்டம்பர்' },
  { value: 10, en: 'October',   ta: 'அக்டோபர்' },
  { value: 11, en: 'November',  ta: 'நவம்பர்' },
  { value: 12, en: 'December',  ta: 'டிசம்பர்' },
]

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024

export default function StartPlanting() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const location = useLocation()

  const [showIntro, setShowIntro] = useState(() => {
    if (!location.state?.fromApp) return false
    try {
      const last = Number(sessionStorage.getItem('gp_start_intro_ts') || 0)
      return !last || (Date.now() - last > 180000)
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (showIntro) {
      try { sessionStorage.setItem('gp_start_intro_ts', String(Date.now())) } catch {}
    }
  }, [showIntro])

  const cameraInputRef = useRef(null)
  const galleryInputRef = useRef(null)

  const [districts, setDistricts] = useState([])
  const [species, setSpecies] = useState([])
  const [recommended, setRecommended] = useState([])
  const [form, setForm] = useState({
    district_id: user?.district_id || '',
    species_id: '',
    month: new Date().getMonth() + 1,
    lat: '',
    lng: '',
  })
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [placeName, setPlaceName] = useState('')
  const [resolvingPlace, setResolvingPlace] = useState(false)
  const [locationStatus, setLocationStatus] = useState('idle')
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [prediction, setPrediction] = useState(null)
  const [predicting, setPredicting] = useState(false)

  useEffect(() => {
    axios.get(`${API}/auth/districts`).then(r => setDistricts(r.data)).catch(() => {})
    axios.get(`${API}/advisor/species`).then(r => setSpecies(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (form.district_id) {
      axios.get(`${API}/advisor/species/${form.district_id}`)
        .then(r => setRecommended(r.data.recommended_species || []))
        .catch(() => {})
    }
  }, [form.district_id])

  useEffect(() => {
    if (!form.district_id || !form.species_id || !form.month) {
      setPrediction(null)
      return
    }
    setPredicting(true)
    axios.post(`${API}/data-science/survival-predictor/predict`, {
      district_id: parseInt(form.district_id),
      species_id: parseInt(form.species_id),
      month: parseInt(form.month),
      lang,
    })
      .then(r => setPrediction(r.data))
      .catch(() => setPrediction(null))
      .finally(() => setPredicting(false))
  }, [form.district_id, form.species_id, form.month, lang])

  const captureLocation = async () => {
    setLocationStatus('loading')
    setPlaceName('')
    try {
      const coords = await captureHighAccuracyGPS()
      setForm(f => ({ ...f, lat: coords.lat, lng: coords.lng }))
      setGpsAccuracy(coords.accuracy)
      setLocationStatus('ok')
      toast.success(lang === 'ta' ? 'இருப்பிடம் பதிவு செய்யப்பட்டது' : 'Anchor GPS location captured')

      setResolvingPlace(true)
      const resolved = await reverseGeocodeNominatim(coords.lat, coords.lng)
      setPlaceName(resolved)
      setResolvingPlace(false)
    } catch (err) {
      setLocationStatus('error')
      setResolvingPlace(false)
      toast.error(err.message || 'Could not get location. Please enable GPS.')
    }
  }

  const handlePhotoSelected = (e) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    if (picked.type && !ALLOWED_TYPES.includes(picked.type)) {
      toast.error('Only JPG, PNG, or WebP photos are allowed.')
      return
    }
    if (picked.size > MAX_BYTES) {
      toast.error('Photo must be smaller than 10 MB.')
      return
    }
    setPhoto(picked)
    setPreview(URL.createObjectURL(picked))
  }

  const clearPhoto = () => {
    setPhoto(null)
    setPreview(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.district_id) return toast.error('Please select a district')
    if (!form.species_id) return toast.error('Please select a tree species')
    if (locationStatus !== 'ok' || form.lat === '' || form.lng === '') {
      return toast.error('Please capture your GPS anchor location first')
    }
    if (!photo) {
      return toast.error('Please take or upload your Day 1 planting photo')
    }

    setLoading(true)
    const capturedAt = new Date().toISOString()

    const saveOffline = async () => {
      try {
        await enqueuePendingUpload({
          type: 'new_planting',
          planting_id: null,
          user_id: user.id,
          district_id: parseInt(form.district_id, 10),
          day: 1,
          species: String(form.species_id),
          species_id: parseInt(form.species_id, 10),
          place_name: placeName || '',
          language: lang,
          photo,
          photo_name: photo.name,
          photo_type: photo.type,
          lat: parseFloat(form.lat),
          lng: parseFloat(form.lng),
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
      fd.append('user_id', String(user.id))
      fd.append('species_id', String(parseInt(form.species_id, 10)))
      fd.append('district_id', String(parseInt(form.district_id, 10)))
      fd.append('lat', String(parseFloat(form.lat)))
      fd.append('lng', String(parseFloat(form.lng)))
      fd.append('place_name', placeName || '')
      fd.append('language', lang)
      fd.append('captured_at', capturedAt)
      fd.append('photo', photo)

      const { data } = await axios.post(`${API}/plantings/start-with-photo`, fd)
      toast.success(data.message || 'Planting started & Day 1 photo verified!')
      navigate('/my-trees')
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await saveOffline()
      } else {
        toast.error(err.response?.data?.detail || 'Failed to start planting')
      }
    } finally {
      setLoading(false)
    }
  }

  const bandStyles = {
    high:   'bg-emerald-50 border-emerald-300 text-emerald-900',
    medium: 'bg-amber-50 border-amber-300 text-amber-900',
    low:    'bg-red-50 border-red-300 text-red-900',
  }
  const bandLabels = {
    high:   lang === 'ta' ? 'அதிக உயிர்வாழ்வு வாய்ப்பு' : 'High Survival Chance',
    medium: lang === 'ta' ? 'மிதமான உயிர்வாழ்வு வாய்ப்பு' : 'Medium Survival Chance',
    low:    lang === 'ta' ? 'குறைந்த உயிர்வாழ்வு வாய்ப்பு' : 'Low Survival Chance',
  }

  const canSubmit = !loading && locationStatus === 'ok' && Boolean(photo)

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {showIntro && <StartPlantingIntro lang={lang} onDone={() => setShowIntro(false)} />}
      <div className="card space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sprout size={18} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{t('plantTree')}</h1>
              <p className="text-xs text-slate-500">
                {lang === 'ta'
                  ? 'GPS இருப்பிடத்தையும் நாள் 1 புகைப்படத்தையும் ஒரே நேரத்தில் பதிவு செய்யவும்.'
                  : 'Capture your fixed GPS anchor location and Day 1 photo together.'}
              </p>
            </div>
          </div>
          <Link to="/nursery" className="text-xs text-emerald-700 hover:underline font-medium">
            {t('getSaplings')}
          </Link>
        </div>

        {recommended.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
              {lang === 'ta' ? 'உங்கள் மாவட்டத்திற்கு பரிந்துரைக்கப்பட்டவை' : 'Recommended for this district'}
            </p>
            <div className="flex flex-wrap gap-2">
              {recommended.slice(0, 5).map(sp => (
                <button
                  type="button"
                  key={sp.id}
                  onClick={() => setForm(f => ({ ...f, species_id: String(sp.id) }))}
                  className={`px-3 py-1.5 rounded-full text-xs border transition-colors
                    ${String(form.species_id) === String(sp.id)
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'}`}
                >
                  {lang === 'ta' ? sp.name_ta : sp.name_en} ({sp.co2_kg_per_year} kg CO₂/yr)
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('district')}</label>
            <select
              className="input"
              value={form.district_id}
              onChange={e => setForm(f => ({ ...f, district_id: e.target.value }))}
              required
            >
              <option value="">{t('selectDistrict')}</option>
              {districts.map(d => (
                <option key={d.id} value={d.id}>
                  {lang === 'ta' ? `${d.name_ta} (${d.name})` : `${d.name} (${d.name_ta})`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('selectSpecies')}</label>
            <select
              className="input"
              value={form.species_id}
              onChange={e => setForm(f => ({ ...f, species_id: e.target.value }))}
              required
            >
              <option value="">{t('selectSpecies')}</option>
              {species.map(sp => (
                <option key={sp.id} value={sp.id}>
                  {sp.name_en} ({sp.name_ta}) – {sp.co2_kg_per_year} kg CO₂/yr
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {lang === 'ta' ? 'நடும் மாதம்' : 'Planting Month'}
            </label>
            <select
              className="input"
              value={form.month}
              onChange={e => setForm(f => ({ ...f, month: parseInt(e.target.value) }))}
            >
              {MONTHS.map(m => (
                <option key={m.value} value={m.value}>
                  {lang === 'ta' ? m.ta : m.en}
                </option>
              ))}
            </select>
          </div>

          {predicting && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-500 flex items-center gap-2">
              <Loader size={16} className="animate-spin" /> Predicting 30-day survival…
            </div>
          )}

          {prediction && !predicting && (
            <div className={`p-4 rounded-xl border ${bandStyles[prediction.risk_band]}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity size={17} />
                  <span className="font-semibold text-sm">
                    {lang === 'ta' ? '30-நாள் உயிர்வாழ்வு கணிப்பு (ML)' : '30-Day Survival Predictor'}
                  </span>
                </div>
                <span className="text-2xl font-bold">{prediction.probability_pct}%</span>
              </div>
              <p className="text-xs font-medium mt-1">
                {bandLabels[prediction.risk_band]} ·{' '}
                {prediction.is_suitable_species ? 'Native district match' : 'Non-native to district'} ·{' '}
                {prediction.is_monsoon_month ? 'Monsoon window' : prediction.is_summer_month ? 'Dry summer' : 'Mild season'}
              </p>

              {prediction.gemini_suggestion && (
                <div className="mt-3 bg-white rounded-xl p-3 text-xs text-slate-800 border border-red-200">
                  <div className="flex items-center gap-1.5 font-semibold text-red-700 mb-1">
                    <Sparkles size={14} /> {lang === 'ta' ? 'Gemini AI பரிந்துரை' : 'Gemini AI Suggestion'}
                  </div>
                  <p>{prediction.gemini_suggestion}</p>
                </div>
              )}
            </div>
          )}

          {/* Step 1: Fixed Anchor GPS Location */}
          <div className="space-y-2.5">
            <label className="block text-sm font-medium text-slate-700">
              1. {lang === 'ta' ? 'நிரந்தர GPS இருப்பிடம் (கட்டாயம்)' : 'Fixed Anchor GPS Location (required)'}
            </label>
            <button
              type="button"
              onClick={captureLocation}
              className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed
                transition-colors text-sm font-medium
                ${locationStatus === 'ok'
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                  : locationStatus === 'error'
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-slate-300 text-slate-600 hover:border-emerald-500 hover:text-emerald-700'}`}
            >
              {locationStatus === 'loading' ? (
                <><Loader size={16} className="animate-spin" /> Capturing high-accuracy GPS…</>
              ) : locationStatus === 'ok' ? (
                <><CheckCircle2 size={16} /> Anchor GPS captured ({parseFloat(form.lat).toFixed(5)}, {parseFloat(form.lng).toFixed(5)})</>
              ) : (
                <><Navigation size={16} /> {t('captureLocation')}</>
              )}
            </button>

            {locationStatus === 'ok' && (
              <div className="space-y-2.5 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin size={15} className="text-emerald-700 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 break-words">
                        {resolvingPlace
                          ? 'Looking up place name…'
                          : placeName || 'Place name unavailable'}
                      </p>
                      <p className="text-slate-600 font-mono mt-0.5">
                        {parseFloat(form.lat).toFixed(6)}, {parseFloat(form.lng).toFixed(6)}
                        {gpsAccuracy ? ` (±${gpsAccuracy} m)` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-700 text-white flex-shrink-0">
                    Anchor Pin
                  </span>
                </div>
                <LocationMap
                  lat={form.lat}
                  lng={form.lng}
                  placeName={placeName}
                  heightClass="h-44"
                />
              </div>
            )}
          </div>

          {/* Step 2: Day 1 Photo in same step */}
          <div className="space-y-2.5">
            <label className="block text-sm font-medium text-slate-700">
              2. {lang === 'ta' ? 'நாள் 1 மரக்கன்று புகைப்படம் (கட்டாயம்)' : 'Day 1 Sapling Photo (required)'}
            </label>

            {preview ? (
              <div className="relative rounded-xl overflow-hidden border border-emerald-300 bg-slate-50">
                <img src={preview} alt="Day 1 sapling preview" className="w-full h-52 object-cover" />
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 text-slate-700 hover:text-red-600 shadow flex items-center justify-center"
                  title="Remove photo"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50/70 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  Take a clear Day 1 photo at the planting spot right now (saved as Checkpoint 1).
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="btn-primary py-2.5 px-4 text-xs"
                  >
                    <Camera size={15} /> Take Day 1 Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="btn-secondary py-2.5 px-4 text-xs"
                  >
                    <ImagePlus size={15} /> Choose Photo
                  </button>
                </div>
              </div>
            )}

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={handlePhotoSelected}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoSelected}
            />
          </div>

          <div className="flex items-start gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
            <Info size={16} className="text-emerald-700 flex-shrink-0 mt-0.5" />
            <span>
              {lang === 'ta'
                ? 'முதலில் அரசு நர்சரியில் இருந்து மரக்கன்று பெற்றுக்கொண்டு, பின்னர் இங்கே உங்கள் 30 நாள் நடவை தொடங்குங்கள்.'
                : 'Get your sapling first, then come back and start your 30 day planting here.'}{' '}
              <Link to="/nursery" className="text-emerald-700 underline font-medium">{t('getSaplings')}</Link>
            </span>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="btn-primary w-full"
          >
            {loading ? t('loading') : t('startPlanting')}
          </button>
          {(!locationStatus || locationStatus !== 'ok' || !photo) && (
            <p className="text-[11px] text-center text-slate-500">
              Capture both your high-accuracy GPS location and Day 1 photo to enable submission.
            </p>
          )}
        </form>
      </div>
    </div>
  )
}
