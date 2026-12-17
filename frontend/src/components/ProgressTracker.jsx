import { Link } from 'react-router-dom'
import { Check, Sprout, Leaf, Trees, Lock, MapPin, Clock, AlertTriangle, CheckCircle2, Camera } from 'lucide-react'
import { API } from '../config'

// Clean 3-step horizontal timeline (used in CheckpointUpload header)
export default function ProgressTracker({ progress }) {
  const steps = [
    { key: 'day1',  label: 'Day 1',  icon: Sprout },
    { key: 'day15', label: 'Day 15', icon: Leaf },
    { key: 'day30', label: 'Day 30', icon: Trees },
  ]

  return (
    <div className="flex items-center w-full py-1">
      {steps.map((step, i) => {
        const done = progress?.[step.key]
        const Icon = done ? Check : step.icon
        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors border
                  ${done
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-400 border-slate-200'}`}
              >
                <Icon size={16} />
              </div>
              <span className={`text-[11px] mt-1.5 font-medium ${done ? 'text-emerald-800' : 'text-slate-400'}`}>
                {step.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div
                className={`h-0.5 flex-1 mx-2 -mt-5 rounded-full transition-colors
                  ${done && progress?.[steps[i + 1].key]
                    ? 'bg-emerald-600'
                    : done
                      ? 'bg-emerald-200'
                      : 'bg-slate-200'}`}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Vertical 3-step verification timeline (Day 1 -> Day 15 -> Day 30) for My Trees cards.
 * Each step shows Done (thumbnail, place name, time, verified/mismatch badge), Due (Upload), or Locked (unlock date).
 */
export function VerticalTimeline({ planting, pendingDays = [], lang = 'en' }) {
  const steps = [1, 15, 30]
  const checkpointsByDay = {}
  for (const cp of planting.checkpoints || []) {
    checkpointsByDay[cp.day] = cp
  }
  const pendingSet = new Set(pendingDays)

  const plantedMs = planting.planted_at ? new Date(planting.planted_at).getTime() : Date.now()
  const elapsed = planting.days_elapsed ?? 0

  return (
    <div className="relative pl-1 py-1">
      {steps.map((day, idx) => {
        const cp = checkpointsByDay[day]
        const isDone = Boolean(cp)
        const isPendingOffline = !isDone && pendingSet.has(day)
        const isDue = !isDone && !isPendingOffline && (day === 1 || elapsed >= day)
        const isLocked = !isDone && !isPendingOffline && !isDue
        const isLast = idx === steps.length - 1

        const verified = isDone ? Boolean(cp.location_ok) : null
        const unlockDate = new Date(plantedMs + day * 86400000)
        const daysUntilUnlock = Math.max(1, day - elapsed)

        const nodeClasses = isDone
          ? verified
            ? 'bg-emerald-700 text-white border-emerald-700'
            : 'bg-red-600 text-white border-red-600'
          : isDue
            ? 'bg-amber-50 text-amber-700 border-amber-400'
            : 'bg-slate-100 text-slate-400 border-slate-300'

        const lineClasses = isDone
          ? verified
            ? 'bg-emerald-300'
            : 'bg-red-200'
          : 'bg-slate-200'

        const imgSrc = cp?.photo_url
          ? `${API}${cp.photo_url}`
          : cp?.photo_path
            ? `${API}/uploads/${cp.photo_path}`
            : ''

        return (
          <div key={day} className="relative flex gap-3.5 pb-5 last:pb-0">
            {/* Vertical connector rail */}
            <div className="flex flex-col items-center">
              <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0 z-10 ${nodeClasses}`}>
                {isDone ? (
                  verified ? <Check size={15} /> : <AlertTriangle size={14} />
                ) : isDue ? (
                  <Camera size={14} />
                ) : (
                  <Lock size={13} />
                )}
              </div>
              {!isLast && <div className={`w-0.5 flex-1 mt-1 ${lineClasses}`} />}
            </div>

            {/* Step card body */}
            <div className="flex-1 min-w-0 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">Day {day}</span>
                  {isDone && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Done
                    </span>
                  )}
                  {isPendingOffline && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      {lang === 'ta' ? 'நிலுவையில் உள்ள பதிவேற்றம்' : 'Pending upload'}
                    </span>
                  )}
                  {isDue && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      Due
                    </span>
                  )}
                  {isLocked && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                      Locked
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isDone && (day === 15 || day === 30) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      {lang === 'ta' ? 'ஒரே மர சோதனை' : 'Same tree check'}:{' '}
                      {cp.same_tree === 'yes'
                        ? (lang === 'ta' ? 'ஆம்' : 'Yes')
                        : cp.same_tree === 'no'
                          ? (lang === 'ta' ? 'வேறொரு மரம்' : 'Mismatch')
                          : cp.same_tree === 'unsure'
                            ? (lang === 'ta' ? 'உறுதியில்லை' : 'Unsure')
                            : (lang === 'ta' ? 'தற்போது கிடைக்கவில்லை' : 'Not available right now')}
                    </span>
                  )}
                  {isDone && (
                    verified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 size={12} />
                        Location verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        <AlertTriangle size={12} />
                        Location mismatch
                      </span>
                    )
                  )}
                </div>
              </div>

              {isDone && (
                <div className="mt-2 flex items-start gap-3 p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80">
                  {imgSrc && (
                    <img
                      src={imgSrc}
                      alt={`Day ${day}`}
                      className="w-14 h-14 rounded-lg object-cover flex-shrink-0 border border-slate-200 bg-slate-100"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <p className="text-slate-700 flex items-start gap-1.5">
                      <MapPin size={13} className="text-emerald-700 flex-shrink-0 mt-0.5" />
                      <span className="break-words">
                        {cp.place_name ||
                          (cp.lat != null && cp.lng != null
                            ? `${Number(cp.lat).toFixed(5)}, ${Number(cp.lng).toFixed(5)}`
                            : 'GPS recorded')}
                      </span>
                    </p>
                    <p className="text-slate-500 flex items-center gap-1.5">
                      <Clock size={12} className="flex-shrink-0" />
                      <span>{cp.uploaded_at ? new Date(cp.uploaded_at).toLocaleString() : '—'}</span>
                    </p>
                    {!verified && (
                      <p className="text-red-700 font-medium">
                        {(cp.same_tree === 'no' || (cp.same_tree === 'unsure' && (cp.same_tree_confidence ?? 0) < 50))
                          ? 'Photo may show a different tree'
                          : cp.distance_metres != null
                            ? `This photo was taken ${Math.round(cp.distance_metres)} metres away from your planted tree.`
                            : 'This photo was taken more than 50 metres away from your planted tree.'}
                      </p>
                    )}
                    {cp.uploaded_by_name && (
                      <p className="text-[11px] text-slate-500">
                        {lang === 'ta' ? 'பதிவேற்றியவர்' : 'Uploaded by'}: {cp.uploaded_by_name}
                      </p>
                    )}
                    {verified && cp.distance_metres != null && day !== 1 && (
                      <p className="text-[11px] text-emerald-700">
                        {Math.round(cp.distance_metres)} m from anchor location
                      </p>
                    )}
                    {cp.exif_lat != null && cp.exif_lng != null && cp.exif_distance_metres != null && (
                      <p className="text-[11px] text-slate-400">
                        EXIF GPS check: {Math.round(cp.exif_distance_metres)} m from anchor
                      </p>
                    )}
                  </div>
                </div>
              )}

              {isPendingOffline && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                  {lang === 'ta'
                    ? `நாள் ${day} புகைப்படம் ஆஃப்லைனில் சேமிக்கப்பட்டது. இணையம் திரும்பும்போது தானாகப் பதிவேற்றப்படும்.`
                    : `Day ${day} photo saved offline. It will automatically upload when internet returns.`}
                </div>
              )}

              {isDue && (
                <div className="mt-2 flex items-center justify-between gap-3 p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/80">
                  <span className="text-xs text-amber-900">
                    Day {day} verification photo is due. Capture fresh GPS at upload.
                  </span>
                  <Link
                    to={`/checkpoint/${planting.id}?day=${day}`}
                    className="btn-primary text-xs py-1.5 px-3.5 flex-shrink-0"
                  >
                    <Camera size={13} /> Upload
                  </Link>
                </div>
              )}

              {isLocked && (
                <p className="mt-1.5 text-xs text-slate-500">
                  Unlocks on {unlockDate.toLocaleDateString()} ({daysUntilUnlock} day{daysUntilUnlock !== 1 ? 's' : ''} left)
                </p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
