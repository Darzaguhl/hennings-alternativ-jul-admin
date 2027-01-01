import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, tokenStore, ApiError, setSessionExpiredHandler } from '../api/client'
import type { User } from '../types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  socialLogin: (provider: string, idToken: string) => Promise<void>
  logout: () => void
  // Your own picture was changed, so the menu shows the new one.
  setPhoto: (photo: string | null) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const loadUser = useCallback(async () => {
    if (!tokenStore.getAccess()) {
      setLoading(false)
      return
    }
    try {
      const me = await api.me()
      setUser(me)
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        console.error('Failed to load current user', err)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUser()
  }, [loadUser])

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null))
    return () => setSessionExpiredHandler(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { access, refresh } = await api.login(email, password)
    tokenStore.set(access, refresh)
    const me = await api.me()
    setUser(me)
  }, [])

  const socialLogin = useCallback(async (provider: string, idToken: string) => {
    const { access, refresh } = await api.socialLogin(provider, idToken)
    tokenStore.set(access, refresh)
    const me = await api.me()
    setUser(me)
  }, [])

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  const setPhoto = useCallback((photo: string | null) => {
    setUser((current) => (current ? { ...current, photo } : current))
  }, [])

  return <AuthContext.Provider value={{ user, loading, login, socialLogin, logout, setPhoto }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
