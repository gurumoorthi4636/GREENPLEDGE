import { createContext, useContext, useState, useEffect } from 'react'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mv_user')) } catch { return null }
  })

  const login  = (u) => { setUser(u); localStorage.setItem('mv_user', JSON.stringify(u)) }
  const logout = ()  => { setUser(null); localStorage.removeItem('mv_user') }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
