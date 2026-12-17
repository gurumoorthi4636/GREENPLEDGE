import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import {
  ShieldCheck, AlertTriangle, Download, ArrowLeft, CheckCircle2,
  XCircle, Eye, MapPin, Sparkles
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'

export default function OfficerDashboard() {
  const { user } = useAuth()
  const { lang } = useLang()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [notes, setNotes] = useState({})
  const [submittingId, setSubmittingId] = useState(null)

  const loadDashboard = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await axios.get(`${API}/officer/dashboard`, {
        params: { admin_id: user.id, lang },
      })
      setData(res.data)
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Could not load Officer Dashboard')
    } finally {
      setLoading(false)
    }
  }, [user?.id, lang])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const submitDecision = async (plantingId, decision) => {
    setSubmittingId(plantingId)
    try {
      const res = await axios.post(`${API}/officer/review`, {
        admin_id: user.id,
        planting_id: plantingId,
        decision,
        note: notes[plantingId] || '',
      })
      toast.success(res.data.message)
      await loadDashboard()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save decision')
    } finally {
      setSubmittingId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={5} />
      </div>
    )
  }

  if (errorMsg || !data) {
    return (
      <div className="card text-center py-12 space-y-3">
        <AlertTriangle size={28} className="mx-auto text-red-600" />
        <p className="text-sm font-semibold text-slate-900">{errorMsg || 'Dashboard unavailable'}</p>
        <Link to="/admin" className="btn-secondary inline-flex text-xs py-2 px-4">
          <ArrowLeft size={14} /> {lang === 'ta' ? 'நிர்வாகப் பக்கத்திற்குத் திரும்பு' : 'Back to Admin Panel'}
        </Link>
      </div>
    )
  }

  const bandStyles = {
    green: 'bg-emerald-50/70 border-emerald-300 text-emerald-950',
    yellow: 'bg-amber-50/70 border-amber-300 text-amber-950',
    red: 'bg-red-50/70 border-red-300 text-red-950',
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ShieldCheck size={20} />
            </span>
            {lang === 'ta' ? 'அலுவலர் டாஷ்போர்டு' : 'Officer Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'ta'
              ? 'மாவட்ட ஆரோக்கிய மதிப்பெண்கள், மோசடி ஆய்வு மற்றும் வாராந்திர அறிக்கை.'
              : 'District health scores, flagged planting reviews, and weekly PDF summary.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`${API}/officer/weekly-report?admin_id=${user.id}&lang=${lang}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary text-xs py-2 px-4"
          >
            <Download size={14} />
            {lang === 'ta' ? 'வாராந்திர அறிக்கை (PDF)' : 'Download weekly report'}
          </a>
          <Link to="/admin" className="btn-secondary text-xs py-2 px-3.5">
            <ArrowLeft size={14} />
            {lang === 'ta' ? 'நிர்வாகம்' : 'Admin Panel'}
          </Link>
        </div>
      </div>

      {/* District Health Score Cards */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          {lang === 'ta' ? 'மாவட்ட ஆரோக்கிய மதிப்பெண்கள் (38)' : 'District Health Scores (38 Districts)'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.districts.map((d) => (
            <div key={d.district_id} className={`rounded-2xl border p-4 space-y-2.5 ${bandStyles[d.band] || bandStyles.yellow}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-sm flex items-center gap-1.5">
                  <MapPin size={14} />
                  {lang === 'ta' ? d.district_ta : d.district}
                </p>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white/90 border border-current/20">
                  {d.health_score}/100
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-white/80 rounded-xl p-2 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">{lang === 'ta' ? 'உயிர்வாழ்வு' : 'Survival'}</p>
                  <p className="font-bold">{d.survival_pct}%</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{lang === 'ta' ? 'கொடியிட்டவை' : 'Flagged'}</p>
                  <p className="font-bold">{d.flagged_checkpoints}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">{lang === 'ta' ? 'தாமதம்' : 'Overdue'}</p>
                  <p className="font-bold">{d.overdue_uploads}</p>
                </div>
              </div>

              {d.band === 'red' && d.gemini_summary && (
                <div className="p-2.5 rounded-xl bg-white border border-red-200 text-xs text-slate-800 space-y-1">
                  <p className="font-semibold text-red-700 flex items-center gap-1">
                    <Sparkles size={12} /> {lang === 'ta' ? 'AI சுருக்கம் & பரிந்துரை' : 'AI Summary & Action'}
                  </p>
                  <p className="leading-relaxed whitespace-pre-line">{d.gemini_summary}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Fraud Review List */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <AlertTriangle size={18} className="text-red-600" />
            {lang === 'ta' ? 'மோசடி ஆய்வுப் பட்டியல்' : 'Fraud Review List'} ({data.fraud_reviews.length})
          </h2>
        </div>

        {data.fraud_reviews.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            {lang === 'ta' ? 'ஆய்வுக்காகக் கொடியிடப்பட்ட நடவுகள் இல்லை.' : 'No flagged plantings pending review.'}
          </div>
        ) : (
          <div className="space-y-4">
            {data.fraud_reviews.map((item) => (
              <div key={item.planting_id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-slate-900">
                      #{item.planting_id} · {item.user_name} · {lang === 'ta' ? item.species_name_ta : item.species_name} ({lang === 'ta' ? item.district_name_ta : item.district_name})
                    </p>
                    <p className="text-xs text-red-700 font-medium mt-0.5">
                      {item.reasons.join(' · ')}
                    </p>
                  </div>
                  {item.latest_review && (
                    <span className="badge-pending">
                      {lang === 'ta' ? 'முடிவு' : 'Reviewed'}: {item.latest_review.decision}
                    </span>
                  )}
                </div>

                {item.photos?.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {item.photos.map((ph) => (
                      <div key={ph.id} className="text-center">
                        <img
                          src={`${API}${ph.photo_url}`}
                          alt={`Day ${ph.day}`}
                          className={`w-20 h-20 object-cover rounded-lg border-2 ${
                            ph.location_ok ? 'border-emerald-300' : 'border-red-400'
                          }`}
                        />
                        <p className="text-[10px] text-slate-600 mt-0.5">Day {ph.day}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    className="input py-1.5 text-xs flex-1"
                    placeholder={lang === 'ta' ? 'அலுவலர் குறிப்பு (விருப்பம்)...' : 'Officer note (optional)...'}
                    value={notes[item.planting_id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [item.planting_id]: e.target.value }))}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submittingId === item.planting_id}
                      onClick={() => submitDecision(item.planting_id, 'approve')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium"
                    >
                      <CheckCircle2 size={13} /> {lang === 'ta' ? 'அனுமதி' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingId === item.planting_id}
                      onClick={() => submitDecision(item.planting_id, 'reject')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                    >
                      <XCircle size={13} /> {lang === 'ta' ? 'நிராகரி' : 'Reject'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingId === item.planting_id}
                      onClick={() => submitDecision(item.planting_id, 'needs_visit')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                    >
                      <Eye size={13} /> {lang === 'ta' ? 'கள ஆய்வு தேவை' : 'Needs visit'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
