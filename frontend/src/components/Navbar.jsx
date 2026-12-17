import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { Trees, Trophy, Leaf, Award, Cloud, MapPin, Shield, Info, Bell, Menu, X } from 'lucide-react'
import { useState } from 'react'
import NotificationBell from './NotificationBell'

export default function Navbar() {
  const { user, logout } = useAuth()
  const { lang, toggle, t } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const isAdmin = user?.role === 'admin'

  const navLinks = [
    { to: '/',            label: t('home'),        icon: <Trees size={16}/> },
    { to: '/my-trees',    label: t('myTrees'),     icon: <Leaf size={16}/> },
    { to: '/leaderboard', label: t('leaderboard'), icon: <Trophy size={16}/> },
    { to: '/vouchers',    label: t('vouchers'),    icon: <Award size={16}/> },
    { to: '/co2',         label: t('co2'),         icon: <Cloud size={16}/> },
    { to: '/advisor',     label: t('advisor'),     icon: <Leaf size={16}/> },
    { to: '/nursery',     label: t('nursery'),     icon: <MapPin size={16}/> },
    { to: '/about',       label: t('about'),       icon: <Info size={16}/> },
    ...(isAdmin ? [{ to: '/admin', label: t('admin'), icon: <Shield size={16}/> }] : []),
  ]

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)

  return (
    <nav className="bg-forest-800 text-white sticky top-0 z-50 shadow-lg">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="text-2xl">🌳</span>
            <span className="hidden sm:block text-forest-100">{t('appName')}</span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map(l => (
              <Link
                key={l.to}
                to={l.to}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm transition-colors
                  ${isActive(l.to)
                    ? 'bg-forest-600 text-white'
                    : 'text-forest-200 hover:bg-forest-700'}`}
              >
                {l.icon}
                <span>{l.label}</span>
              </Link>
            ))}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {/* Language toggle */}
            <button
              onClick={toggle}
              className="bg-forest-700 hover:bg-forest-600 px-3 py-1 rounded-lg text-sm font-medium transition-colors"
              title={lang === 'en' ? 'தமிழில் மாற்று' : 'Switch to English'}
            >
              {lang === 'en' ? 'தமிழ்' : 'EN'}
            </button>

            {user ? (
              <>
                <NotificationBell />
                <span className="hidden sm:block text-forest-200 text-sm">{user.name}</span>
                <button
                  onClick={() => { logout(); navigate('/login') }}
                  className="text-forest-300 hover:text-white text-sm transition-colors"
                >
                  {t('logout')}
                </button>
              </>
            ) : (
              <Link to="/login" className="btn-primary text-sm py-1.5 px-3">
                {t('login')}
              </Link>
            )}

            {/* Mobile hamburger */}
            <button
              className="lg:hidden ml-1 p-1"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={22}/> : <Menu size={22}/>}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="lg:hidden bg-forest-900 px-4 py-2 space-y-1">
          {navLinks.map(l => (
            <Link
              key={l.to}
              to={l.to}
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm
                ${isActive(l.to) ? 'bg-forest-600 text-white' : 'text-forest-200 hover:bg-forest-800'}`}
            >
              {l.icon} {l.label}
            </Link>
          ))}
        </div>
      )}
    </nav>
  )
}
