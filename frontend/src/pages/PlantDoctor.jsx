import { useState, useEffect, useRef, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import {
  Stethoscope, Camera, ImagePlus, Loader, CheckCircle2, AlertTriangle,
  AlertOctagon, HelpCircle, ShieldAlert, ArrowLeft, History, Sparkles, X, Leaf
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const MAX_BYTES = 5 * 1024 * 1024

function HealthBadge({ status, lang }) {
  const styles = {
    healthy:       'bg-emerald-50 text-emerald-700 border-emerald-200',
    minor_issue:   'bg-amber-50 text-amber-800 border-amber-200',
    serious_issue: 'bg-red-50 text-red-700 border-red-200',
    unclear:       'bg-slate-100 text-slate-700 border-slate-200',
  }
  const labels = {
    en: {
      healthy:       'Healthy',
      minor_issue:   'Minor Issue',
      serious_issue: 'Serious Issue',
      unclear:       'Retake Needed',
    },
    ta: {
      healthy:       'ஆரோக்கியமானது',
      minor_issue:   'சிறிய பிரச்சினை',
      serious_issue: 'தீவிர பிரச்சினை',
      unclear:       'மீண்டும் படம் எடுக்கவும்',
    },
  }
  const icons = {
    healthy:       CheckCircle2,
    minor_issue:   AlertTriangle,
    serious_issue: AlertOctagon,
    unclear:       HelpCircle,
  }
  const Icon = icons[status] || HelpCircle
  const label = labels[lang]?.[status] || status

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${styles[status] || styles.unclear}`}>
      <Icon size={13} />
      {label}
    </span>
  )
}

export default function PlantDoctor() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const [searchParams] = useSearchParams()
  const plantingId = searchParams.get('plantingId')

  const cameraInputRef = useRef(null)
  const galleryInputRef = useRef(null)
  const resultCardRef = useRef(null)

  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState(null)
  const [apiError, setApiError] = useState('')
  const [history, setHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [historyError, setHistoryError] = useState('')

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true)
    setHistoryError('')
    try {
      const params = {}
      if (user?.id) params.user_id = user.id
      const r = await axios.get(`${API}/plant-doctor/history`, { params })
      setHistory(Array.isArray(r.data) ? r.data : [])
    } catch (err) {
      console.error('Failed to load plant doctor history:', err)
      setHistoryError(
        lang === 'ta'
          ? 'முந்தைய பரிசோதனைகளை ஏற்ற முடியவில்லை.'
          : 'Could not load past diagnoses.'
      )
    } finally {
      setLoadingHistory(false)
    }
  }, [user?.id, lang])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  const handleFileSelected = (e) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return

    if (!ALLOWED_TYPES.includes(picked.type)) {
      const msg = lang === 'ta'
        ? 'JPG, PNG அல்லது WebP புகைப்படம் மட்டுமே பதிவேற்ற முடியும்.'
        : 'Only JPG, PNG, or WebP photos are supported.'
      toast.error(msg)
      return
    }
    if (picked.size > MAX_BYTES) {
      const msg = lang === 'ta'
        ? 'புகைப்படத்தின் அளவு 5 MB-க்கு குறைவாக இருக்க வேண்டும்.'
        : 'Photo must be smaller than 5 MB.'
      toast.error(msg)
      return
    }
    setFile(picked)
    setPreview(URL.createObjectURL(picked))
    setResult(null)
    setApiError('')
  }

  const clearSelection = () => {
    setFile(null)
    setPreview(null)
    setApiError('')
  }

  const handleAnalyze = async () => {
    if (!file) return
    setAnalyzing(true)
    setApiError('')
    setResult(null)
    try {
      const fd = new FormData()
      fd.append('photo', file)
      fd.append('language', lang)
      if (user?.id != null) fd.append('user_id', String(user.id))
      if (plantingId) fd.append('planting_id', String(plantingId))

      const { data } = await axios.post(`${API}/plant-doctor/analyze`, fd)
      setResult(data)
      await fetchHistory()
      toast.success(lang === 'ta' ? 'பகுப்பாய்வு முடிந்தது' : 'Analysis complete')
    } catch (err) {
      const msg = err.response?.data?.detail || (lang === 'ta'
        ? 'தாவரத்தைப் பகுப்பாய்வு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        : 'Could not analyse this photo. Please try again.')
      setApiError(msg)
      toast.error(msg)
    } finally {
      setAnalyzing(false)
    }
  }

  const openHistoryItem = (item) => {
    let saved = item.result
    if (!saved && item.result_json) {
      try {
        saved = JSON.parse(item.result_json)
      } catch {
        saved = null
      }
    }
    const itemLang = saved?.language || item.language || lang
    const fullResult = {
      ...item,
      ...(saved && typeof saved === 'object' ? saved : {}),
      id: item.id,
      image_url: saved?.image_url || item.image_url,
      is_plant_clear: saved?.is_plant_clear ?? item.health_status !== 'unclear',
      disclaimer: saved?.disclaimer || (itemLang === 'ta'
        ? 'இது ஒரு AI பரிந்துரை மட்டுமே, உறுதிப்படுத்தப்பட்ட நோயறிதல் அல்ல. தீவிர பிரச்சினைகளுக்கு உங்கள் உள்ளூர் வேளாண் அல்லது வனத்துறை அதிகாரியைத் தொடர்பு கொள்ளுங்கள்.'
        : 'This is an AI suggestion, not a confirmed diagnosis. For serious problems, contact your local agriculture or forest officer.'),
    }
    setResult(fullResult)
    setApiError('')
    setTimeout(() => {
      resultCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 0)
  }

  const disclaimerText = lang === 'ta'
    ? 'இது ஒரு AI பரிந்துரை மட்டுமே, உறுதிப்படுத்தப்பட்ட நோயறிதல் அல்ல. தீவிர பிரச்சினைகளுக்கு உங்கள் உள்ளூர் வேளாண் அல்லது வனத்துறை அதிகாரியைத் தொடர்பு கொள்ளுங்கள்.'
    : 'This is an AI suggestion, not a confirmed diagnosis. For serious problems, contact your local agriculture or forest officer.'

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Stethoscope size={20} />
            </span>
            {t('plantDoctor')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {lang === 'ta'
              ? 'உங்கள் செடி அல்லது மரத்தின் இலையைப் படம் பிடித்து உடனடி நோய் கண்டறிதல் & இயற்கை தீர்வு பெறுங்கள்.'
              : 'Take or upload a close-up photo of an affected leaf or stem for instant organic remedies.'}
          </p>
        </div>

        {plantingId && (
          <Link to={`/checkpoint/${plantingId}`} className="btn-secondary py-2 px-3.5 text-xs">
            <ArrowLeft size={14} />
            {lang === 'ta' ? `நடவு #${plantingId}-க்கு திரும்பு` : `Back to Planting #${plantingId}`}
          </Link>
        )}
      </div>

      {/* Upload / Camera Card */}
      <div className="card space-y-5">
        {preview ? (
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden border border-emerald-200 bg-slate-50">
              <img
                src={preview}
                alt="Plant preview"
                className="w-full max-h-80 object-contain mx-auto"
              />
              <button
                type="button"
                onClick={clearSelection}
                disabled={analyzing}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 text-slate-700 hover:text-red-600
                           shadow flex items-center justify-center transition-colors"
                title={lang === 'ta' ? 'நீக்கு' : 'Remove photo'}
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="btn-primary flex-1 py-3 text-base"
              >
                {analyzing ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    <span>{t('analyzingPlant')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    <span>{lang === 'ta' ? 'தாவரத்தை சோதிக்கவும்' : 'Analyse Plant Photo'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={analyzing}
                className="btn-secondary py-3 px-5"
              >
                <ImagePlus size={17} />
                <span>{lang === 'ta' ? 'வேறு படம் மாற்று' : 'Change Photo'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border border-dashed border-slate-300 rounded-2xl bg-slate-50/70 p-6 sm:p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                <Camera size={28} />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ta' ? 'பாதிக்கப்பட்ட இலை அல்லது தண்டின் புகைப்படம் எடுக்கவும்' : 'Capture or upload a plant photo'}
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {lang === 'ta'
                  ? 'நல்ல பகல் வெளிச்சத்தில், இலை அல்லது தண்டுக்கு அருகில் வைத்து தெளிவாக எடுக்கவும் (JPG, PNG, WebP · அதிகபட்சம் 5 MB).'
                  : 'For best results, photograph the affected leaf or stem in bright natural light (JPG, PNG, WebP · max 5 MB).'}
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="btn-primary flex-1 py-3.5 text-base"
                >
                  <Camera size={20} />
                  <span>{lang === 'ta' ? 'கேமராவில் படம் எடு' : 'Take Photo with Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="btn-secondary py-3.5 px-5"
                >
                  <ImagePlus size={18} />
                  <span>{lang === 'ta' ? 'கேலரியில் தேர்வு செய்' : 'Gallery'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={handleFileSelected}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileSelected}
        />

        {/* Loading state while waiting on Gemini */}
        {analyzing && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
              <Loader size={17} className="animate-spin flex-shrink-0" />
              <span>{t('analyzingPlant')}</span>
            </div>
            <SkeletonCard rows={4} />
          </div>
        )}

        {/* Real Gemini / upload error banner */}
        {apiError && !analyzing && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-red-600" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {lang === 'ta' ? 'தாவர மருத்துவர் பிழை' : 'Plant Doctor Error'}
              </p>
              <p className="text-xs text-red-700 mt-1 leading-relaxed break-words">{apiError}</p>
            </div>
          </div>
        )}
      </div>

      {/* Diagnosis Result Card */}
      {result && !analyzing && (
        <div ref={resultCardRef} className="card space-y-5 border-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              {result.image_url && (
                <img
                  src={`${API}${result.image_url}`}
                  alt={result.plant_name || 'Diagnosed plant'}
                  className="w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-slate-200 bg-slate-100"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                  {lang === 'ta' ? 'பரிசோதனை முடிவு' : 'Diagnosis Result'}
                </p>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5 truncate">
                  {result.is_plant_clear
                    ? (result.plant_name || (lang === 'ta' ? 'அடையாளம் தெரியாத தாவரம்' : 'Plant Assessed'))
                    : (lang === 'ta' ? 'புகைப்படம் தெளிவாக இல்லை' : 'Photo Could Not Be Assessed')}
                </h2>
              </div>
            </div>
            <HealthBadge status={result.health_status} lang={lang} />
          </div>

          {!result.is_plant_clear ? (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              <HelpCircle size={20} className="flex-shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-medium">
                  {result.unclear_message || (lang === 'ta'
                    ? 'தயவுசெய்து நல்ல வெளிச்சத்தில், பாதிக்கப்பட்ட இலை அல்லது தண்டுக்கு அருகில் வைத்து மீண்டும் புகைப்படம் எடுக்கவும்.'
                    : 'Please retake the photo in good light, close to the affected leaf or stem.')}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                  <p className="text-xs font-medium text-slate-500">
                    {lang === 'ta' ? 'கண்டறியப்பட்ட பிரச்சினை' : 'Likely Disease / Problem'}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{result.problem}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                  <p className="text-xs font-medium text-slate-500">
                    {lang === 'ta' ? 'காரணம்' : 'Likely Cause'}
                  </p>
                  <p className="text-sm text-slate-800 mt-1">{result.cause || '—'}</p>
                </div>
              </div>

              {result.treatment_steps?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    {lang === 'ta' ? 'எளிய & இயற்கை சிகிச்சை முறைகள்' : 'Low-Cost & Organic Treatment Steps'}
                  </h3>
                  <ol className="space-y-2">
                    {result.treatment_steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 bg-emerald-50/50 border border-emerald-100 rounded-xl p-3">
                        <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {result.prevention_tips?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    {lang === 'ta' ? 'தடுப்பு வழிமுறைகள்' : 'Prevention Tips'}
                  </h3>
                  <ul className="space-y-1.5">
                    {result.prevention_tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                        <Leaf size={14} className="text-emerald-600 flex-shrink-0 mt-1" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Mandatory Disclaimer */}
          <div className="flex items-start gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <ShieldAlert size={15} className="flex-shrink-0 mt-0.5 text-slate-400" />
            <span>{result.disclaimer || disclaimerText}</span>
          </div>
        </div>
      )}

      {/* Past Diagnoses History */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <History size={18} className="text-emerald-700" />
            {lang === 'ta' ? 'முந்தைய பரிசோதனைகள்' : 'Past Diagnoses'}
          </h2>
          <span className="text-xs text-slate-400">{history.length}</span>
        </div>

        {loadingHistory ? (
          <SkeletonCard rows={3} />
        ) : historyError ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
            <span>{historyError}</span>
            <button type="button" onClick={fetchHistory} className="btn-secondary py-1.5 px-3 text-xs">
              {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Stethoscope size={26} className="mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-700">
              {lang === 'ta' ? 'இன்னும் பரிசோதனைகள் இல்லை' : 'No diagnoses recorded yet'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {lang === 'ta' ? 'உங்கள் முதல் செடி புகைப்படத்தை மேலே பதிவேற்றவும்.' : 'Upload a leaf or sapling photo above to run your first check.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map(item => (
              <div
                key={item.id}
                onClick={() => openHistoryItem(item)}
                className={`flex items-start gap-3.5 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  result?.id === item.id
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : 'border-slate-200/80 bg-white hover:border-emerald-300 hover:bg-emerald-50/20'
                }`}
              >
                <img
                  src={`${API}${item.image_url}`}
                  alt={item.plant_name || 'Plant'}
                  className="w-16 h-16 rounded-xl object-cover flex-shrink-0 border border-slate-200 bg-slate-100"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-slate-900 truncate">
                      {item.plant_name || (lang === 'ta' ? 'தெளிவற்ற படம்' : 'Unclear Photo')}
                    </p>
                    <HealthBadge status={item.health_status} lang={lang} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.problem}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {new Date(item.created_at).toLocaleDateString()}
                    {item.planting_id ? ` · Planting #${item.planting_id}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
