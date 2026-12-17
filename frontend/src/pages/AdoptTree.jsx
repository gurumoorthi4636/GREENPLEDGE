import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import toast from 'react-hot-toast'
import { HeartHandshake, MapPin, Calendar, Award, Camera, Sprout, UserCheck } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { API } from '../config'
import { SkeletonCard } from '../components/Skeleton'

export default function AdoptTree() {
  const { user } = useAuth()
  const { lang } = useLang()
  const [openList, setOpenList] = useState([])
  const [myData, setMyData] = useState({ adopted_plantings: [], tree_guardian_count: 0, tree_guardian_badges: [] })
  const [loading, setLoading] = useState(true)
  const [adoptingId, setAdoptingId] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const openReq = axios.get(`${API}/adoptions/open`)
      const myReq = user?.id ? axios.get(`${API}/adoptions/my/${user.id}`) : Promise.resolve({ data: { adopted_plantings: [], tree_guardian_count: 0, tree_guardian_badges: [] } })
      const [openRes, myRes] = await Promise.all([openReq, myReq])
      setOpenList(Array.isArray(openRes.data) ? openRes.data : [])
      setMyData(myRes.data || { adopted_plantings: [], tree_guardian_count: 0, tree_guardian_badges: [] })
    } catch {
      toast.error(lang === 'ta' ? 'தத்தெடுப்பு பட்டியலை ஏற்ற முடியவில்லை' : 'Could not load open trees for adoption')
    } finally {
      setLoading(false)
    }
  }, [user?.id, lang])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleAdopt = async (adoptionId) => {
    if (!user?.id) {
      toast.error(lang === 'ta' ? 'தத்தெடுக்க முதலில் உள்நுழையவும்' : 'Please login first to adopt a tree')
      return
    }
    setAdoptingId(adoptionId)
    try {
      const { data } = await axios.post(`${API}/adoptions/${adoptionId}/adopt`, {
        adopter_id: user.id,
      })
      toast.success(data.message || (lang === 'ta' ? 'மரம் தத்தெடுக்கப்பட்டது!' : 'Tree adopted!'))
      await loadData()
    } catch (err) {
      toast.error(err.response?.data?.detail || (lang === 'ta' ? 'தத்தெடுக்க முடியவில்லை' : 'Could not adopt tree'))
    } finally {
      setAdoptingId(null)
    }
  }

  const activeAdopted = (myData.adopted_plantings || []).find((a) => a.planting_status === 'active')

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={4} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <HeartHandshake size={20} />
            </span>
            {lang === 'ta' ? 'மரம் தத்தெடுப்பு' : 'Adopt a Tree'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {lang === 'ta'
              ? 'பிறர் நட்ட மரக்கன்றை தத்தெடுத்து நாள் 15 & நாள் 30 பராமரிப்பைத் தொடருங்கள்.'
              : 'Adopt an open sapling and upload its Day 15 and Day 30 verification photos.'}
          </p>
        </div>

        {user && myData.tree_guardian_count > 0 && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <Award size={16} className="text-emerald-700" />
            <span>
              {lang === 'ta'
                ? `மரக் காவலர் விருது × ${myData.tree_guardian_count}`
                : `Tree Guardian × ${myData.tree_guardian_count}`}
            </span>
          </div>
        )}
      </div>

      {/* Currently Adopted Planting + Tree Guardian Badges */}
      {user && (myData.adopted_plantings || []).length > 0 && (
        <div className="card space-y-3 border-emerald-200">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <UserCheck size={17} className="text-emerald-700" />
            {lang === 'ta' ? 'நீங்கள் தத்தெடுத்த மரங்கள்' : 'Your Adopted Trees'}
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {myData.adopted_plantings.map((a) => (
              <div key={a.adoption_id} className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-slate-900">
                      {lang === 'ta' ? a.species_name_ta : a.species_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.district_name} · {lang === 'ta' ? 'உரிமையாளர்' : 'Owner'}: {a.owner_name}
                    </p>
                  </div>
                  {a.tree_guardian_badge ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-semibold">
                      <Award size={12} /> {lang === 'ta' ? 'மரக் காவலர்' : 'Tree Guardian'}
                    </span>
                  ) : (
                    <span className="badge-active">{a.planting_status}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/checkpoint/${a.planting_id}`} className="btn-primary text-xs py-1.5 px-3">
                    <Camera size={13} />
                    {lang === 'ta' ? 'படம் பதிவேற்று / விவரம்' : 'Upload Checkpoint / Details'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Open Plantings List */}
      {openList.length === 0 ? (
        <div className="card text-center py-12 space-y-2">
          <Sprout size={28} className="mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-800">
            {lang === 'ta' ? 'தற்போது தத்தெடுக்க திறந்த மரங்கள் இல்லை' : 'No trees open for adoption right now'}
          </p>
          <p className="text-xs text-slate-500">
            {lang === 'ta'
              ? 'உரிமையாளர்கள் தங்கள் மரக்கன்றுகளை தத்தெடுக்கத் திறந்தவுடன் இங்கே தோன்றும்.'
              : 'When planters mark an active sapling open for adoption, it will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {openList.map((item) => {
            const isOwner = user?.id === item.owner_id
            const disabled = Boolean(activeAdopted) || isOwner || adoptingId === item.adoption_id
            return (
              <div key={item.adoption_id} className="card flex flex-col gap-3">
                {item.day1_photo_url ? (
                  <img
                    src={`${API}${item.day1_photo_url}`}
                    alt={item.species_name}
                    className="w-full h-44 object-cover rounded-xl border border-slate-200 bg-slate-100"
                  />
                ) : (
                  <div className="w-full h-44 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700">
                    <Sprout size={32} />
                  </div>
                )}

                <div className="space-y-1 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-slate-900 text-base">
                      {lang === 'ta' ? item.species_name_ta : item.species_name}
                    </h3>
                    <span className="badge-active">{lang === 'ta' ? 'திறந்துள்ளது' : 'Open'}</span>
                  </div>
                  <p className="text-xs text-slate-600 flex items-center gap-1">
                    <MapPin size={12} className="text-emerald-700" />
                    {lang === 'ta' ? item.district_name_ta : item.district_name}
                    {item.place_name ? ` · ${item.place_name}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <Calendar size={12} />
                    {lang === 'ta' ? 'நடவு தேதி' : 'Planted'}: {new Date(item.planted_at).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-slate-500">
                    {lang === 'ta' ? 'நட்டவர்' : 'Owner'}: <span className="font-medium text-slate-700">{item.owner_name}</span>
                  </p>
                </div>

                {user ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleAdopt(item.adoption_id)}
                    className="btn-primary w-full text-xs py-2"
                  >
                    <HeartHandshake size={14} />
                    {adoptingId === item.adoption_id
                      ? (lang === 'ta' ? 'தத்தெடுக்கிறது…' : 'Adopting…')
                      : isOwner
                        ? (lang === 'ta' ? 'உங்கள் நடவு' : 'Your own planting')
                        : activeAdopted
                          ? (lang === 'ta' ? 'ஏற்கனவே ஒரு மரம் தத்தெடுத்துள்ளீர்கள்' : 'Already adopted 1 active tree')
                          : (lang === 'ta' ? 'இந்த மரத்தை தத்தெடு' : 'Adopt This Tree')}
                  </button>
                ) : (
                  <Link to="/login" className="btn-secondary w-full text-xs py-2 text-center">
                    {lang === 'ta' ? 'தத்தெடுக்க உள்நுழையவும்' : 'Login to Adopt'}
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
