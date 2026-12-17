import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'
import { ExternalLink, MapPin, PhoneCall, Trees, Sprout, Info } from 'lucide-react'

export default function NurseryFinder() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const [links, setLinks] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('detecting')

  useEffect(() => {
    const fetchLinks = (lat = null, lng = null) => {
      axios.post(`${API}/nursery/links`, {
        lat,
        lng,
        district: user?.district_name || 'Tamil Nadu',
      }).then(r => setLinks(r.data)).catch(() => {})
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          setGpsStatus('ok')
          fetchLinks(pos.coords.latitude, pos.coords.longitude)
        },
        () => {
          setGpsStatus('fallback')
          fetchLinks()
        },
        { timeout: 6000 }
      )
    } else {
      setGpsStatus('fallback')
      fetchLinks()
    }
  }, [user])

  if (!links) return <div className="max-w-2xl mx-auto"><SkeletonCard rows={5} /></div>

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('getSaplings')}</h1>
        <p className="text-sm text-slate-500 mt-1">
          Find free or subsidised native saplings from Tamil Nadu government nurseries.
        </p>
      </div>

      <div className="flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-900">
        <Info size={18} className="text-emerald-700 flex-shrink-0 mt-0.5" />
        <span>{lang === 'ta' ? links.tip_ta : links.tip_en}</span>
      </div>

      <div className="space-y-3">
        <a
          href={links.forest_dept.url}
          target="_blank"
          rel="noopener noreferrer"
          className="card flex items-center justify-between hover:border-emerald-300 hover:shadow-md group"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <Sprout size={19} />
            </div>
            <div>
              <p className="font-semibold text-slate-900 group-hover:text-emerald-800">
                {lang === 'ta' ? links.forest_dept.label_ta : links.forest_dept.label_en}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'ta' ? links.forest_dept.note_ta : links.forest_dept.note_en}
              </p>
            </div>
          </div>
          <ExternalLink className="text-slate-400 group-hover:text-emerald-700 flex-shrink-0" size={18} />
        </a>

        <a
          href={links.green_tn.url}
          target="_blank"
          rel="noopener noreferrer"
          className="card flex items-center justify-between hover:border-emerald-300 hover:shadow-md group"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <Trees size={19} />
            </div>
            <div>
              <p className="font-semibold text-slate-900 group-hover:text-emerald-800">
                {lang === 'ta' ? links.green_tn.label_ta : links.green_tn.label_en}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Green Tamil Nadu Mission Nursery Portal</p>
            </div>
          </div>
          <ExternalLink className="text-slate-400 group-hover:text-emerald-700 flex-shrink-0" size={18} />
        </a>

        <a
          href={links.maps.url}
          target="_blank"
          rel="noopener noreferrer"
          className="card flex items-center justify-between hover:border-emerald-300 hover:shadow-md group"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <MapPin size={19} />
            </div>
            <div>
              <p className="font-semibold text-slate-900 group-hover:text-emerald-800">
                {lang === 'ta' ? links.maps.label_ta : links.maps.label_en}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {gpsStatus === 'ok'
                  ? 'Using your live GPS coordinates'
                  : 'Searching Tamil Nadu district nurseries on Google Maps'}
              </p>
            </div>
          </div>
          <ExternalLink className="text-slate-400 group-hover:text-emerald-700 flex-shrink-0" size={18} />
        </a>
      </div>

      <div className="card flex items-center gap-4 bg-slate-50">
        <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center flex-shrink-0">
          <PhoneCall size={20} />
        </div>
        <div>
          <p className="font-semibold text-slate-900 text-sm">
            Toll-Free Helpline: <span className="font-mono">{links.toll_free}</span>
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'ta'
              ? 'அரசு நர்சரிகளில் பல மரக்கன்றுகள் இலவசமாக கிடைக்கின்றன.'
              : 'Many native saplings are available free of cost from government nurseries.'}
          </p>
        </div>
      </div>
    </div>
  )
}
