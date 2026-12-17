import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'
import { Wind, Trees, Info } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'

export default function CO2Impact() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const [userCo2, setUserCo2] = useState(null)
  const [stateCo2, setStateCo2] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      user ? axios.get(`${API}/co2/user/${user.id}`) : Promise.resolve({ data: null }),
      axios.get(`${API}/co2/state`),
    ])
      .then(([uRes, sRes]) => {
        setUserCo2(uRes.data)
        setStateCo2(sRes.data)
      })
      .finally(() => setLoading(false))
  }, [user])

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={5} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{t('co2')}</h1>

      <div className="grid md:grid-cols-2 gap-4">
        {userCo2 && (
          <div className="card border-l-4 border-l-emerald-700">
            <div className="flex items-center gap-2.5 text-emerald-700 mb-2">
              <Wind size={20} />
              <h2 className="font-semibold text-slate-900">
                {lang === 'ta' ? 'உங்கள் CO₂ தாக்கம்' : 'Your Personal CO₂ Impact'}
              </h2>
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              ~{userCo2.co2_kg_per_year}{' '}
              <span className="text-sm font-normal text-slate-500">kg CO₂/year</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              {lang === 'ta'
                ? `${userCo2.tree_count} முழுமையடைந்த மரங்களிலிருந்து`
                : `Approximate absorption from your ${userCo2.tree_count} completed trees`}
            </p>
          </div>
        )}

        {stateCo2 && (
          <div className="card border-l-4 border-l-teal-600">
            <div className="flex items-center gap-2.5 text-teal-700 mb-2">
              <Trees size={20} />
              <h2 className="font-semibold text-slate-900">
                {lang === 'ta' ? 'தமிழ்நாடு மொத்த தாக்கம்' : 'Tamil Nadu State Total'}
              </h2>
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              ~{Math.round(stateCo2.total_co2_kg).toLocaleString('en-IN')}{' '}
              <span className="text-sm font-normal text-slate-500">kg CO₂/year</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              {stateCo2.total_trees.toLocaleString('en-IN')} completed trees across Tamil Nadu
            </p>
          </div>
        )}
      </div>

      {stateCo2 && (
        <div className="flex items-start gap-2.5 bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600">
          <Info size={16} className="text-emerald-700 flex-shrink-0 mt-0.5" />
          <span>{lang === 'ta' ? stateCo2.disclaimer_ta : stateCo2.disclaimer_en}</span>
        </div>
      )}

      {userCo2?.breakdown?.length > 0 && (
        <div className="card">
          <h3 className="font-semibold text-slate-900 mb-3">Your Species Breakdown</h3>
          <div className="divide-y divide-slate-100">
            {userCo2.breakdown.map(b => (
              <div key={b.name_en} className="py-2.5 flex items-center justify-between text-sm">
                <span className="text-slate-700">{lang === 'ta' ? b.name_ta : b.name_en} ({b.count} trees)</span>
                <span className="font-semibold text-emerald-700">~{b.total_co2} kg/yr</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {stateCo2?.top_species?.length > 0 && (
        <div className="card">
          <h3 className="font-semibold text-slate-900 mb-4">Top CO₂ Absorbing Species (Tamil Nadu)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={stateCo2.top_species} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis type="category" dataKey={lang === 'ta' ? 'name_ta' : 'name_en'} width={110} tick={{ fontSize: 12, fill: '#334155' }} />
              <Tooltip formatter={(v) => [`${v} kg/yr`, 'CO₂ Absorbed']} />
              <Bar dataKey="co2_contribution" fill="#15803d" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
