import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/context/AuthContext'

interface EstadoLicenca {
  status: 'expirada' | 'suspensa' | null
  dataExpiracao: string | null
}

/**
 * Aviso persistente ao Gestor quando a licença da empresa está expirada ou
 * suspensa. O bloqueio real é server-side (hooks pb_hooks); isto é só o aviso.
 */
export function AvisoLicencaGestor() {
  const { user } = useAuth()
  const [estado, setEstado] = useState<EstadoLicenca | null>(null)

  useEffect(() => {
    let ativo = true
    const papel = user?.role + ''
    if (papel !== 'gestor') {
      setEstado(null)
      return
    }
    const clienteId = user?.cliente_id + ''
    if (!clienteId) return

    const verificar = async () => {
      try {
        const lics = await pb.collection('licenca').getList(1, 1, {
          filter: `(cliente_id = '${clienteId}' || empresa = '${clienteId}') && ativo = true`,
          sort: '-created',
        })
        if (!ativo) return
        const lic = lics.items[0]
        if (!lic) {
          setEstado(null)
          return
        }
        const status = lic.status + ''
        const expStr = (lic.data_expiracao + '').trim()
        let efetivo = status
        if (expStr) {
          const expData = new Date(expStr)
          if (
            !isNaN(expData.getTime()) &&
            expData.getTime() < Date.now() &&
            status !== 'suspensa'
          ) {
            efetivo = 'expirada'
          }
        }
        if (efetivo === 'expirada' || efetivo === 'suspensa') {
          setEstado({ status: efetivo, dataExpiracao: expStr || null })
        } else {
          setEstado(null)
        }
        return
      } catch {
        // sem licença visível: nada a avisar
        if (ativo) setEstado(null)
      }
    }
    verificar()
    return () => {
      ativo = false
    }
  }, [user])

  if (!estado?.status) return null

  return (
    <div
      className={
        'rounded-2xl border p-4 flex items-start gap-3 shadow-sm ' +
        (estado.status === 'suspensa'
          ? 'bg-amber-50 border-amber-300 text-amber-900'
          : 'bg-red-50 border-red-300 text-red-900')
      }
      role="alert"
    >
      <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-bold">
          {estado.status === 'suspensa' ? 'Licença suspensa' : 'Licença expirada'}
        </p>
        <p className="mt-0.5">
          {estado.status === 'suspensa'
            ? 'A licença da sua empresa está suspensa. Novos fechamentos e novos usuários estão bloqueados; entre em contato com o fornecedor do sistema.'
            : 'A licença da sua empresa expirou' +
              (estado.dataExpiracao ? ' em ' + estado.dataExpiracao.slice(0, 10) : '') +
              '. Novos fechamentos e novos usuários estão bloqueados; entregas, recebimentos e conferências de volumes em andamento continuam funcionando normalmente. Renove a licença com o fornecedor do sistema.'}
        </p>
      </div>
    </div>
  )
}

export default AvisoLicencaGestor
