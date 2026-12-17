import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { Trees, Wind, MapPin, Users, Sprout, ShieldCheck, Award, ArrowRight } from 'lucide-react'
import { useLang } from '../contexts/LangContext'
import { useAuth } from '../contexts/AuthContext'
import { API } from '../config'
import { SkeletonGrid } from '../components/Skeleton'
import banyanTreeUrl from '../assets/banyan.jpg.jpg'

function StatCard({ icon: Icon, label, value, unit }) {
  return (
    <div
      className="h-full bg-white rounded-2xl border border-[#DCE8DF]
                 shadow-[0_2px_10px_rgba(20,83,45,0.05)] p-4 sm:p-5
                 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4
                 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(20,83,45,0.09)]"
    >
      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#E6F4EA] text-[#14532D] flex items-center justify-center flex-shrink-0">
        <Icon size={20} strokeWidth={2} />
      </div>
      <div className="min-w-0 w-full">
        <p className="text-xs font-medium text-slate-500 leading-snug">{label}</p>
        <p className="text-xl sm:text-[26px] font-bold text-[#14532D] tracking-tight tabular-nums mt-0.5 leading-tight break-words">
          {(value ?? 0).toLocaleString('en-IN')}
          {unit && <span className="text-xs font-medium text-slate-500 ml-1 whitespace-nowrap">{unit}</span>}
        </p>
      </div>
    </div>
  )
}

function LeafBackdrop() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.06] text-[#14532D]"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="gp-leaf-pattern" width="120" height="120" patternUnits="userSpaceOnUse">
          <path
            d="M28 42 C28 24, 46 16, 56 16 C56 26, 48 44, 28 42 Z M28 42 L45 25"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M94 94 C78 92, 72 78, 74 68 C84 70, 96 80, 94 94 Z M94 94 L80 77"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#gp-leaf-pattern)" />
    </svg>
  )
}

function HomeTreeBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="absolute -top-[2vh] left-0 h-[92vh] sm:h-[100vh] lg:h-[105vh] aspect-[3/2] pointer-events-none"
        style={{ left: 0, transform: 'translateX(-50%)' }}
      >
        <img
          src={banyanTreeUrl}
          alt=""
          className="gp-tree-sway w-full h-full object-contain select-none"
          style={{
            opacity: 1,
            mixBlendMode: 'multiply',
          }}
        />
      </div>
    </div>
  )
}

const FALLING_LEAVES = [
  { left: '8%',  dur: '14s', delay: '0s',   color: '#16a34a', mobile: true },
  { left: '16%', dur: '17s', delay: '2.5s', color: '#d97706', mobile: true },
  { left: '24%', dur: '15s', delay: '5s',   color: '#22c55e', mobile: true },
  { left: '34%', dur: '18s', delay: '1.2s', color: '#b45309', mobile: false },
  { left: '43%', dur: '13s', delay: '6.4s', color: '#15803d', mobile: true },
  { left: '52%', dur: '16s', delay: '3.8s', color: '#ca8a04', mobile: false },
  { left: '61%', dur: '19s', delay: '8.2s', color: '#22c55e', mobile: false },
  { left: '70%', dur: '14.5s', delay: '4.5s', color: '#92400e', mobile: true },
  { left: '79%', dur: '17.5s', delay: '7s',   color: '#16a34a', mobile: false },
  { left: '88%', dur: '15.5s', delay: '2s',   color: '#d97706', mobile: false },
]

function FallingLeavesBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      {FALLING_LEAVES.map((lf, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`gp-leaf-fall absolute top-0 w-4 h-4 sm:w-5 sm:h-5 ${lf.mobile ? '' : 'hidden sm:block'}`}
          style={{
            left: lf.left,
            '--fall-dur': lf.dur,
            '--fall-delay': lf.delay,
          }}
        >
          <path
            d="M4 18 C4 9, 13 4, 20 4 C20 12, 14 20, 4 18 Z"
            fill={lf.color}
            opacity="0.72"
          />
          <path d="M5 17 L15 8" stroke="#ffffff" strokeWidth="1" opacity="0.5" />
        </svg>
      ))}
    </div>
  )
}

