import { useCallback, useEffect, useState } from 'react'
import api from '../api/client'
import { AuthContext } from './authContext'

function safeParseUser(value) {
  try {
    if (!value || value === 'undefined') return null
    return JSON.parse(value)
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken]     = useState(() => localStorage.getItem('opteam_token'))
  const [user, setUser]       = useState(() => safeParseUser(localStorage.getItem('opteam_user')))
  const [loading, setLoading] = useState(!!token)

  // Écouter l'événement auth:logout émis par l'intercepteur axios
  useEffect(() => {
    function handleForceLogout() {
      setToken(null)
      setUser(null)
      setLoading(false)
      localStorage.removeItem('opteam_token')
      localStorage.removeItem('opteam_user')
    }

    window.addEventListener('auth:logout', handleForceLogout)
    return () => window.removeEventListener('auth:logout', handleForceLogout)
  }, [])

  useEffect(() => {
    if (!token) return

    let isCurrentRequest = true
    const controller = new AbortController()

    api.get('/auth/me', { signal: controller.signal })
      .then(({ data }) => {
        if (!isCurrentRequest) return
        const userData = data?.data ?? data
        setUser(userData)
        localStorage.setItem('opteam_user', JSON.stringify(userData))
      })
      .catch((error) => {
        if (!isCurrentRequest || controller.signal.aborted) return
        if (error.response?.status !== 401) {
          console.error('Impossible de restaurer la session utilisateur.', error)
        }
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false)
      })

    return () => {
      isCurrentRequest = false
      controller.abort()
    }
  }, [token])

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me')
      const userData = data?.data ?? data
      setUser(userData)
      localStorage.setItem('opteam_user', JSON.stringify(userData))
      return userData
    } catch {
      return null
    }
  }, [])

  const hasPermission = useCallback((permission) => {
    const perms = user?.toutes_permissions
    if (!perms) return false
    if (Array.isArray(perms)) return perms.includes(permission)
    return Object.values(perms).includes(permission)
  }, [user])

  // MODIFICATION : ajout du paramètre remember
  const login = useCallback(async (credentials, remember = false) => {
    const { data } = await api.post('/auth/login', {
      ...credentials,
      remember
    })
    const userData = data?.user?.data ?? data?.user

    localStorage.setItem('opteam_token', data.token)
    localStorage.setItem('opteam_user', JSON.stringify(userData))

    setToken(data.token)
    setUser(userData)

    return { mustChangePassword: data.must_change_password }
  }, [])

  const changePassword = useCallback(async (passwords) => {
    const { data } = await api.post('/auth/change-password', passwords)
    const userData = data?.user?.data ?? data?.user

    localStorage.setItem('opteam_user', JSON.stringify(userData))
    setUser(userData)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      localStorage.removeItem('opteam_token')
      localStorage.removeItem('opteam_user')
      setToken(null)
      setUser(null)
    }
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      hasPermission,
      refreshUser,
      login,
      changePassword,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  )
}