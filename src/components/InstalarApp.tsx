import { useEffect, useState, useCallback } from 'react'
import { Download, Share2, Smartphone, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Instalado (ou em modo standalone)? */
export function appJaInstalado(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

/** Hook que expõe a disponibilidade e o disparo da instalação do PWA */
export function useInstalarApp() {
  const [promptEvento, setPromptEvento] = useState<BeforeInstallPromptEvent | null>(null)
  const [instalado, setInstalado] = useState(appJaInstalado())
  const [ios, setIos] = useState(false)

  useEffect(() => {
    const ehIos =
      /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
    setIos(ehIos)

    const aoPedirInstalacao = (e: Event) => {
      e.preventDefault()
      setPromptEvento(e as BeforeInstallPromptEvent)
    }
    const aoInstalar = () => {
      setInstalado(true)
      setPromptEvento(null)
    }
    const aoTrocarDisplay = (e: MediaQueryListEvent) => setInstalado(e.matches)

    window.addEventListener('beforeinstallprompt', aoPedirInstalacao)
    window.addEventListener('appinstalled', aoInstalar)
    const mq = window.matchMedia('(display-mode: standalone)')
    if (mq.addEventListener) mq.addEventListener('change', aoTrocarDisplay)

    return () => {
      window.removeEventListener('beforeinstallprompt', aoPedirInstalacao)
      window.removeEventListener('appinstalled', aoInstalar)
      if (mq.removeEventListener) mq.removeEventListener('change', aoTrocarDisplay)
    }
  }, [])

  const instalar = useCallback(async (): Promise<
    'aceito' | 'recusado' | 'indisponivel' | 'ios'
  > => {
    if (instalado) return 'aceito'
    if (promptEvento) {
      await promptEvento.prompt()
      const { outcome } = await promptEvento.userChoice
      if (outcome === 'accepted') {
        setInstalado(true)
        setPromptEvento(null)
        return 'aceito'
      }
      return 'recusado'
    }
    // iOS e navegadores sem beforeinstallprompt
    return 'ios'
  }, [instalado, promptEvento])

  return {
    podeInstalar: !instalado && (!!promptEvento || ios),
    instalado,
    ios,
    temPromptNativo: !!promptEvento,
    instalar,
  }
}

/** Botão compacto para a barra superior (ao lado de "Sair", todos os papéis) */
export function BotaoInstalarTopo() {
  const { podeInstalar, instalar } = useInstalarApp()
  const [instrucoesAbertas, setInstrucoesAbertas] = useState(false)

  const aoClicar = async () => {
    const resultado = await instalar()
    if (resultado === 'ios') setInstrucoesAbertas(true)
  }

  if (!podeInstalar) return null

  return (
    <>
      <button
        type="button"
        onClick={aoClicar}
        title="Instalar aplicativo"
        aria-label="Instalar aplicativo"
        className="flex items-center justify-center p-2 rounded-xl bg-white text-[#173A5F] border border-black/10 hover:bg-[#173A5F]/5 transition-colors press-pop"
      >
        <Download className="w-4 h-4" />
      </button>
      <InstrucoesInstalacao
        aberto={instrucoesAbertas}
        onFechar={() => setInstrucoesAbertas(false)}
      />
    </>
  )
}

/** Botão de instalação, usado no menu e na tela de login */
export function BotaoInstalarApp({
  variante = 'menu',
  className,
  onAposInstalar,
}: {
  /** 'menu': item discreto do menu; 'destaque': botão largo da tela de login */
  variante?: 'menu' | 'destaque'
  className?: string
  onAposInstalar?: () => void
}) {
  const { podeInstalar, instalado, instalar } = useInstalarApp()
  const [instrucoesAbertas, setInstrucoesAbertas] = useState(false)

  const aoClicar = async () => {
    const resultado = await instalar()
    if (resultado === 'aceito') {
      onAposInstalar?.()
    } else if (resultado === 'ios') {
      setInstrucoesAbertas(true)
    }
  }

  // Já instalado: nada é exibido
  if (instalado) return null

  if (variante === 'destaque') {
    return (
      <>
        <button
          type="button"
          onClick={aoClicar}
          className={cn(
            'w-full flex items-center justify-center gap-2 rounded-xl border border-[#173A5F]/20 bg-white px-4 py-3 text-sm font-semibold text-[#173A5F] hover:bg-[#173A5F]/5 transition-colors press-pop',
            className,
          )}
        >
          <Smartphone className="w-4 h-4" />
          Instalar aplicativo
        </button>
        <InstrucoesInstalacao
          aberto={instrucoesAbertas}
          onFechar={() => setInstrucoesAbertas(false)}
        />
      </>
    )
  }

  if (!podeInstalar) return null

  return (
    <>
      <button
        type="button"
        onClick={aoClicar}
        className={cn(
          'flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-all press-pop w-full',
          className,
        )}
      >
        <Download className="w-5 h-5 flex-shrink-0" />
        <span>Instalar aplicativo</span>
      </button>
      <InstrucoesInstalacao
        aberto={instrucoesAbertas}
        onFechar={() => setInstrucoesAbertas(false)}
      />
    </>
  )
}

/** Instruções para iOS (sem beforeinstallprompt) */
export function InstrucoesInstalacao({
  aberto,
  onFechar,
}: {
  aberto: boolean
  onFechar: () => void
}) {
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="rounded-2xl max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-[#173A5F] flex items-center gap-2">
            <Smartphone className="w-5 h-5" /> Instalar no iPhone/iPad
          </DialogTitle>
          <DialogDescription>Siga os passos abaixo no Safari:</DialogDescription>
        </DialogHeader>
        <ol className="space-y-3 text-sm text-[#1C2430]">
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#173A5F] text-white text-xs font-bold flex items-center justify-center">
              1
            </span>
            <span className="flex items-center gap-1.5 pt-0.5">
              Toque no botão <Share2 className="w-4 h-4 text-[#173A5F]" />{' '}
              <strong>Compartilhar</strong>
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#173A5F] text-white text-xs font-bold flex items-center justify-center">
              2
            </span>
            <span className="pt-0.5">
              Escolha <strong>Adicionar à Tela de Início</strong>
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#173A5F] text-white text-xs font-bold flex items-center justify-center">
              3
            </span>
            <span className="pt-0.5">
              Confirme em <strong>Adicionar</strong> — o app fica na tela inicial, em tela cheia
            </span>
          </li>
        </ol>
        <DialogFooter>
          <Button
            type="button"
            onClick={onFechar}
            className="w-full h-11 rounded-xl bg-[#173A5F] hover:bg-[#122c48] text-white"
          >
            <Check className="w-4 h-4 mr-2" /> Entendi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
