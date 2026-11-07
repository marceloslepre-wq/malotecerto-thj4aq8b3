import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { Loader2 } from 'lucide-react'

interface ProtectedRouteProps {
  children: React.ReactNode
  permitirApenasDono?: boolean
}

export function ProtectedRoute({ children, permitirApenasDono = false }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F2ED] text-[#173A5F]">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#173A5F]" />
        <p className="text-sm font-medium text-slate-600">Carregando sessão...</p>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (permitirApenasDono && user.role !== 'dono') {
    return <Navigate to="/inicio" replace />
  }

  return <>{children}</>
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F2ED] text-[#173A5F]">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#173A5F]" />
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to="/inicio" replace />
  }

  return <>{children}</>
}
