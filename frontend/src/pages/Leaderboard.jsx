import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'
import { Trophy, BarChart3, ShieldAlert, TrendingUp, Cpu, Code2, Sprout, Camera, Users, Wind } from 'lucide-react'
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend
} from 'recharts'
import TamilNaduPlantingMap from '../components/TamilNaduPlantingMap'

const DISTRICT_COORDS = {
  Chennai: [13.0827, 80.2707], Coimbatore: [11.0168, 76.9558],
  Madurai: [9.9252, 78.1198], Salem: [11.6643, 78.1460],
  Tiruchirappalli: [10.7905, 78.7047], Tirunelveli: [8.7139, 77.7567],
  Ramanathapuram: [9.3639, 78.8395], Thoothukudi: [8.7642, 78.1348],
  Vellore: [12.9165, 79.1325], Dharmapuri: [12.1211, 78.1582],
  Krishnagiri: [12.5186, 78.2137], Nilgiris: [11.4916, 76.7337],
  Erode: [11.3410, 77.7172], Thanjavur: [10.7870, 79.1378],
  Nagapattinam: [10.7672, 79.8420], Tiruvarur: [10.7714, 79.6364],
  Mayiladuthurai: [11.1015, 79.6520], Cuddalore: [11.7480, 79.7714],
  Villupuram: [11.9401, 79.4861], Kallakurichi: [11.7383, 78.9607],
  Namakkal: [11.2189, 78.1674], Karur: [10.9601, 78.0766],
  Dindigul: [10.3673, 77.9803], Theni: [10.0104, 77.4770],
  Virudhunagar: [9.5806, 77.9624], Sivaganga: [9.8481, 78.4800],
  Pudukkottai: [10.3797, 78.8201], Ariyalur: [11.1427, 79.0761],
  Perambalur: [11.2334, 78.8808], Chengalpattu: [12.6927, 79.9770],
  Kancheepuram: [12.8342, 79.7036], Tiruvallur: [13.1443, 79.9078],
  Tiruvannamalai: [12.2253, 79.0747], Ranipet: [12.9229, 79.3328],
  Tirupathur: [12.4967, 78.5565], Tiruppur: [11.1085, 77.3411],
  Tenkasi: [8.9602, 77.3152], Kanyakumari: [8.0883, 77.5385],
}

