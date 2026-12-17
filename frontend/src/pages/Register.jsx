import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Sprout } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'

export default function Register() {
  const { login } = useAuth()
  const { t } = useLang()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', phone: '', district_id: '' })
  const [districts, setDistricts] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    axios.get(`${API}/auth/districts`).then(r => setDistricts(r.data)).catch(() => {})
  }, [])

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim() || !form.district_id)
      return toast.error('Please fill in all fields')
    setLoading(true)
    try {
      const { data } = await axios.post(`${API}/auth/register`, {
        name: form.name.trim(),
        phone: form.phone.trim(),
        district_id: parseInt(form.district_id),
      })
      login(data.user)
      toast.success(`Welcome, ${data.user.name}`)
      navigate('/start-planting')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-md mx-auto mt-8">
      <div className="card">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Sprout size={24} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-3">Join Green Pledge</h1>
          <p className="text-slate-500 text-sm mt-1">Plant trees, verify 30-day growth, earn rewards</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('yourName')}</label>
            <input className="input" placeholder="Your full name" value={form.name}
                   onChange={set('name')} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('phoneNumber')}</label>
            <input type="tel" className="input" placeholder="10-digit mobile number"
                   value={form.phone} onChange={set('phone')} maxLength={15} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('district')}</label>
            <select className="input" value={form.district_id} onChange={set('district_id')} required>
              <option value="">{t('selectDistrict')}</option>
              {districts.map(d => (
                <option key={d.id} value={d.id}>{d.name} – {d.name_ta}</option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? t('loading') : 'Register & Start Planting'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-4">
          Already registered?{' '}
          <Link to="/login" className="text-emerald-700 hover:underline font-medium">{t('login')}</Link>
        </p>
      </div>
    </div>
  )
}
