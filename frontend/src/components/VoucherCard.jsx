import { Award, CheckCircle2, Clock } from 'lucide-react'
import { useLang } from '../contexts/LangContext'

export default function VoucherCard({ voucher, trees_to_next, next_slab }) {
  const { t } = useLang()

  return (
    <div className="card border-l-4 border-l-emerald-700 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Award size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">{t('voucherReward')}</h3>
            <p className="text-xs text-slate-500">Tamil Nadu Forest Department</p>
          </div>
        </div>
        <span className={voucher.status === 'approved' ? 'badge-approved' : 'badge-pending'}>
          {voucher.status === 'approved' ? (
            <><CheckCircle2 size={12} /> Approved</>
          ) : (
            <><Clock size={12} /> Pending</>
          )}
        </span>
      </div>

      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex items-center justify-between">
        <div>
          <p className="text-[11px] text-slate-500 uppercase tracking-wider">Voucher Code</p>
          <p className="font-mono font-bold text-lg text-slate-900 tracking-wider mt-0.5">
            {voucher.voucher_code}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-slate-500 uppercase tracking-wider">Amount</p>
          <p className="font-bold text-2xl text-emerald-700">₹{voucher.rupees}</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Milestone: {voucher.trees_needed} completed trees</span>
        {next_slab && trees_to_next > 0 && (
          <span>
            <strong className="text-slate-700">{trees_to_next}</strong> more for ₹{next_slab.rupees}
          </span>
        )}
      </div>
    </div>
  )
}