export default function Home() {
  const { t, lang } = useLang()
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    axios.get(`${API}/leaderboard/summary`)
      .then(r => setSummary(r.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const steps = [
    {
      num: '01',
      icon: Sprout,
      title: lang === 'ta' ? 'மரம் நடுங்கள்' : 'Plant',
      desc: lang === 'ta'
        ? 'உங்கள் மாவட்டத்திற்கு ஏற்ற உள்ளூர் மரக்கன்றை நட்டு GPS இடத்தை பதிவு செய்யுங்கள்.'
        : 'Choose a native sapling suited to your district and record its GPS location.',
    },
    {
      num: '02',
      icon: ShieldCheck,
      title: lang === 'ta' ? '30 நாட்கள் பாதுகாக்கவும்' : 'Protect for 30 days',
      desc: lang === 'ta'
        ? 'நாள் 1, நாள் 15 மற்றும் நாள் 30-ல் புகைப்படம் பதிவேற்றி வளர்ச்சியை உறுதிப்படுத்துங்கள்.'
        : 'Upload verified photos on Day 1, Day 15, and Day 30 within 50 metres of your site.',
    },
    {
      num: '03',
      icon: Award,
      title: lang === 'ta' ? 'வெகுமதி பெறுங்கள்' : 'Earn rewards',
      desc: lang === 'ta'
        ? 'முழுமையடைந்த மரங்களுக்கு அரசு வௌச்சர்கள் மற்றும் பகிரக்கூடிய சான்றிதழ் பெறுங்கள்.'
        : 'Unlock government reward vouchers and a shareable environmental certificate.',
      extra: lang === 'ta'
        ? '25 மரங்கள் = ₹100, 50 மரங்கள் = ₹200, 500 மரங்கள் = ₹1000'
        : '25 trees = ₹100, 50 trees = ₹200, 500 trees = ₹1000',
    },
  ]

  return (
    <div className="relative min-h-[calc(100vh-4rem)] bg-transparent pb-20 lg:pb-0 flex flex-col overflow-hidden">
      <HomeTreeBackdrop />
      <FallingLeavesBackdrop />

      {/* Hero Section */}
      <section className="relative z-10 overflow-hidden">
        <LeafBackdrop />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 text-[#14532D] text-xs font-medium mb-6 border border-[#CFE2D4] shadow-sm">
            <span className="w-2 h-2 rounded-full bg-[#D97706]" aria-hidden="true" />
            <Trees size={14} />
            <span>{lang === 'ta' ? 'தமிழ்நாடு மரம் வளர்ப்பு இயக்கம்' : 'Tamil Nadu Community Forestry Initiative'}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold text-[#14532D] tracking-tight leading-[1.15] max-w-2xl mx-auto">
            {lang === 'ta'
              ? 'ஒரு மரம் நடுங்கள். 30 நாட்கள் பாதுகாத்திடுங்கள்.'
              : 'Plant a native tree. Protect it for 30 days.'}
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-700 max-w-2xl mx-auto leading-relaxed">
            {lang === 'ta'
              ? 'தமிழ்நாடு முழுவதும் குடிமக்கள் மரம் வளர்ப்பதை கண்காணித்து வெகுமதி அளிக்கும் தளம்.'
              : 'Track your sapling from Day 1 to Day 30 with GPS verification and earn government rewards.'}
          </p>

          <div className="mt-9 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5">
            <Link
              to={user ? '/start-planting' : '/register'}
              state={user ? { fromApp: true } : undefined}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#14532D] hover:bg-[#0F4022]
                         text-white font-semibold px-7 py-3.5 rounded-xl shadow-sm
                         transition-all duration-150 text-base"
            >
              <Sprout size={18} />
              <span>{t('startPlanting')}</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              to="/leaderboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F7FBF8]
                         text-slate-700 hover:text-[#14532D] font-medium px-6 py-3.5 rounded-xl
                         border border-[#CFE0D4] shadow-sm transition-all duration-150 text-base"
            >
              {t('leaderboard')}
            </Link>
            <Link
              to="/nursery"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F7FBF8]
                         text-slate-700 hover:text-[#14532D] font-medium px-6 py-3.5 rounded-xl
                         border border-[#CFE0D4] shadow-sm transition-all duration-150 text-base"
            >
              {t('getSaplings')}
            </Link>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <section className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 pb-6">
        {loading ? (
          <SkeletonGrid count={4} />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            <StatCard icon={Trees}  label={t('treesPlanted')}   value={summary?.completed_trees} unit="" />
            <StatCard icon={Wind}   label={t('co2Absorbed')}    value={summary ? Math.round(summary.total_co2_kg) : 0} unit="kg/yr" />
            <StatCard icon={MapPin} label={t('districtsCount')} value={38} unit="" />
            <StatCard icon={Users}  label={t('totalPlanters')}  value={summary?.total_planters} unit="" />
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            {lang === 'ta' ? 'இது எப்படி செயல்படுகிறது' : 'How it works'}
          </h2>
          <p className="text-sm text-slate-600 mt-1.5">
            {lang === 'ta' ? 'மூன்று எளிய படிகள்' : 'Three simple steps from sapling to verified tree'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {steps.map(step => {
            const Icon = step.icon
            return (
              <div
                key={step.num}
                className="h-full bg-white rounded-2xl border border-[#DCE8DF]
                           shadow-[0_2px_10px_rgba(20,83,45,0.05)] p-6
                           flex flex-col
                           transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(20,83,45,0.09)]"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-full bg-[#E6F4EA] text-[#14532D] flex items-center justify-center">
                    <Icon size={20} strokeWidth={2} />
                  </div>
                  <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-[#FEF6E6] text-[#B45309] border border-[#F3E1B8] text-xs font-bold tracking-wider tabular-nums">
                    {step.num}
                  </span>
                </div>

                <h3 className="text-lg font-semibold text-[#14532D]">{step.title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{step.desc}</p>

                {step.extra && (
                  <p className="mt-auto pt-4 text-xs font-medium text-[#9A4A05]">
                    {step.extra}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Simple Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 mt-4 border-t border-[#DCE8DF] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
        <p className="font-medium text-[#14532D]">Green Pledge · Tamil Nadu Forestry &amp; Climate Action</p>
        <div className="flex items-center gap-5">
          <Link to="/leaderboard" className="hover:text-[#14532D] transition-colors">{t('leaderboard')}</Link>
          <Link to="/nursery" className="hover:text-[#14532D] transition-colors">{t('nursery')}</Link>
          <Link to="/about" className="hover:text-[#14532D] transition-colors">{t('about')}</Link>
        </div>
      </footer>
    </div>
  )
}
