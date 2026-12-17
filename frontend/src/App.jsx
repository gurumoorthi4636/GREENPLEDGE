import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { LangProvider } from './contexts/LangContext'
import AppLayout from './components/Layout'

import Home             from './pages/Home'
import Login            from './pages/Login'
import Register         from './pages/Register'
import MyPlantings      from './pages/MyPlantings'
import StartPlanting    from './pages/StartPlanting'
import CheckpointUpload from './pages/CheckpointUpload'
import Vouchers         from './pages/Vouchers'
import Leaderboard      from './pages/Leaderboard'
import CO2Impact        from './pages/CO2Impact'
import TreeAdvisor      from './pages/TreeAdvisor'
import NurseryFinder    from './pages/NurseryFinder'
import Certificate      from './pages/Certificate'
import AdminPanel       from './pages/AdminPanel'
import About            from './pages/About'
import PlantDoctor      from './pages/PlantDoctor'
import ModelInsights    from './pages/ModelInsights'
import AdoptTree        from './pages/AdoptTree'
import OfficerDashboard from './pages/OfficerDashboard'

function ProtectedRoute({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

function AdminRoute({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <LangProvider>
        <BrowserRouter>
          <AppLayout>
            <Routes>
              <Route path="/"              element={<Home />} />
              <Route path="/login"         element={<Login />} />
              <Route path="/register"      element={<Register />} />
              <Route path="/leaderboard"   element={<Leaderboard />} />
              <Route path="/about"         element={<About />} />
              <Route path="/nursery"       element={<NurseryFinder />} />
              <Route path="/plant-doctor"  element={<PlantDoctor />} />
              <Route path="/model-insights" element={<ModelInsights />} />
              <Route path="/adopt"         element={<AdoptTree />} />

              <Route path="/my-trees"      element={<ProtectedRoute><MyPlantings /></ProtectedRoute>} />
              <Route path="/start-planting" element={<ProtectedRoute><StartPlanting /></ProtectedRoute>} />
              <Route path="/checkpoint/:plantingId" element={<ProtectedRoute><CheckpointUpload /></ProtectedRoute>} />
              <Route path="/vouchers"      element={<ProtectedRoute><Vouchers /></ProtectedRoute>} />
              <Route path="/co2"           element={<ProtectedRoute><CO2Impact /></ProtectedRoute>} />
              <Route path="/advisor"       element={<ProtectedRoute><TreeAdvisor /></ProtectedRoute>} />
              <Route path="/certificate/:userId" element={<ProtectedRoute><Certificate /></ProtectedRoute>} />

              <Route path="/admin"         element={<AdminRoute><AdminPanel /></AdminRoute>} />
              <Route path="/officer-dashboard" element={<AdminRoute><OfficerDashboard /></AdminRoute>} />
            </Routes>
          </AppLayout>
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 4000,
              style: { borderRadius: '12px', fontSize: '14px' },
              success: { style: { background: '#15803d', color: '#fff' } },
              error:   { style: { background: '#dc2626', color: '#fff' } },
            }}
          />
        </BrowserRouter>
      </LangProvider>
    </AuthProvider>
  )
}
