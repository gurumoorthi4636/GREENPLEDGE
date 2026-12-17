import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'
import {
  Shield, CheckCircle2, FastForward, AlertTriangle,
  Bell, CloudSun, Users, ShieldCheck
} from 'lucide-react'

export default function AdminPanel() {
  const { user } = useAuth()
  const { t, lang } = useLang()

  const [stats, setStats] = useState(null)
  const [pendingVouchers, setPendingVouchers] = useState([])
  const [slabs, setSlabs] = useState([])
  const [flagged, setFlagged] = useState([])
  const [demoPlantings, setDemoPlantings] = useState([])
  const [retentionList, setRetentionList] = useState([])
  const [weatherAlerts, setWeatherAlerts] = useState([])
  const [sendingUid, setSendingUid] = useState(null)
  const [sendingBulk, setSendingBulk] = useState(false)
  const [confirmBulk, setConfirmBulk] = useState(false)
  const [checkingWeather, setCheckingWeather] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadAll = () => {
    if (!user) return
    Promise.all([
      axios.get(`${API}/admin/stats?admin_id=${user.id}`),
      axios.get(`${API}/vouchers/admin/pending`),
      axios.get(`${API}/vouchers/slabs`),
      axios.get(`${API}/admin/flagged?admin_id=${user.id}`),
      axios.get(`${API}/notifications/demo/plantings`),
      axios.get(`${API}/retention/risk`).catch(() => ({ data: [] })),
      axios.get(`${API}/weather/alerts`).catch(() => ({ data: [] })),
    ])
      .then(([st, pv, sl, fl, dp, rt, wa]) => {
        setStats(st.data)
        setPendingVouchers(pv.data)
        setSlabs(sl.data)
        setFlagged(fl.data)
        setDemoPlantings(dp.data)
        setRetentionList(Array.isArray(rt.data) ? rt.data : [])
        setWeatherAlerts(Array.isArray(wa.data) ? wa.data : [])
      })
      .finally(() => setLoading(false))
  }

  useEffect(loadAll, [user])

  const approveVoucher = async (id) => {
    try {
      await axios.post(`${API}/vouchers/admin/approve/${id}?admin_id=${user.id}`)
      toast.success('Voucher approved')
      loadAll()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Approval failed')
    }
  }

  const updateSlab = async (slab) => {
    try {
      await axios.put(`${API}/admin/slabs/${slab.id}?admin_id=${user.id}`, {
        trees_needed: parseInt(slab.trees_needed),
        rupees: parseInt(slab.rupees),
      })
      toast.success('Reward slab updated')
      loadAll()
    } catch {
      toast.error('Failed to update slab')
    }
  }

  const fastForward = async (plantingId, days) => {
    try {
      const { data } = await axios.post(`${API}/notifications/demo/fast-forward`, {
        planting_id: plantingId,
        days,
      })
      toast.success(data.message)
      loadAll()
    } catch {
      toast.error('Fast-forward failed')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={4} />
      </div>
    )
  }

  const sendReminder = async (userId) => {
    setSendingUid(userId)
    try {
      const { data } = await axios.post(`${API}/retention/remind`, { user_id: userId, lang })
      toast.success(data.message)
    } catch {
      toast.error(lang === 'ta' ? 'நினைவூட்டல் அனுப்ப முடியவில்லை' : 'Failed to send reminder')
    } finally {
      setSendingUid(null)
    }
  }

  const sendAllHighRisk = async () => {
    setSendingBulk(true)
    try {
      const { data } = await axios.post(`${API}/retention/remind`, { all_high_risk: true, lang })
      toast.success(data.message)
      setConfirmBulk(false)
    } catch {
      toast.error(lang === 'ta' ? 'நினைவூட்டல்கள் அனுப்ப முடியவில்லை' : 'Bulk reminder failed')
    } finally {
      setSendingBulk(false)
    }
  }

  const runWeatherCheck = async () => {
    setCheckingWeather(true)
    try {
      const { data } = await axios.post(`${API}/weather/check-alerts`, { lang })
      toast.success(
        lang === 'ta'
          ? `${data.districts_checked} மாவட்டங்கள் சரிபார்க்கப்பட்டன · ${data.alerts_sent} எச்சரிக்கைகள்`
          : `Checked ${data.districts_checked} districts · ${data.alerts_sent} alert(s) sent`
      )
      loadAll()
    } catch {
      toast.error(lang === 'ta' ? 'வானிலை சோதனை தோல்வியுற்றது' : 'Weather check failed')
    } finally {
      setCheckingWeather(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="text-emerald-700" size={22} />
          <h1 className="text-2xl font-bold text-slate-900">Officer {t('admin')} Panel</h1>
        </div>
        <Link to="/officer-dashboard" className="btn-primary text-xs py-2 px-4">
          <ShieldCheck size={15} />
          <span>{t('officerDashboard')}</span>
        </Link>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card"><p className="text-xs text-slate-500">Users</p><p className="text-2xl font-bold text-slate-900 mt-1">{stats.users}</p></div>
          <div className="card"><p className="text-xs text-slate-500">Completed Trees</p><p className="text-2xl font-bold text-emerald-700 mt-1">{stats.completed}</p></div>
          <div className="card"><p className="text-xs text-slate-500">Pending Vouchers</p><p className="text-2xl font-bold text-amber-600 mt-1">{stats.pending_vouchers}</p></div>
          <div className="card"><p className="text-xs text-slate-500">Flagged Plantings</p><p className="text-2xl font-bold text-red-600 mt-1">{stats.flagged}</p></div>
        </div>
      )}

      <div className="card space-y-3">
        <h2 className="font-semibold text-slate-900">Pending Voucher Approvals</h2>
        {pendingVouchers.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">No pending vouchers.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingVouchers.map(v => (
              <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-slate-900">{v.user_name} ({v.district})</p>
                  <p className="text-xs text-slate-500">
                    Code: <span className="font-mono font-semibold text-slate-700">{v.voucher_code}</span> · {v.trees_needed} trees · ₹{v.rupees}
                  </p>
                </div>
                <button onClick={() => approveVoucher(v.id)} className="btn-primary text-xs py-1.5 px-3.5">
                  <CheckCircle2 size={14} /> Approve
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold text-slate-900">Editable Reward Slabs</h2>
        <div className="space-y-2.5">
          {slabs.map((slab, idx) => (
            <div key={slab.id} className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                className="input w-28"
                value={slab.trees_needed}
                onChange={e => {
                  const copy = [...slabs]
                  copy[idx].trees_needed = e.target.value
                  setSlabs(copy)
                }}
              />
              <span className="text-sm text-slate-500">trees = ₹</span>
              <input
                type="number"
                className="input w-28"
                value={slab.rupees}
                onChange={e => {
                  const copy = [...slabs]
                  copy[idx].rupees = e.target.value
                  setSlabs(copy)
                }}
              />
              <button onClick={() => updateSlab(slab)} className="btn-secondary text-xs py-2 px-4">Save</button>
            </div>
          ))}
        </div>
      </div>

      <div className="card border-l-4 border-l-amber-500 space-y-3">
        <div className="flex items-center gap-2">
          <FastForward className="text-amber-600" size={19} />
          <h2 className="font-semibold text-slate-900">{t('demoPanel')}</h2>
        </div>
        <p className="text-xs text-slate-500">
          Simulate Day 15 or Day 30 during a live demo so checkpoint uploads unlock immediately.
        </p>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {demoPlantings.slice(0, 10).map(p => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-xl text-xs border border-slate-200/70">
              <span className="text-slate-700">#{p.id} · {p.user_name} · {p.species_name} ({p.district}) — offset: {p.demo_offset_days || 0}d</span>
              <div className="flex gap-1.5">
                <button onClick={() => fastForward(p.id, 15)} className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-lg font-medium">
                  Day 15
                </button>
                <button onClick={() => fastForward(p.id, 30)} className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-medium">
                  Day 30
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature 1: Planter Retention Table */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="text-emerald-700" size={18} />
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'நடுநர் தக்கவைப்பு கணிப்பு (Planter Retention)' : 'Planter Retention Risk'}
            </h2>
          </div>
          {!confirmBulk ? (
            <button
              type="button"
              onClick={() => setConfirmBulk(true)}
              disabled={sendingBulk || retentionList.filter(r => r.risk_level === 'high').length === 0}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <Bell size={13} />
              {lang === 'ta' ? 'அதிக ஆபத்து உள்ளவர்களுக்கு அனுப்பு' : 'Send to all high-risk users'}
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 text-xs">
              <span className="text-amber-900 font-medium">
                {lang === 'ta'
                  ? `அனைத்து ${retentionList.filter(r => r.risk_level === 'high').length} பேருக்கும் அனுப்பவா?`
                  : `Send to ${retentionList.filter(r => r.risk_level === 'high').length} high-risk users?`}
              </span>
              <button type="button" onClick={sendAllHighRisk} disabled={sendingBulk} className="btn-primary text-xs py-1 px-2.5">
                {sendingBulk ? 'Sending…' : (lang === 'ta' ? 'ஆம்' : 'Confirm')}
              </button>
              <button type="button" onClick={() => setConfirmBulk(false)} className="text-slate-600 hover:text-slate-900 px-1.5">
                {lang === 'ta' ? 'ரத்து' : 'Cancel'}
              </button>
            </div>
          )}
        </div>

        {retentionList.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            {lang === 'ta' ? 'தரவுகள் இல்லை.' : 'No retention data available.'}
          </p>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 uppercase border-b border-slate-100">
                  <th className="text-left pb-2">{lang === 'ta' ? 'பெயர்' : 'Planter'}</th>
                  <th className="text-left pb-2">{lang === 'ta' ? 'மாவட்டம்' : 'District'}</th>
                  <th className="text-right pb-2">{lang === 'ta' ? 'நடவுகள்' : 'Started / Done'}</th>
                  <th className="text-right pb-2">{lang === 'ta' ? 'ஆபத்து' : 'Risk'}</th>
                  <th className="text-right pb-2">{lang === 'ta' ? 'செயல்' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {retentionList.slice(0, 20).map((r) => (
                  <tr key={r.user_id}>
                    <td className="py-2 font-medium text-slate-800">{r.name}</td>
                    <td className="py-2 text-slate-600">{r.district}</td>
                    <td className="py-2 text-right tabular-nums">{r.plantings_started} / {r.plantings_completed}</td>
                    <td className="py-2 text-right">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${
                        r.risk_level === 'high'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : r.risk_level === 'medium'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {r.risk_pct}% ({r.risk_level})
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={sendingUid === r.user_id}
                        onClick={() => sendReminder(r.user_id)}
                        className="btn-secondary text-[11px] py-1 px-2.5"
                      >
                        {sendingUid === r.user_id ? '…' : (lang === 'ta' ? 'நினைவூட்டு' : 'Send reminder')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Feature 2: Tree Health Alerts */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudSun className="text-amber-600" size={18} />
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'மர ஆரோக்கிய எச்சரிக்கைகள் (Tree Health Alerts)' : 'Tree Health Alerts'}
            </h2>
          </div>
          <button
            type="button"
            onClick={runWeatherCheck}
            disabled={checkingWeather}
            className="btn-primary text-xs py-1.5 px-3.5"
          >
            <CloudSun size={14} />
            <span>{checkingWeather ? (lang === 'ta' ? 'சரிபார்க்கிறது…' : 'Checking…') : (lang === 'ta' ? 'வானிலை சோதனை இயக்கு' : 'Run weather check')}</span>
          </button>
        </div>

        {weatherAlerts.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            {lang === 'ta' ? 'இன்னும் எச்சரிக்கைகள் அனுப்பப்படவில்லை.' : 'No weather alerts sent yet.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs max-h-56 overflow-y-auto">
            {weatherAlerts.slice(0, 15).map((a) => (
              <div key={a.id} className="py-2.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{a.district_name}</span>
                  <span className="text-[11px] text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                </div>
                <p className="text-amber-800 font-medium">{a.reason}</p>
                <p className="text-slate-600">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {flagged.length > 0 && (
        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-red-600" size={18} />
            <h2 className="font-semibold text-slate-900">Flagged Plantings ({flagged.length})</h2>
          </div>
          <div className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
            {flagged.slice(0, 15).map(f => (
              <div key={f.id} className="py-2 flex justify-between items-center">
                <span className="text-slate-700">#{f.id} · {f.user_name} · {f.species} ({f.district})</span>
                <span className="badge-flagged">Location &gt; 50m</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