function PlanterAvatar({ name, photoUrl, rank }) {
  const initials = (name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U'
  const sizeCls = rank === 1 ? 'w-10 h-10 text-xs' : 'w-8 h-8 text-[11px]'
  const ringCls =
    rank === 1
      ? 'ring-2 ring-amber-400'
      : rank === 2
        ? 'ring-2 ring-slate-400'
        : rank === 3
          ? 'ring-2 ring-amber-700'
          : 'border border-emerald-200'

  if (photoUrl) {
    return (
      <img
        src={`${API}${photoUrl}`}
        alt={name}
        className={`${sizeCls} ${ringCls} rounded-full object-cover flex-shrink-0 bg-emerald-50`}
      />
    )
  }
  return (
    <div
      className={`${sizeCls} ${ringCls} rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center flex-shrink-0`}
    >
      {initials}
    </div>
  )
}

export default function Leaderboard() {
  const { user, login } = useAuth()
  const { t, lang } = useLang()
  const avatarInputRef = useRef(null)

  const [planters, setPlanters] = useState([])
  const [districts, setDistricts] = useState([])
  const [timeline, setTimeline] = useState([])

  const [survival, setSurvival] = useState(null)
  const [fraud, setFraud] = useState(null)
  const [forecast, setForecast] = useState(null)
  const [mlMeta, setMlMeta] = useState(null)
  const [retentionInsights, setRetentionInsights] = useState(null)
  const [impactForecast, setImpactForecast] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [showSurvivalSQL, setShowSurvivalSQL] = useState(false)
  const [showFraudSQL, setShowFraudSQL] = useState(false)
  const [showForecastSQL, setShowForecastSQL] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadPlanters = () => {
    axios.get(`${API}/leaderboard/top-planters?limit=10`).then(r => setPlanters(r.data)).catch(() => {})
  }

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/leaderboard/top-planters?limit=10`),
      axios.get(`${API}/leaderboard/top-districts`),
      axios.get(`${API}/leaderboard/trees-over-time`),
      axios.get(`${API}/data-science/survival-rate`),
      axios.get(`${API}/data-science/fraud-detection`),
      axios.get(`${API}/data-science/forecast`),
      axios.get(`${API}/data-science/survival-predictor/meta`),
      axios.get(`${API}/retention/insights`).catch(() => ({ data: null })),
      axios.get(`${API}/data-science/impact-forecast`).catch(() => ({ data: null })),
    ])
      .then(([p, d, tm, sv, fr, fc, ml, ri, imp]) => {
        setPlanters(p.data)
        setDistricts(d.data)
        let cum = 0
        setTimeline(tm.data.map(x => { cum += x.trees_completed; return { day: x.day, trees: cum } }))
        setSurvival(sv.data)
        setFraud(fr.data)
        setForecast(fc.data)
        setMlMeta(ml.data)
        setRetentionInsights(ri.data)
        setImpactForecast(imp.data)
      })
      .finally(() => setLoading(false))
  }, [])

  const handleProfilePhotoChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user?.id) return
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error(lang === 'ta' ? 'JPG, PNG அல்லது WebP புகைப்படம் மட்டுமே.' : 'Only JPG, PNG, or WebP images are allowed.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(lang === 'ta' ? 'புகைப்படம் 5 MB-க்கு குறைவாக இருக்க வேண்டும்.' : 'Photo must be under 5 MB.')
      return
    }
    setPhotoPreview(URL.createObjectURL(file))
    setUploadingPhoto(true)
    try {
      const fd = new FormData()
      fd.append('user_id', String(user.id))
      fd.append('photo', file)
      const { data } = await axios.post(`${API}/auth/profile-photo`, fd)
      if (data.user) login(data.user)
      toast.success(lang === 'ta' ? 'சுயவிவரப் படம் புதுப்பிக்கப்பட்டது' : 'Profile photo updated!')
      loadPlanters()
    } catch (err) {
      setPhotoPreview(null)
      toast.error(err.response?.data?.detail || (lang === 'ta' ? 'படம் பதிவேற்ற முடியவில்லை' : 'Could not upload photo'))
    } finally {
      setUploadingPhoto(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          <SkeletonCard rows={6} />
          <SkeletonCard rows={6} />
        </div>
        <SkeletonCard rows={5} />
      </div>
    )
  }

  const forecastChartData = [
    ...(forecast?.history || []).map(h => ({ month: h.month, actual: h.trees_completed, predicted: null })),
    ...(forecast?.forecast || []).map(f => ({ month: f.month, actual: null, predicted: f.predicted_monthly })),
  ]

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('leaderboard')} &amp; {t('dsInsights')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">Statewide planting progress, analytics, and machine learning insights</p>
        </div>

        {user && (
          <div className="flex items-center gap-3 bg-white border border-slate-200/80 rounded-2xl px-3.5 py-2 shadow-sm">
            {photoPreview ? (
              <img src={photoPreview} alt={user.name} className="w-9 h-9 rounded-full object-cover border border-emerald-200" />
            ) : (
              <PlanterAvatar name={user.name} photoUrl={user.photo_url} rank={0} />
            )}
            <div className="text-xs">
              <p className="font-semibold text-slate-800">{user.name}</p>
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => avatarInputRef.current?.click()}
                className="text-emerald-700 hover:underline font-medium inline-flex items-center gap-1"
              >
                <Camera size={11} />
                {uploadingPhoto
                  ? (lang === 'ta' ? 'பதிவேற்றுகிறது…' : 'Uploading…')
                  : (lang === 'ta' ? 'படம் மாற்று' : 'Change photo')}
              </button>
            </div>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleProfilePhotoChange}
            />
          </div>
        )}
      </div>

      {/* Top Planters + Top Districts Chart */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="text-emerald-700" size={19} />
            <h2 className="font-semibold text-slate-900">{t('topPlanters')} (SQL RANK)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-400 uppercase border-b border-slate-100">
                  <th className="text-left pb-2">Rank</th>
                  <th className="text-left pb-2">Name</th>
                  <th className="text-left pb-2">District</th>
                  <th className="text-right pb-2">Trees</th>
                  <th className="text-right pb-2">CO₂ (kg/yr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {planters.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 font-semibold text-emerald-700">#{p.rank}</td>
                    <td className="py-2.5 font-medium text-slate-800">
                      <div className="flex items-center gap-2.5">
                        <PlanterAvatar name={p.name} photoUrl={p.photo_url} rank={p.rank} />
                        <span>{p.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 text-slate-500">{p.district}</td>
                    <td className="py-2.5 text-right font-semibold text-slate-900">{p.trees_planted}</td>
                    <td className="py-2.5 text-right text-slate-500">{p.co2_kg_per_year}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="text-emerald-700" size={19} />
            <h2 className="font-semibold text-slate-900">{t('topDistricts')} (Top 12)</h2>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={districts.slice(0, 12)} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey={lang === 'ta' ? 'name_ta' : 'name'} tick={{ fontSize: 10, fill: '#64748b' }} angle={-30} textAnchor="end" height={60} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                label={{ value: 'Trees planted', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#64748b', textAnchor: 'middle' } }}
              />
              <Tooltip />
              <Bar dataKey="total_trees" name="Trees" fill="#15803d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Map + Trees Over Time */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <TamilNaduPlantingMap
          districts={districts}
          districtCoords={DISTRICT_COORDS}
          lang={lang}
          loading={loading}
        />

        <div className="card">
          <h2 className="font-semibold text-slate-900 mb-3">{t('treesOverTime')} (Cumulative)</h2>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={d => d.slice(2, 7)} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Area type="monotone" dataKey="trees" stroke="#15803d" fill="#dcfce7" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Data Science Insights */}
      <div className="pt-6 border-t border-slate-200 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="text-emerald-700" size={22} />
            <h2 className="text-xl font-bold text-slate-900">{t('dsInsights')}</h2>
          </div>
          <Link to="/model-insights" className="btn-secondary text-xs py-1.5 px-3.5">
            <Cpu size={14} className="text-emerald-700" />
            <span>{t('modelInsights')} →</span>
          </Link>
        </div>

        {/* ML Tree Survival Predictor Model Card */}
        {mlMeta && (
          <div className="card border-l-4 border-l-emerald-700">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Tree Survival Predictor ({mlMeta.model_type})</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Trained on {mlMeta.total_samples} historical plantings ({mlMeta.train_samples} train / {mlMeta.test_samples} test)
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Only plantings older than 30 days ({mlMeta.total_samples} of {survival?.overall?.total ?? mlMeta.total_samples}) have a known 30-day outcome and are used for training; newer plantings are still in progress.
                </p>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2 text-center">
                <p className="text-[11px] text-emerald-700 font-medium uppercase">Model test accuracy (predicted)</p>
                <p className="text-2xl font-bold text-emerald-800">{mlMeta.accuracy_pct}%</p>
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Features Used</p>
            <div className="flex flex-wrap gap-2">
              {mlMeta.features.map(f => (
                <span key={f} className="text-xs bg-slate-100 text-slate-700 px-3 py-1 rounded-full">
                  {f}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Survival Rate Analysis */}
        {survival && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sprout className="text-emerald-700" size={19} />
                <div>
                  <h3 className="font-semibold text-slate-900">30-day completion rate (actual)</h3>
                  <p className="text-xs text-slate-500">
                    Overall 30-day completion rate: <strong>{survival.overall.overall_rate}%</strong>{' '}
                    ({survival.overall.completed}/{survival.overall.total} plantings)
                  </p>
                </div>
              </div>
              <button onClick={() => setShowSurvivalSQL(!showSurvivalSQL)}
                className="btn-secondary text-xs py-1.5 px-3">
                <Code2 size={14} /> {showSurvivalSQL ? t('hideSQL') : t('showSQL')}
              </button>
            </div>

            {showSurvivalSQL && <pre className="sql-block">{survival.sql}</pre>}

            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={survival.by_district.slice(0, 15)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="district" tick={{ fontSize: 10, fill: '#64748b' }} angle={-25} textAnchor="end" height={60} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Survival Rate']} />
                <Bar dataKey="survival_rate_pct" name="Day 30 Survival %" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Fraud Detection */}
        {fraud && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="text-red-600" size={19} />
                <div>
                  <h3 className="font-semibold text-slate-900">{t('fraudDetection')}</h3>
                  <p className="text-xs text-slate-500">
                    {fraud.total_flagged} medium/high-risk plantings flagged (&gt;50m GPS drift or rapid duplicate uploads)
                  </p>
                </div>
              </div>
              <button onClick={() => setShowFraudSQL(!showFraudSQL)}
                className="btn-secondary text-xs py-1.5 px-3">
                <Code2 size={14} /> {showFraudSQL ? t('hideSQL') : t('showSQL')}
              </button>
            </div>

            {showFraudSQL && <pre className="sql-block">{fraud.sql}</pre>}

            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 uppercase border-b border-slate-100">
                    <th className="text-left pb-2">ID</th>
                    <th className="text-left pb-2">User</th>
                    <th className="text-left pb-2">District</th>
                    <th className="text-left pb-2">Species</th>
                    <th className="text-right pb-2">Loc Drift</th>
                    <th className="text-right pb-2">Rapid</th>
                    <th className="text-right pb-2">Fraud Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fraud.plantings.filter(p => p.fraud_score > 0).slice(0, 15).map(p => (
                    <tr key={p.planting_id}>
                      <td className="py-2 text-slate-500">#{p.planting_id}</td>
                      <td className="py-2 font-medium text-slate-800">{p.user_name}</td>
                      <td className="py-2 text-slate-600">{p.district}</td>
                      <td className="py-2 text-slate-600">{p.species}</td>
                      <td className="py-2 text-right">{p.location_violations}</td>
                      <td className="py-2 text-right">{p.rapid_uploads}</td>
                      <td className="py-2 text-right">
                        <span className={`px-2 py-0.5 rounded-full font-semibold
                          ${p.fraud_score >= 70 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                          {p.fraud_score}/100 ({p.risk_level})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 12-Month Forecast */}
        {forecast && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="text-emerald-700" size={19} />
                <div>
                  <h3 className="font-semibold text-slate-900">{t('forecast')} (OLS Linear Regression)</h3>
                  <p className="text-xs text-slate-500">
                    {forecast.regression?.interpretation} Projected 12-month total:{' '}
                    <strong>{forecast.summary?.projected_total?.toLocaleString('en-IN')} trees</strong>
                  </p>
                </div>
              </div>
              <button onClick={() => setShowForecastSQL(!showForecastSQL)}
                className="btn-secondary text-xs py-1.5 px-3">
                <Code2 size={14} /> {showForecastSQL ? t('hideSQL') : t('showSQL')}
              </button>
            </div>

            {showForecastSQL && <pre className="sql-block">{forecast.sql}</pre>}

            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={forecastChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="actual" name="Historical Monthly" stroke="#15803d" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="predicted" name="12-Month Forecast" stroke="#0f766e" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Feature 1: Planter Retention Insights */}
        {retentionInsights && (
          <div className="card space-y-4 border-l-4 border-l-emerald-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="text-emerald-700" size={19} />
                <div>
                  <h3 className="font-semibold text-slate-900">
                    {lang === 'ta' ? 'நடுநர் தக்கவைப்பு கணிப்பான்' : 'Planter Retention Predictor'} ({retentionInsights.model_type})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {retentionInsights.total_users} planters ({retentionInsights.train_rows} train / {retentionInsights.test_rows} test) · {retentionInsights.at_risk_count} at-risk
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                  Acc: {retentionInsights.accuracy_pct}%
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
                  Prec: {retentionInsights.precision_pct}%
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
                  Rec: {retentionInsights.recall_pct}%
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
                  F1: {retentionInsights.f1_pct}%
                </span>
              </div>
            </div>

            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={retentionInsights.feature_importance || []}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  type="category"
                  dataKey={lang === 'ta' ? 'label_ta' : 'label_en'}
                  width={135}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip formatter={(v) => [`${v}%`, 'Importance']} />
                <Bar dataKey="importance_pct" fill="#0f766e" radius={[0, 6, 6, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>

            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {lang === 'ta'
                ? 'மாதிரி தரவுகளில் செயல் விளக்கத்திற்காகப் பயிற்சி அளிக்கப்பட்டது; உண்மையான நடவுத் தரவுகள் சேரும்போது துல்லியம் மேம்படும்.'
                : 'Trained on sample data for demonstration, real accuracy will improve with real planting data.'}
            </p>
          </div>
        )}

        {/* Feature 3: Impact Forecast */}
        {impactForecast && (
          <div className="card space-y-4">
            <div className="flex items-center gap-2">
              <Wind className="text-emerald-700" size={19} />
              <div>
                <h3 className="font-semibold text-slate-900">
                  {lang === 'ta' ? 'ஆண்டு இறுதி தாக்கக் கணிப்பு (Impact Forecast)' : 'Impact Forecast (End of Year)'}
                </h3>
                <p className="text-xs text-slate-500">
                  {lang === 'ta'
                    ? `${impactForecast.active_trees} செயலில் உள்ள மரங்களின் உயிர்வாழ்வு மற்றும் CO₂ மதிப்பீடு.`
                    : `Estimated survival and annual CO₂ absorption across ${impactForecast.active_trees} active plantings.`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-xs text-emerald-800 font-medium">
                  {lang === 'ta' ? 'எதிர்பார்க்கப்படும் உயிர்வாழும் மரங்கள்' : 'Expected Surviving Active Trees'}
                </p>
                <p className="text-2xl font-bold text-emerald-900 mt-1 tabular-nums">
                  {impactForecast.expected_surviving_trees?.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200">
                <p className="text-xs text-teal-800 font-medium">
                  {lang === 'ta' ? 'மதிப்பிடப்பட்ட ஆண்டு CO₂ உறிஞ்சல்' : 'Estimated Annual CO₂ Absorbed'}
                </p>
                <p className="text-2xl font-bold text-teal-900 mt-1 tabular-nums">
                  {impactForecast.expected_co2_kg?.toLocaleString('en-IN')} kg/yr
                </p>
              </div>
            </div>

            {impactForecast.by_district?.length > 0 && (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={impactForecast.by_district.slice(0, 12)} margin={{ top: 5, right: 10, left: 5, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey={lang === 'ta' ? 'district_ta' : 'district'}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    angle={-25}
                    textAnchor="end"
                    height={55}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="expected_surviving_trees" name={lang === 'ta' ? 'உயிர்வாழும் மரங்கள்' : 'Expected Trees'} fill="#15803d" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expected_co2_kg" name={lang === 'ta' ? 'CO₂ (kg/yr)' : 'Expected CO₂ (kg/yr)'} fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              {lang === 'ta'
                ? 'மாதிரி தரவின் அடிப்படையிலான மதிப்பீடு மட்டுமே, உத்தரவாதம் அல்ல.'
                : 'Estimate based on sample data, not a guarantee.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
