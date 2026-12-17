import { useState, useEffect } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import VoucherCard from '../components/VoucherCard'
import { SkeletonCard } from '../components/Skeleton'
import { Award, CheckCircle2 } from 'lucide-react'

export default function Vouchers() {
  const { user } = useAuth()
  const { t } = useLang()
  const [data, setData] = useState(null)
  const [slabs, setSlabs] = useState([])
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState(false)

  useEffect(() => {
    if (!user) return
    Promise.all([
      axios.get(`${API}/vouchers/user/${user.id}`),
      axios.get(`${API}/vouchers/slabs`),
    ])
      .then(([uRes, sRes]) => {
        setData(uRes.data)
        setSlabs(sRes.data)
      })
      .finally(() => setLoading(false))
  }, [user])

  const claim = async () => {
    setClaiming(true)
    try {
      const r = await axios.post(`${API}/vouchers/claim/${user.id}`)
      toast.success(`Voucher created: ${r.data.voucher_code} (₹${r.data.rupees})`)
      const refreshed = await axios.get(`${API}/vouchers/user/${user.id}`)
      setData(refreshed.data)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Error claiming voucher')
    } finally {
      setClaiming(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-xl mx-auto space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={4} />
      </div>
    )
  }
  if (!data) return null

  const { completed_count, current_slab, next_slab, trees_to_next, vouchers } = data

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{t('vouchers')}</h1>

      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-3xl font-bold text-emerald-700">{completed_count}</p>
            <p className="text-sm text-slate-500">{t('treesPlanted')}</p>
          </div>
          {next_slab && (
            <div className="text-right">
              <p className="text-xs text-slate-500">{t('nextReward')}</p>
              <p className="text-2xl font-bold text-slate-900">{trees_to_next} more</p>
              <p className="text-xs text-emerald-700 font-medium">for ₹{next_slab.rupees}</p>
            </div>
          )}
        </div>

        {next_slab && (
          <div>
            <div className="flex justify-between text-xs text-slate-500 mb-1.5">
              <span>{completed_count} trees</span>
              <span>{next_slab.trees_needed} trees needed</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5">
              <div
                className="bg-emerald-600 h-2.5 rounded-full transition-all"
                style={{ width: `${Math.min(100, (completed_count / next_slab.trees_needed) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {current_slab && (
          <button
            onClick={claim}
            disabled={claiming || vouchers.some(v => v.slab_id === current_slab.id)}
            className="btn-primary w-full"
          >
            {claiming ? 'Claiming…' : `Claim ₹${current_slab.rupees} Voucher`}
          </button>
        )}
      </div>

      {vouchers.length > 0 ? (
        <div className="space-y-4">
          <h2 className="font-semibold text-slate-800">Your Vouchers</h2>
          {vouchers.map(v => (
            <VoucherCard key={v.id} voucher={v} next_slab={next_slab} trees_to_next={trees_to_next} />
          ))}
        </div>
      ) : (
        <div className="card text-center py-10">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Award size={22} />
          </div>
          <p className="text-sm text-slate-600 font-medium">No vouchers earned yet</p>
          <p className="text-xs text-slate-400 mt-1">Complete 25 trees to unlock your first ₹100 government voucher.</p>
        </div>
      )}

      <div className="card">
        <h2 className="font-semibold text-slate-900 mb-3">Reward Slabs</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-400 uppercase border-b border-slate-100">
              <th className="text-left pb-2">Trees Completed</th>
              <th className="text-right pb-2">Reward</th>
              <th className="text-right pb-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {slabs.map(slab => (
              <tr key={slab.id}>
                <td className="py-2.5 font-medium text-slate-800">{slab.trees_needed} trees</td>
                <td className="py-2.5 text-right font-semibold text-emerald-700">₹{slab.rupees}</td>
                <td className="py-2.5 text-right">
                  {completed_count >= slab.trees_needed
                    ? <span className="badge-approved"><CheckCircle2 size={12} /> Eligible</span>
                    : <span className="text-slate-400 text-xs">{slab.trees_needed - completed_count} to go</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
