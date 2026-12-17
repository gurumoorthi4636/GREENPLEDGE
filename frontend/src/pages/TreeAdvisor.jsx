import { useState, useEffect } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { Sparkles, CloudRain, Send, Trees, Droplets } from 'lucide-react'

export default function TreeAdvisor() {
  const { user } = useAuth()
  const { t, lang } = useLang()

  const [districts, setDistricts] = useState([])
  const [species, setSpecies] = useState([])
  const [selectedDistrict, setSelectedDistrict] = useState(user?.district_id || '')
  const [recommended, setRecommended] = useState([])

  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: lang === 'ta'
        ? 'வணக்கம்! தமிழ்நாட்டில் மரம் நடுவது பற்றிய எந்தக் கேள்வியையும் கேளுங்கள்.'
        : 'Vanakkam! Ask me anything about native trees, soil, or planting in Tamil Nadu.',
    }
  ])
  const [chatLoading, setChatLoading] = useState(false)

  const [selectedSpeciesId, setSelectedSpeciesId] = useState('')
  const [weatherAdvice, setWeatherAdvice] = useState(null)
  const [weatherError, setWeatherError] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)

  useEffect(() => {
    axios.get(`${API}/auth/districts`).then(r => setDistricts(r.data)).catch(() => {})
    axios.get(`${API}/advisor/species`).then(r => {
      setSpecies(r.data)
      if (r.data.length > 0) setSelectedSpeciesId(String(r.data[0].id))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedDistrict) return
    axios.get(`${API}/advisor/species/${selectedDistrict}`)
      .then(r => setRecommended(r.data.recommended_species || []))
      .catch(() => {})
  }, [selectedDistrict])

  const sendChat = async (e) => {
    e.preventDefault()
    if (!question.trim()) return
    const q = question.trim()
    const distName = districts.find(d => String(d.id) === String(selectedDistrict))?.name || ''
    setMessages(m => [...m, { role: 'user', text: q }])
    setQuestion('')
    setChatLoading(true)
    try {
      const { data } = await axios.post(`${API}/advisor/chat`, {
        question: q,
        district: distName,
        lang,
      })
      setMessages(m => [...m, { role: 'bot', text: data.answer }])
    } catch (err) {
      const realErr = err.response?.data?.detail || err.message || 'Unknown error'
      setMessages(m => [...m, { role: 'bot', text: `Error: ${realErr}` }])
    } finally {
      setChatLoading(false)
    }
  }

  const getWateringAdvice = () => {
    const sp = species.find(s => String(s.id) === String(selectedSpeciesId))
    if (!sp) return toast.error('Select a species')
    setWeatherLoading(true)
    setWeatherError('')

    const callApi = async (lat, lng) => {
      try {
        const { data } = await axios.post(`${API}/weather/advice`, {
          lat,
          lng,
          species_en: sp.name_en,
          species_ta: sp.name_ta,
          lang,
        })
        setWeatherAdvice(data)
      } catch (err) {
        const realErr = err.response?.data?.detail || err.message || 'Unknown error'
        setWeatherAdvice(null)
        setWeatherError(realErr)
        toast.error(realErr)
      } finally {
        setWeatherLoading(false)
      }
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => callApi(pos.coords.latitude, pos.coords.longitude),
        () => callApi(13.0827, 80.2707),
        { timeout: 6000 }
      )
    } else {
      callApi(13.0827, 80.2707)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{t('advisor')} &amp; {t('wateringAdvice')}</h1>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <Trees className="text-emerald-700" size={20} />
            <h2 className="font-semibold text-slate-900">
              {lang === 'ta' ? 'மாவட்ட வாரியான மரப் பரிந்துரைகள்' : 'District-Wise Native Trees'}
            </h2>
          </div>

          <select
            className="input"
            value={selectedDistrict}
            onChange={e => setSelectedDistrict(e.target.value)}
          >
            <option value="">{t('selectDistrict')}</option>
            {districts.map(d => (
              <option key={d.id} value={d.id}>
                {d.name} – {d.name_ta}
              </option>
            ))}
          </select>

          <div className="space-y-2.5">
            {recommended.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Select a district to see best drought-tolerant native species.
              </p>
            ) : recommended.map((sp, i) => (
              <div key={sp.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    #{i + 1} {lang === 'ta' ? sp.name_ta : sp.name_en}
                    <span className="text-xs text-slate-500 ml-1">({lang === 'ta' ? sp.name_en : sp.name_ta})</span>
                  </span>
                  <span className="text-xs bg-white border border-slate-200 px-2.5 py-0.5 rounded-full text-emerald-700 font-medium">
                    ~{sp.co2_kg_per_year} kg CO₂/yr
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'ta' ? sp.description_ta : sp.description_en}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <CloudRain className="text-teal-700" size={20} />
            <h2 className="font-semibold text-slate-900">{t('wateringAdvice')}</h2>
          </div>
          <p className="text-xs text-slate-500">
            Fetches live 3-day Open-Meteo weather at your GPS location and asks Gemini whether to water today.
          </p>

          <div className="flex gap-2">
            <select
              className="input"
              value={selectedSpeciesId}
              onChange={e => setSelectedSpeciesId(e.target.value)}
            >
              {species.map(sp => (
                <option key={sp.id} value={sp.id}>{sp.name_en} ({sp.name_ta})</option>
              ))}
            </select>
            <button onClick={getWateringAdvice} disabled={weatherLoading} className="btn-primary whitespace-nowrap text-sm py-2">
              {weatherLoading ? 'Checking…' : t('fetchWeather')}
            </button>
          </div>

          {weatherError && !weatherLoading && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 break-words">
              <strong className="font-semibold block mb-0.5">Error</strong>
              {weatherError}
            </div>
          )}

          {weatherAdvice && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mb-1 flex items-center gap-1.5">
                  <Droplets size={13} /> Gemini Watering Recommendation
                </p>
                <p className="text-sm font-medium">{weatherAdvice.advice}</p>
              </div>
              <p className="text-xs text-slate-500">{weatherAdvice.weather_summary}</p>
              {weatherAdvice.forecast?.dates?.length > 0 && (
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  {weatherAdvice.forecast.dates.map((dt, idx) => (
                    <div key={dt} className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <p className="font-medium text-slate-700">{dt.slice(5)}</p>
                      <p className="text-teal-700 mt-0.5">Rain: {weatherAdvice.forecast.rain_mm[idx]} mm</p>
                      <p className="text-slate-600">Max: {weatherAdvice.forecast.temp_max[idx]}°C</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="text-emerald-700" size={20} />
          <h2 className="font-semibold text-slate-900">{t('askAdvisor')} (Gemini AI)</h2>
        </div>

        <div className="bg-slate-50 rounded-xl p-4 h-64 overflow-y-auto space-y-3 border border-slate-200/80">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm
                ${m.role === 'user'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-800'}`}>
                {m.text}
              </div>
            </div>
          ))}
          {chatLoading && <p className="text-xs text-slate-400">Thinking…</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            'Which tree is good for my dry land in Ramanathapuram?',
            'Best shade tree for school campus in Chennai?',
            'How often should I water a Neem sapling?',
          ].map(q => (
            <button key={q} type="button" onClick={() => setQuestion(q)}
              className="text-xs bg-white text-slate-700 px-3 py-1.5 rounded-full border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 transition-colors">
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={sendChat} className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="Ask about trees, soil, or Tamil Nadu districts…"
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
          <button type="submit" disabled={chatLoading} className="btn-primary text-sm py-2">
            <Send size={15} /> {t('sendQuestion')}
          </button>
        </form>
      </div>
    </div>
  )
}
