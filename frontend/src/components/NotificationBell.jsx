import { useState, useEffect } from 'react'
import { Bell } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import axios from 'axios'
import { API } from '../config'

export default function NotificationBell() {
  const { user } = useAuth()
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [notifs, setNotifs] = useState([])

  useEffect(() => {
    if (!user) return
    const fetch = () =>
      axios.get(`${API}/notifications/unread-count/${user.id}`)
        .then(r => setCount(r.data.count))
        .catch(() => {})
    fetch()
    const id = setInterval(fetch, 30_000)
    return () => clearInterval(id)
  }, [user])

  const openPanel = async () => {
    setOpen(!open)
    if (!open) {
      const r = await axios.get(`${API}/notifications/user/${user.id}`)
      setNotifs(r.data)
    }
  }

  const markAllRead = async () => {
    await axios.post(`${API}/notifications/read-all/${user.id}`)
    setCount(0)
    setNotifs(n => n.map(x => ({ ...x, is_read: 1 })))
  }

  return (
    <div className="relative">
      <button onClick={openPanel} className="relative p-1.5 rounded-xl hover:bg-slate-100 transition-colors">
        <Bell size={18} className="text-slate-600 hover:text-slate-900 transition-colors" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs
                           rounded-full w-4 h-4 flex items-center justify-center font-bold">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-9 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <span className="font-semibold text-gray-800">Notifications</span>
            {count > 0 && (
              <button onClick={markAllRead} className="text-xs text-forest-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
            {notifs.length === 0 ? (
              <p className="p-4 text-sm text-gray-400 text-center">No notifications</p>
            ) : notifs.map(n => (
              <div
                key={n.id}
                className={`px-4 py-3 text-sm ${n.is_read ? 'text-slate-400' : 'text-slate-800 bg-emerald-50/60'}`}
              >
                <p className="font-medium">{n.message_en}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {new Date(n.created_at).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
