import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SYNC_COMPLETE_EVENT, QUEUE_CHANGED_EVENT, getPendingUploads } from '../utils/offlineQueue'
import { syncPendingUploads } from '../utils/offlineSync'
import { VerticalTimeline } from '../components/ProgressTracker'
import { SkeletonCard } from '../components/Skeleton'
import { Plus, Clock, AlertTriangle, Award, Sprout, Wind, MapPin, RefreshCw, UploadCloud } from 'lucide-react'

function statusBadge(p) {
  if (p.status === 'completed') {
    return <span className="badge-completed">Completed</span>
  }
  if (p.status === 'flagged') {
    return (
      <span className="badge-flagged">
        {p.all_checkpoints_done || p.pending_officer_review
          ? 'Completed, pending officer review'
          : 'Flagged'}
      </span>
    )
  }
  return <span className="badge-active">Active</span>
}

export default function MyPlantings() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const [plantings, setPlantings] = useState([])
  const [pendingUploads, setPendingUploads] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.id) return
    const loadPlantings = () => {
      setLoading(true)
      axios.get(`${API}/plantings/user/${user.id}`)
        .then(r => setPlantings(Array.isArray(r.data) ? r.data : []))
        .catch(() => {})
        .finally(() => setLoading(false))
    }
    const loadQueue = () => {
      getPendingUploads().then(items => setPendingUploads(items || []))
    }
    loadPlantings()
    loadQueue()
    window.addEventListener(SYNC_COMPLETE_EVENT, loadPlantings)
    window.addEventListener(SYNC_COMPLETE_EVENT, loadQueue)
    window.addEventListener(QUEUE_CHANGED_EVENT, loadQueue)
    return () => {
      window.removeEventListener(SYNC_COMPLETE_EVENT, loadPlantings)
      window.removeEventListener(SYNC_COMPLETE_EVENT, loadQueue)
      window.removeEventListener(QUEUE_CHANGED_EVENT, loadQueue)
    }
  }, [user?.id])

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('myTrees')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {plantings.length} planting{plantings.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Link to="/start-planting" state={{ fromApp: true }} className="btn-primary py-2 px-4 text-sm">
          <Plus size={16} /> {t('plantTree')}
        </Link>
      </div>

      {pendingUploads.length > 0 && (
        <div className="card border-amber-200 bg-amber-50/40 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-amber-900 flex items-center gap-2">
              <UploadCloud size={16} />
              {lang === 'ta'
                ? `நிலுவையில் உள்ள பதிவேற்றங்கள் (${pendingUploads.length})`
                : `Pending uploads (${pendingUploads.length} waiting)`}
            </h2>
            {navigator.onLine && (
              <button
                type="button"
                onClick={() => syncPendingUploads()}
                className="btn-secondary text-xs py-1 px-3"
              >
                <RefreshCw size={12} /> {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {pendingUploads.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-amber-200/70">
                <span className="text-slate-700 font-medium">
                  {u.type === 'new_planting'
                    ? (lang === 'ta' ? 'புதிய நடவு · நாள் 1' : 'New planting · Day 1')
                    : (lang === 'ta' ? `நடவு #${u.planting_id} · நாள் ${u.day}` : `Planting #${u.planting_id} · Day ${u.day}`)}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  u.status === 'failed' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                }`}>
                  {u.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {plantings.length === 0 ? (
        <div className="card text-center py-14">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
            <Sprout size={24} />
          </div>
          <h2 className="font-semibold text-slate-900">No trees planted yet</h2>
          <p className="text-sm text-slate-500 mt-1 mb-5">Start your first 30-day planting journey today.</p>
          <Link to="/start-planting" state={{ fromApp: true }} className="btn-primary inline-flex">
            {t('startPlanting')}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {plantings.map((p, idx) => (
            <PlantingCard
              key={p.id}
              p={p}
              plantingNum={p.planting_number ?? (plantings.length - idx)}
              pendingDays={pendingUploads.filter(u => Number(u.planting_id) === Number(p.id)).map(u => u.day)}
              lang={lang}
              userId={user?.id}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function PlantingCard({ p, plantingNum, pendingDays = [], lang, userId }) {
  const anchorLabel =
    p.place_name ||
    (p.lat != null && p.lng != null
      ? `${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)}`
      : p.district_name)

  return (
    <div className="card space-y-4 hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-lg font-bold text-slate-900">
              Planting {plantingNum}
            </span>
            {statusBadge(p)}
            {p.tree_guardian_earned && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-semibold">
                <Award size={12} /> {lang === 'ta' ? 'மரக் காவலர்' : 'Tree Guardian'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            {lang === 'ta' ? p.species_name_ta : p.species_name} · {p.district_name}
          </p>
          {(p.owner_name || p.adopter_name) && (
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'ta' ? 'உரிமையாளர்' : 'Owner'}: <span className="font-medium text-slate-700">{p.owner_name}</span>
              {p.adopter_name ? ` · ${lang === 'ta' ? 'தத்தெடுத்தவர்' : 'Adopter'}: ${p.adopter_name}` : ''}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
            <MapPin size={12} className="text-emerald-700 flex-shrink-0" />
            <span>Anchor: {anchorLabel}</span>
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-xs text-slate-400">
            {p.planted_at ? new Date(p.planted_at).toLocaleDateString() : ''}
          </p>
          {p.status === 'active' && (
            <p className="text-xs text-emerald-700 font-medium flex items-center gap-1 justify-end mt-0.5">
              <Clock size={12} /> {p.days_remaining} days left
            </p>
          )}
        </div>
      </div>

      {/* Vertical 3-step timeline (Day 1 -> Day 15 -> Day 30) */}
      <VerticalTimeline planting={p} pendingDays={pendingDays} lang={lang} />

      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <Wind size={13} className="text-emerald-600" />
        <span>~{p.co2_kg_per_year} kg CO₂/year when grown</span>
      </div>

      {p.status === 'flagged' && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
          <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
          <span>
            Completed, pending officer review — a checkpoint photo was taken outside the 50 m anchor radius and added to the fraud detection list.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {p.status === 'completed' && (
          <Link to={`/certificate/${userId}`} className="btn-secondary text-xs py-2 px-4">
            <Award size={14} /> View Certificate
          </Link>
        )}
        <Link to={`/checkpoint/${p.id}`} className="btn-secondary text-xs py-2 px-4">
          Details
        </Link>
      </div>
    </div>
  )
}
