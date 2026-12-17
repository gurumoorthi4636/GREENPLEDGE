import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Trees } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'

export default function Login() {
  const { login } = useAuth()
  const { t } = useLang()
  const navigate = useNavigate()
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!phone.trim()) return toast.error('Please enter your phone number')
    setLoading(true)
    try {
      const { data } = await axios.post(`${API}/auth/login`, { phone: phone.trim() })
      login(data.user)
      toast.success(`Welcome back, ${data.user.name}`)
      navigate('/my-trees')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-md mx-auto mt-8">
      <div className="card">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Trees size={24} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-3">{t('appName')}</h1>
          <p className="text-slate-500 text-sm mt-1">{t('login')} to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t('phoneNumber')}
            </label>
            <input
              type="tel"
              className="input"
              placeholder="98XXXXXXXX"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              maxLength={15}
              required
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? t('loading') : t('login')}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-4">
          New here?{' '}
          <Link to="/register" className="text-emerald-700 hover:underline font-medium">
            {t('register')}
          </Link>
        </p>

        <div className="mt-6 p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl">
          <p className="text-xs text-slate-500 font-medium mb-2">Demo login shortcuts:</p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Admin Officer', phone: '9000000001' },
              { label: 'Officer 2', phone: '9000000002' },
            ].map(d => (
              <button
                key={d.phone}
                type="button"
                onClick={() => setPhone(d.phone)}
                className="text-xs bg-white border border-slate-200 text-slate-700
                           rounded-lg px-3 py-1.5 hover:bg-emerald-50 hover:border-emerald-300 transition-colors"
              >
                {d.label} ({d.phone})
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
