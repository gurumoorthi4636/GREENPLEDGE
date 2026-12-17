import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useLang } from '../contexts/LangContext'
import { API, WHATSAPP_SHARE } from '../config'
import { Download, Share2, Award } from 'lucide-react'

export default function Certificate() {
  const { userId } = useParams()
  const { t } = useLang()

  const certUrl = `${API}/certificate/user/${userId}`
  const caption = encodeURIComponent(
    "I just earned my Green Pledge tree planting certificate in Tamil Nadu! Join me in growing native trees and fighting climate change. #GreenPledge #GreenTamilNadu"
  )

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="card text-center space-y-5">
        <div className="flex items-center justify-center gap-2">
          <Award className="text-emerald-700" size={24} />
          <h1 className="text-2xl font-bold text-slate-900">{t('viewCertificate')}</h1>
        </div>
        <p className="text-sm text-slate-500">
          Your official Tamil Nadu Green Pledge achievement certificate.
        </p>

        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
          <img
            src={certUrl}
            alt="Green Pledge Certificate"
            className="w-full h-auto"
            onError={(e) => {
              e.target.style.display = 'none'
            }}
          />
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <a href={certUrl} download={`green_pledge_certificate_${userId}.png`} className="btn-primary">
            <Download size={16} /> Download PNG
          </a>
          <a
            href={`${WHATSAPP_SHARE}${caption}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            <Share2 size={16} /> {t('shareWhatsApp')}
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(decodeURIComponent(caption))
              toast.success('Caption copied for Instagram')
            }}
            className="btn-secondary"
          >
            <Share2 size={16} /> {t('shareInstagram')}
          </button>
        </div>
      </div>
    </div>
  )
}
