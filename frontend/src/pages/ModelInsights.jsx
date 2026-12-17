import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell
} from 'recharts'
import {
  Cpu, CheckCircle2, Target, Compass, Scale, BarChart3, Grid2X2,
  Info, Sparkles, Loader, AlertTriangle, RefreshCw, ArrowLeft, Activity
} from 'lucide-react'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'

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

const BAR_COLORS = ['#15803d', '#0f766e', '#0ea5e9']

export default function ModelInsights() {
  const { lang } = useLang()
  const [insights, setInsights] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // "Try it" state
  const [districts, setDistricts] = useState([])
  const [species, setSpecies] = useState([])
  const [districtId, setDistrictId] = useState('')
  const [speciesId, setSpeciesId] = useState('')
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const [predicting, setPredicting] = useState(false)
  const [prediction, setPrediction] = useState(null)
  const [predictError, setPredictError] = useState('')

  const loadInsights = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const { data } = await axios.get(`${API}/model/insights`)
      setInsights(data)
    } catch (err) {
      setInsights(null)
      setErrorMsg(
        err.response?.data?.detail ||
          (lang === 'ta'
            ? 'மாதிரி தகவல்களை ஏற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
            : 'Could not load model insights right now. Please try again.')
      )
    } finally {
      setLoading(false)
    }
  }, [lang])

  useEffect(() => {
    loadInsights()
    axios.get(`${API}/auth/districts`)
      .then((r) => {
        const list = Array.isArray(r.data) ? r.data : []
        setDistricts(list)
        if (list.length > 0) setDistrictId((prev) => prev || String(list[0].id))
      })
      .catch(() => {})
    axios.get(`${API}/advisor/species`)
      .then((r) => {
        const list = Array.isArray(r.data) ? r.data : []
        setSpecies(list)
        if (list.length > 0) setSpeciesId((prev) => prev || String(list[0].id))
      })
      .catch(() => {})
  }, [loadInsights])

  useEffect(() => {
    if (!districtId || !speciesId || !month) return
    setPredicting(true)
    setPredictError('')
    axios.post(`${API}/data-science/survival-predictor/predict`, {
      district_id: parseInt(districtId, 10),
      species_id: parseInt(speciesId, 10),
      month: parseInt(month, 10),
      lang,
    })
      .then((r) => setPrediction(r.data))
      .catch((err) => {
        setPrediction(null)
        setPredictError(err.response?.data?.detail || 'Prediction failed')
      })
      .finally(() => setPredicting(false))
  }, [districtId, speciesId, month, lang])

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <SkeletonCard rows={2} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <SkeletonCard rows={5} />
          <SkeletonCard rows={5} />
        </div>
      </div>
    )
  }

  if (errorMsg || !insights) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="card text-center py-12 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle size={24} />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            {lang === 'ta' ? 'மாதிரி நுண்ணறிவுகள் கிடைக்கவில்லை' : 'Model Insights Unavailable'}
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {errorMsg || (lang === 'ta' ? 'தரவுகள் இல்லை.' : 'No model evaluation data is available yet.')}
          </p>
          <button type="button" onClick={loadInsights} className="btn-secondary inline-flex text-xs py-2 px-4">
            <RefreshCw size={14} /> {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Try Again'}
          </button>
        </div>
      </div>
    )
  }

  const accRound = Math.round(insights.accuracy_pct ?? 0)
  const precRound = Math.round(insights.precision_pct ?? 0)
  const recRound = Math.round(insights.recall_pct ?? 0)
  const f1Round = Math.round(insights.f1_pct ?? 0)

  const metricCards = [
    {
      title: lang === 'ta' ? 'துல்லியம் (Accuracy)' : 'Accuracy',
      value: `${insights.accuracy_pct}%`,
      icon: CheckCircle2,
      color: 'text-emerald-700 bg-emerald-50',
      desc: lang === 'ta'
        ? `100 கணிப்புகளில் சுமார் ${accRound} சரியாக உள்ளன.`
        : `Out of 100 predictions, about ${accRound} are correct.`,
    },
    {
      title: lang === 'ta' ? 'நம்பகத்தன்மை (Precision)' : 'Precision',
      value: `${insights.precision_pct}%`,
      icon: Target,
      color: 'text-teal-700 bg-teal-50',
      desc: lang === 'ta'
        ? `உயிர்வாழும் என கணித்த 100 மரங்களில் சுமார் ${precRound} உயிர்வாழ்கின்றன.`
        : `Out of 100 trees predicted to survive, about ${precRound} actually survive.`,
    },
    {
      title: lang === 'ta' ? 'கண்டறிதல் (Recall)' : 'Recall',
      value: `${insights.recall_pct}%`,
      icon: Compass,
      color: 'text-sky-700 bg-sky-50',
      desc: lang === 'ta'
        ? `உண்மையில் உயிர்வாழும் 100 மரங்களில் சுமார் ${recRound}-ஐ சரியாகப் பிடிக்கிறது.`
        : `Out of 100 trees that actually survive, the model catches about ${recRound}.`,
    },
    {
      title: lang === 'ta' ? 'F1 மதிப்பெண் (F1 Score)' : 'F1 Score',
      value: `${insights.f1_pct}%`,
      icon: Scale,
      color: 'text-indigo-700 bg-indigo-50',
      desc: lang === 'ta'
        ? `Precision மற்றும் Recall இரண்டின் சமநிலை மதிப்பெண் (${f1Round}%).`
        : `Overall balance between precision and recall (about ${f1Round}%).`,
    },
  ]

  const features = Array.isArray(insights.feature_importance) ? insights.feature_importance : []
  const topFeat = features[0]
  const secondFeat = features[1]
  const featureChartData = features.map((f) => ({
    ...f,
    label: lang === 'ta' ? f.label_ta : f.label_en,
  }))

  const featureSummary = (() => {
    if (!topFeat || !secondFeat) return ''
    if (lang === 'ta') {
      return `இந்தத் தரவுகளில் ${secondFeat.label_ta}-ஐ விட ${topFeat.label_ta} உயிர்வாழ்வில் அதிக தாக்கத்தை ஏற்படுத்துகிறது (சராசரி குணகம் ${topFeat.abs_coef} vs ${secondFeat.abs_coef}).`
    }
    return `${topFeat.label_en} matters more than ${secondFeat.label_en.toLowerCase()} for predicted survival (avg |coef| ${topFeat.abs_coef} vs ${secondFeat.abs_coef}).`
  })()

  const cm = insights.confusion_matrix || {}
  const cmCells = [
    {
      label: lang === 'ta' ? 'உயிர்வாழ்ந்தது · உயிர்வாழும் என கணிப்பு' : 'Survived and predicted survived',
      count: cm.survived_pred_survived ?? 0,
      cls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      numCls: 'text-emerald-700',
    },
    {
      label: lang === 'ta' ? 'உயிர்வாழ்ந்தது · காய்ந்துவிடும் என கணிப்பு' : 'Survived but predicted died',
      count: cm.survived_pred_died ?? 0,
      cls: 'bg-amber-50 border-amber-200 text-amber-900',
      numCls: 'text-amber-700',
    },
    {
      label: lang === 'ta' ? 'காய்ந்தது · உயிர்வாழும் என கணிப்பு' : 'Died but predicted survived',
      count: cm.died_pred_survived ?? 0,
      cls: 'bg-red-50 border-red-200 text-red-900',
      numCls: 'text-red-700',
    },
    {
      label: lang === 'ta' ? 'காய்ந்தது · காய்ந்துவிடும் என கணிப்பு' : 'Died and predicted died',
      count: cm.died_pred_died ?? 0,
      cls: 'bg-teal-50 border-teal-200 text-teal-900',
      numCls: 'text-teal-700',
    },
  ]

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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Cpu size={20} />
            </span>
            {lang === 'ta' ? 'மாதிரி நுண்ணறிவுகள்' : 'Model Insights'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {lang === 'ta'
              ? `மர உயிர்வாழ்வு கணிப்பான் (${insights.model_type}) — ${insights.train_rows} பயிற்சி & ${insights.test_rows} சோதனை தரவுகள்.`
              : `Tree Survival Predictor (${insights.model_type}) — evaluated on ${insights.test_rows} held-out trees (${insights.train_rows} training rows).`}
          </p>
        </div>

        <Link to="/leaderboard" className="btn-secondary py-2 px-3.5 text-xs">
          <ArrowLeft size={14} />
          <span>{lang === 'ta' ? 'டாஷ்போர்டுக்கு திரும்பு' : 'Back to Dashboard'}</span>
        </Link>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((m) => {
          const Icon = m.icon
          return (
            <div key={m.title} className="card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  {m.title}
                </span>
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${m.color}`}>
                  <Icon size={16} />
                </span>
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">{m.value}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{m.desc}</p>
            </div>
          )
        })}
      </div>

      {/* Feature Importance & Confusion Matrix */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Horizontal Bar Chart */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 size={19} className="text-emerald-700 flex-shrink-0" />
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'மரத்தின் உயிர்வாழ்வை எது அதிகம் பாதிக்கிறது?' : 'What affects tree survival the most?'}
            </h2>
          </div>

          {featureChartData.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              {lang === 'ta' ? 'பண்பு முக்கியத்துவத் தரவு இல்லை.' : 'No feature importance data available.'}
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={featureChartData}
                  layout="vertical"
                  margin={{ top: 5, right: 24, left: 16, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={110}
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                  />
                  <Tooltip
                    formatter={(value, _name, props) => [
                      `${value}% (|coef| = ${props?.payload?.abs_coef ?? ''})`,
                      lang === 'ta' ? 'தாக்கம்' : 'Relative impact',
                    ]}
                  />
                  <Bar dataKey="importance_pct" radius={[0, 8, 8, 0]} barSize={28}>
                    {featureChartData.map((entry, idx) => (
                      <Cell key={entry.key} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {featureSummary && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
              {featureSummary}
            </p>
          )}
        </div>

        {/* Confusion Matrix 2x2 Grid */}
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <Grid2X2 size={19} className="text-emerald-700 flex-shrink-0" />
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'கணிப்பு ஒப்பீட்டு அட்டவணை (Confusion Matrix)' : 'Confusion Matrix (Test Set)'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cmCells.map((cell) => (
              <div key={cell.label} className={`p-4 rounded-xl border space-y-1 ${cell.cls}`}>
                <p className={`text-2xl font-bold tabular-nums ${cell.numCls}`}>{cell.count}</p>
                <p className="text-xs font-medium leading-snug">{cell.label}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {lang === 'ta'
              ? `${insights.total_rows} வரலாற்று மரங்களில் 20% (${insights.test_rows} மரங்கள்) சோதனைக்காக ஒதுக்கப்பட்டு இந்த அட்டவணை கணக்கிடப்பட்டது. பச்சை மற்றும் நீலப்பச்சை கட்டங்கள் சரியான கணிப்புகள்; மஞ்சள் மற்றும் சிவப்பு கட்டங்கள் தவறான கணிப்புகளைக் காட்டுகின்றன.`
              : `Tested on ${insights.test_rows} held-out trees (20% of ${insights.total_rows} records). Green and teal boxes show correct predictions; amber and red boxes show false alarms or missed risks.`}
          </p>
        </div>
      </div>

      {/* How This Model Works */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2">
          <Info size={19} className="text-emerald-700 flex-shrink-0" />
          <h2 className="font-semibold text-slate-900">
            {lang === 'ta' ? 'இந்த மாதிரி எப்படி வேலை செய்கிறது' : 'How this model works'}
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
            <p className="font-semibold text-slate-900">
              {lang === 'ta' ? 'பயன்படுத்தும் தரவுகள்' : 'What data it uses'}
            </p>
            <p>
              {lang === 'ta'
                ? 'மாவட்டம், மர இனம், நடும் மாதம் மற்றும் அந்த இனம் மாவட்டத்திற்கு பொருந்துமா, பருவமழை/வெயில் காலமா என்ற விவரங்களைப் பயன்படுத்துகிறது.'
                : 'Uses the planting district, tree species, planting month, district-species suitability match, and monsoon/dry-season timing.'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
            <p className="font-semibold text-slate-900">
              {lang === 'ta' ? 'எப்படி பயிற்சி அளிக்கப்பட்டது' : 'How it was trained'}
            </p>
            <p>
              {lang === 'ta'
                ? `30 நாட்கள் கடந்த ${insights.total_rows} மரங்களில் 80% (${insights.train_rows}) பயிற்சிக்கும், 20% (${insights.test_rows}) துல்லிய சோதனைக்கும் பயன்படுத்தப்பட்டன.`
                : `Trained with scikit-learn Logistic Regression on 80% (${insights.train_rows} rows) of past plantings older than 30 days and tested on the remaining 20% (${insights.test_rows} rows).`}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
            <p className="font-semibold text-slate-900">
              {lang === 'ta' ? 'வரம்புகள்' : 'Its limits'}
            </p>
            <p>
              {lang === 'ta'
                ? 'மண்ணின் ஈரப்பதம், தனிப்பட்ட நீர்ப்பாசன பராமரிப்பு மற்றும் திடீர் வானிலை மாற்றங்களை இந்த மாதிரி அளவிடாது.'
                : 'Cannot observe individual watering care, local soil quality, fencing, or sudden extreme weather after planting.'}
            </p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
          {lang === 'ta'
            ? 'மாதிரி தரவுகளில் (sample data) செயல் விளக்கத்திற்காகப் பயிற்சி அளிக்கப்பட்டது; உண்மையான நடவுத் தரவுகள் சேரும்போது துல்லியம் மேலும் மேம்படும்.'
            : 'Trained on sample data for demonstration, real accuracy will improve with real planting data.'}
        </div>
      </div>

      {/* Try It Mini Section */}
      <div className="card space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles size={19} className="text-emerald-700 flex-shrink-0" />
          <div>
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'முயற்சித்துப் பாருங்கள் (Try it)' : 'Try it'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'ta'
                ? 'மாவட்டம், மர இனம் மற்றும் மாதத்தைத் தேர்வு செய்து 30-நாள் உயிர்வாழ்வு வாய்ப்பைப் பாருங்கள்.'
                : 'Pick a district, tree species, and planting month to see the predicted 30-day survival chance.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {lang === 'ta' ? 'மாவட்டம்' : 'District'}
            </label>
            <select
              className="input"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
            >
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ta' ? `${d.name_ta} (${d.name})` : d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {lang === 'ta' ? 'மர இனம்' : 'Tree Species'}
            </label>
            <select
              className="input"
              value={speciesId}
              onChange={(e) => setSpeciesId(e.target.value)}
            >
              {species.map((s) => (
                <option key={s.id} value={s.id}>
                  {lang === 'ta' ? `${s.name_ta} (${s.name_en})` : s.name_en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {lang === 'ta' ? 'நடும் மாதம்' : 'Planting Month'}
            </label>
            <select
              className="input"
              value={month}
              onChange={(e) => setMonth(parseInt(e.target.value, 10))}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {lang === 'ta' ? m.ta : m.en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {predicting ? (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
            <Loader size={15} className="animate-spin" />
            <span>{lang === 'ta' ? 'கணிக்கிறது…' : 'Calculating prediction…'}</span>
          </div>
        ) : predictError ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {predictError}
          </div>
        ) : prediction ? (
          <div className={`p-4 rounded-xl border ${bandStyles[prediction.risk_band] || bandStyles.medium}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={17} />
                <span className="font-semibold text-sm">
                  {lang === 'ta' ? 'கணிக்கப்பட்ட 30-நாள் உயிர்வாழ்வு' : 'Predicted 30-Day Survival'}
                </span>
              </div>
              <span className="text-2xl font-bold tabular-nums">{prediction.probability_pct}%</span>
            </div>
            <p className="text-xs font-medium mt-1">
              {bandLabels[prediction.risk_band]} ·{' '}
              {prediction.is_suitable_species
                ? (lang === 'ta' ? 'மாவட்டத்திற்கு ஏற்ற இனம்' : 'Native district match')
                : (lang === 'ta' ? 'மாவட்டத்திற்கு சாதாரண பொருத்தம்' : 'Non-native to district')} ·{' '}
              {prediction.is_monsoon_month
                ? (lang === 'ta' ? 'பருவமழை காலம்' : 'Monsoon window')
                : prediction.is_summer_month
                  ? (lang === 'ta' ? 'வறண்ட கோடை' : 'Dry summer')
                  : (lang === 'ta' ? 'மிதமான பருவம்' : 'Mild season')}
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
        ) : null}
      </div>
    </div>
  )
}
