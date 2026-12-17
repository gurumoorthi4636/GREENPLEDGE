import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import {
  Trees, Trophy, Award, Wind, MessageSquareHeart,
  MapPin, Shield, Info, Home as HomeIcon, LogOut, Sprout, Languages, Stethoscope, Cpu,
  WifiOff, RefreshCw, CheckCircle2, HeartHandshake
} from 'lucide-react'
import NotificationBell from './NotificationBell'
import { getPendingUploads, QUEUE_CHANGED_EVENT } from '../utils/offlineQueue'
import { syncPendingUploads } from '../utils/offlineSync'
import bgThemeUrl from '../assets/bg-theme.jpg'

export default function AppLayout({ children }) {
  const { user, logout } = useAuth()
  const { lang, toggle, t } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  const isHome = location.pathname === '/'
  const isAdmin = user?.role === 'admin'

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [pendingCount, setPendingCount] = useState(0)
  const [syncProgress, setSyncProgress] = useState({ status: 'idle', current: 0, total: 0 })
  const doneTimerRef = useRef(null)

  const refreshQueueCount = useCallback(async () => {
    const items = await getPendingUploads()
    setPendingCount(items.length)
  }, [])

  const triggerSync = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    const res = await syncPendingUploads((progress) => {
      setSyncProgress(progress)
      if (progress.status === 'done') {
        if (doneTimerRef.current) clearTimeout(doneTimerRef.current)
        doneTimerRef.current = setTimeout(() => {
          setSyncProgress({ status: 'idle', current: 0, total: 0 })
        }, 4000)
      }
    })
    await refreshQueueCount()
    return res
  }, [refreshQueueCount])

  useEffect(() => {
    refreshQueueCount()
    if (typeof navigator === 'undefined' || navigator.onLine) {
      triggerSync()
    }

    const handleOnline = () => {
      setIsOnline(true)
      triggerSync()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleQueueChange = () => {
      refreshQueueCount()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener(QUEUE_CHANGED_EVENT, handleQueueChange)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener(QUEUE_CHANGED_EVENT, handleQueueChange)
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current)
    }
  }, [refreshQueueCount, triggerSync])

  const navLinks = [
    { to: '/',            label: t('home'),        icon: HomeIcon },
    { to: '/my-trees',    label: t('myTrees'),     icon: Trees },
    { to: '/start-planting', label: t('plantTree'), icon: Sprout },
    { to: '/adopt',       label: t('adoptTree'),   icon: HeartHandshake },
    { to: '/leaderboard', label: t('leaderboard'), icon: Trophy },
    { to: '/model-insights', label: t('modelInsights'), icon: Cpu },
    { to: '/vouchers',    label: t('vouchers'),    icon: Award },
    { to: '/co2',         label: t('co2'),         icon: Wind },
    { to: '/advisor',     label: t('advisor'),     icon: MessageSquareHeart },
    { to: '/plant-doctor',label: t('plantDoctor'), icon: Stethoscope },
    { to: '/nursery',     label: t('nursery'),     icon: MapPin },
    { to: '/about',       label: t('about'),       icon: Info },
    ...(isAdmin ? [{ to: '/admin', label: t('admin'), icon: Shield }] : []),
  ]

  const mobileBottomLinks = [
    { to: '/',               label: t('home'),        icon: HomeIcon },
    { to: '/my-trees',       label: lang === 'ta' ? 'மரங்கள்' : t('myTrees'), icon: Trees },
    { to: '/start-planting', label: lang === 'ta' ? 'நடு' : 'Plant',          icon: Sprout },
    { to: '/adopt',          label: lang === 'ta' ? 'தத்தெடு' : 'Adopt',       icon: HeartHandshake },
    { to: '/plant-doctor',   label: t('doctorShort'), icon: Stethoscope },
    { to: '/leaderboard',    label: lang === 'ta' ? 'நிலவரம்' : 'Stats',       icon: Trophy },
    { to: '/vouchers',       label: lang === 'ta' ? 'வௌச்சர்' : t('vouchers'),icon: Award },
  ]

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Global fixed light-theme foliage background with soft white fade (inner pages only) */}
      {!isHome && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            src={bgThemeUrl}
            alt=""
            className="gp-bg-theme-sway w-full h-full object-cover select-none"
          />
          <div className="absolute inset-0 bg-white/[0.82]" />
        </div>
      )}

      {/* Clean Top Bar */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200/80 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 text-[#111111] font-normal text-lg tracking-tight">
            <span className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center">
              <Trees size={19} />
            </span>
            <span>Green Pledge</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200
                         bg-white hover:bg-slate-50 text-[#111111] text-xs font-normal transition-colors"
              title={lang === 'en' ? 'தமிழில் மாற்று' : 'Switch to English'}
            >
              <Languages size={14} className="text-[#111111]" />
              <span>{lang === 'en' ? 'தமிழ்' : 'English'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <NotificationBell />
                <span className="hidden sm:inline-block text-sm font-normal text-[#111111] px-2">
                  {user.name}
                </span>
                <button
                  onClick={() => { logout(); navigate('/login') }}
                  className="inline-flex items-center gap-1 text-xs font-normal text-[#111111] hover:bg-slate-100
                             px-2.5 py-1.5 rounded-xl transition-colors"
                >
                  <LogOut size={14} className="text-[#111111]" />
                  <span className="hidden sm:inline">{t('logout')}</span>
                </button>
              </div>
            ) : (
              <Link to="/login" className="btn-primary py-2 px-4 text-sm font-normal">
                {t('login')}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Compact Offline / Sync Status Bar */}
      {(!isOnline || syncProgress.status === 'syncing' || syncProgress.status === 'done' || pendingCount > 0) && (
        <div className={`relative z-30 border-b text-xs px-4 py-1.5 ${
          !isOnline
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : syncProgress.status === 'done'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-sky-50 border-sky-200 text-sky-900'
        }`}>
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              {!isOnline ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950 font-semibold">
                    <WifiOff size={12} />
                    {lang === 'ta' ? 'ஆஃப்லைன்' : 'Offline'}
                  </span>
                  <span>
                    {pendingCount > 0
                      ? (lang === 'ta'
                        ? `${pendingCount} பதிவேற்றம் வரிசையில் உள்ளது`
                        : `${pendingCount} upload${pendingCount !== 1 ? 's' : ''} queued`)
                      : (lang === 'ta'
                        ? 'இணையம் இல்லை — புகைப்படங்கள் ஆஃப்லைனில் சேமிக்கப்படும்'
                        : 'No internet — uploads will be saved offline')}
                  </span>
                </>
              ) : syncProgress.status === 'syncing' ? (
                <>
                  <RefreshCw size={13} className="animate-spin text-sky-700" />
                  <span>
                    {lang === 'ta'
                      ? `ஒத்திசைக்கிறது ${syncProgress.current} / ${syncProgress.total}`
                      : `Syncing ${syncProgress.current} of ${syncProgress.total}`}
                  </span>
                </>
              ) : syncProgress.status === 'done' ? (
                <>
                  <CheckCircle2 size={14} className="text-emerald-700" />
                  <span>{lang === 'ta' ? 'அனைத்தும் ஒத்திசைக்கப்பட்டன' : 'All synced'}</span>
                </>
              ) : (
                <>
                  <RefreshCw size={13} className="text-sky-700" />
                  <span>
                    {lang === 'ta'
                      ? `${pendingCount} நிலுவையில் உள்ள பதிவேற்றம்`
                      : `${pendingCount} pending upload${pendingCount !== 1 ? 's' : ''}`}
                  </span>
                </>
              )}
            </div>

            {isOnline && syncProgress.status !== 'syncing' && pendingCount > 0 && (
              <button
                type="button"
                onClick={triggerSync}
                className="text-[11px] font-semibold underline hover:no-underline"
              >
                {lang === 'ta' ? 'இப்போது ஒத்திசை' : 'Sync now'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Layout */}
      {isHome ? (
        <main className="relative z-10 flex-1 animate-fadeIn">
          {children}
        </main>
      ) : (
        <div className="relative z-10 flex-1 overflow-x-hidden">
          {/* B5: Soft botanical nature SVG backdrop for inner pages */}
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
            <svg viewBox="0 0 1200 800" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
              <path d="M0 720 Q300 660 640 710 T1200 680 L1200 800 L0 800 Z" fill="#10b981" opacity="0.05" />
              <path d="M0 755 Q420 715 820 755 T1200 735 L1200 800 L0 800 Z" fill="#059669" opacity="0.06" />
              <g fill="#047857" opacity="0.06">
                <ellipse cx="1100" cy="140" rx="95" ry="38" transform="rotate(-24 1100 140)" />
                <ellipse cx="1030" cy="200" rx="70" ry="26" transform="rotate(18 1030 200)" />
                <ellipse cx="1145" cy="235" rx="62" ry="24" transform="rotate(-12 1145 235)" />
                <ellipse cx="90" cy="640" rx="85" ry="32" transform="rotate(28 90 640)" />
                <ellipse cx="160" cy="705" rx="65" ry="24" transform="rotate(-14 160 705)" />
              </g>
              <g stroke="#059669" strokeWidth="2" fill="none" opacity="0.08">
                <path d="M1180 60 Q1090 150 1015 245" />
                <path d="M35 760 Q95 690 175 635" />
              </g>
            </svg>
          </div>

          <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex gap-6 pb-24 lg:pb-8">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:block w-60 flex-shrink-0">
              <div className="bg-white/95 backdrop-blur rounded-2xl border border-slate-200/70 shadow-sm p-3 sticky top-22 space-y-1">
                {navLinks.map(l => {
                  const Icon = l.icon
                  const active = isActive(l.to)
                  return (
                    <Link
                      key={l.to}
                      to={l.to}
                      state={l.to === '/start-planting' ? { fromApp: true } : undefined}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-normal transition-colors
                        ${active
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-[#111111] hover:bg-emerald-50 hover:text-[#111111]'}`}
                    >
                      <Icon size={17} className={active ? 'text-white' : 'text-[#111111]'} />
                      <span>{l.label}</span>
                    </Link>
                  )
                })}
              </div>
            </aside>

            {/* Page Content */}
            <main className="flex-1 min-w-0 animate-fadeIn">
              {children}
            </main>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-40 px-1 py-1.5">
        <div className="grid grid-cols-7">
          {mobileBottomLinks.map(l => {
            const Icon = l.icon
            const active = isActive(l.to)
            return (
              <Link
                key={l.to}
                to={l.to}
                state={l.to === '/start-planting' ? { fromApp: true } : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 px-0.5 py-1 rounded-xl text-[10px] font-normal transition-colors min-w-0
                  ${active ? 'bg-emerald-700 text-white' : 'text-[#111111] hover:bg-emerald-50'}`}
              >
                <Icon size={18} strokeWidth={active ? 2 : 1.75} className={active ? 'text-white' : 'text-[#111111]'} />
                <span className="truncate max-w-full text-center leading-tight">{l.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
