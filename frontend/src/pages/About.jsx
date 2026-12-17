import { Trees, Database, Cpu, Sparkles, ShieldCheck } from 'lucide-react'

export default function About() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="card">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Trees size={19} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">About Green Pledge</h1>
        </div>
        <p className="text-slate-600 text-sm leading-relaxed">
          A Tamil Nadu community forestry and 30-day survival verification platform, combining
          Raw SQL analytics, Machine Learning, and Generative AI.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Trees className="text-emerald-700" size={18} /> The Problem
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Mass tree-planting drives often count saplings distributed rather than saplings that survive.
            Without 30-day follow-up, GPS verification, or species-district matching, survival rates drop sharply.
          </p>
        </div>
        <div className="card space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="text-emerald-700" size={18} /> The Solution
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Citizens register with their phone, plant native saplings, and upload GPS-tagged photos at
            Day 1, Day 15, and Day 30 (verified within 50m). Completed trees unlock government reward vouchers
            and shareable certificates.
          </p>
        </div>
      </div>

      <div className="card space-y-5">
        <h2 className="font-semibold text-slate-900 text-lg">Architecture: SQL · Data Science · GenAI</h2>

        <div className="flex items-start gap-3">
          <Database className="text-emerald-700 flex-shrink-0 mt-0.5" size={20} />
          <div>
            <p className="font-semibold text-sm text-slate-900">1. Raw SQL &amp; Relational Design (SQLite)</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              12 normalized tables (including <code>plant_diagnoses</code> and <code>checkpoint_analyses</code>) with foreign keys and indexes.
              Uses <code>RANK() OVER (...)</code> window functions for leaderboards, CTEs for Day-1 to Day-30 survival funnels, and <code>GROUP BY</code> district aggregations.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Cpu className="text-emerald-700 flex-shrink-0 mt-0.5" size={20} />
          <div>
            <p className="font-semibold text-sm text-slate-900">2. Data Science &amp; Machine Learning</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              <strong>Tree Survival Predictor:</strong> scikit-learn Logistic Regression trained on district, species,
              month, and suitability features, with plain-language evaluation metrics and feature importance on the <strong>Model Insights</strong> page. <strong>Fraud Detection:</strong> Haversine 50m GPS drift and rapid upload
              scoring. <strong>12-Month Forecast:</strong> OLS linear regression on monthly completions.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Sparkles className="text-emerald-700 flex-shrink-0 mt-0.5" size={20} />
          <div>
            <p className="font-semibold text-sm text-slate-900">3. Generative AI &amp; Vision (Google Gemini) + Open-Meteo</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              <strong>Plant Doctor (GenAI Vision):</strong> Leaf/sapling disease detection from uploaded photos with low-cost organic remedies in Tamil &amp; English.{' '}
              <strong>Growth Analysis (GenAI Vision):</strong> Automated Day 1 / Day 15 / Day 30 health scoring and multi-photo growth comparison.{' '}
              Plus bilingual Tree Advisor chat, live weather-aware watering advice via Open-Meteo and Gemini, and ML-triggered planting suggestions.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
