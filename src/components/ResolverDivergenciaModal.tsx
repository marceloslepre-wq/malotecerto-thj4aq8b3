import { useState } from 'react'
import { Volume } from '@/types/database'
import { formatarMoeda, rotuloSituacaoVolume } from '@/lib/formatters'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  XCircle,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { resolverDivergencia } from '@/services/divergenciaVolume'
import { dispararAtualizacaoContadores } from '@/hooks/useContadoresOperacionais'
import { dispararAtualizacaoAlertas } from '@/hooks/useAlertasGestor'

interface ResolverDivergenciaModalProps {
  volume: Volume | null
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  valorReal?: number
  onResolvido?: () => void
}

export function ResolverDivergenciaModal({
  volume,
  aberto,
  onOpenChange,
  valorReal = 0,
  onResolvido,
}: ResolverDivergenciaModalProps) {
  const { toast } = useToast()
  const [acao, setAcao] = useState<'voltar_ao_caminho' | 'extraviado'>('voltar_ao_caminho')
  const [observacao, setObservacao] = useState('')
  const [pin, setPin] = useState('')
  const [processando, setProcessando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (!volume) return null

  const valorVolume = valorReal || volume.valor || 0

  function resetarCampos() {
    setAcao('voltar_ao_caminho')
    setObservacao('')
    setPin('')
    setErro(null)
  }

  async function handleConfirmar() {
    setErro(null)

    if (!observacao.trim()) {
      setErro('A observação com a justificativa é obrigatória.')
      return
    }

    if (!pin.trim()) {
      setErro('Informe o seu PIN de Gestor.')
      return
    }

    if (!/^\d{4,6}$/.test(pin.trim())) {
      setErro('O PIN deve conter de 4 a 6 dígitos numéricos.')
      return
    }

    setProcessando(true)
    try {
      const resp = await resolverDivergencia({
        volumeId: volume.id,
        acao,
        observacao: observacao.trim(),
        pin: pin.trim(),
      })

      toast({
        title: acao === 'extraviado' ? 'Volume extraviado' : 'Divergência resolvida',
        description: resp.mensagem,
      })

      dispararAtualizacaoContadores()
      dispararAtualizacaoAlertas()

      onOpenChange(false)
      resetarCampos()
      if (onResolvido) onResolvido()
    } catch (err: any) {
      const msg =
        err?.data?.message || err?.message || 'Erro ao processar a resolução da divergência.'
      setErro(msg)
      toast({
        title: 'Erro',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(open) => {
        if (!processando) {
          if (!open) resetarCampos()
          onOpenChange(open)
        }
      }}
    >
      <DialogContent className="max-w-md w-[95vw] rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-red-700 bg-red-100 px-2.5 py-1 rounded-full w-fit mb-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Resolução de Divergência</span>
          </div>
          <DialogTitle className="text-lg sm:text-xl font-bold text-[#173A5F]">
            {volume.tipo === 'envelope_banco'
              ? `Envelope ${volume.numero_envelope ? '#' + volume.numero_envelope : ''}`
              : `Malote ${volume.expand?.malote?.codigo || volume.lacre ? 'Lacre ' + volume.lacre : ''}`}
          </DialogTitle>
          <p className="text-xs text-[#5B6675]">
            Defina o destino deste volume divergente. A ação será gravada no histórico com seu PIN.
          </p>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Card Resumo do Volume */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Situação atual:</span>
              <span className="font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                {rotuloSituacaoVolume(volume.situacao)}
              </span>
            </div>
            {volume.divergencia_motivo && (
              <div className="pt-1 border-t border-slate-200/60">
                <span className="text-slate-500 block mb-0.5 font-medium">Motivo registrado:</span>
                <p className="text-slate-800 font-medium bg-white p-2 rounded border border-slate-200/60">
                  {volume.divergencia_motivo}
                </p>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
              <span className="text-slate-500 font-medium">Valor declarado:</span>
              <strong className="text-base text-[#173A5F] font-bold">
                {formatarMoeda(valorVolume)}
              </strong>
            </div>
          </div>

          {/* Opções de resolução */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Escolha a decisão do Gestor:
            </Label>
            <RadioGroup
              value={acao}
              onValueChange={(val) => setAcao(val as 'voltar_ao_caminho' | 'extraviado')}
              className="space-y-2"
            >
              {/* Opção 1: Encontrado / Voltar ao caminho */}
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  acao === 'voltar_ao_caminho'
                    ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <RadioGroupItem
                  value="voltar_ao_caminho"
                  id="voltar_ao_caminho"
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-emerald-900">
                    <ArrowLeftRight className="w-4 h-4 text-emerald-600" />
                    <span>Encontrado: voltar ao caminho</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    O volume volta à situação anterior à divergência e pode novamente seguir o fluxo
                    normal de entregas.
                  </p>
                </div>
              </label>

              {/* Opção 2: Extraviado */}
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  acao === 'extraviado'
                    ? 'border-red-500 bg-red-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <RadioGroupItem value="extraviado" id="extraviado" className="mt-0.5" />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-red-900">
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span>Extraviado: encerrar com perda</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    O volume é encerrado definitivamente. O valor declarado (
                    {formatarMoeda(valorVolume)}) fica registrado como perda financeira do mês e o
                    volume é bloqueado.
                  </p>
                </div>
              </label>
            </RadioGroup>
          </div>

          {/* Observação obrigatória */}
          <div className="space-y-1.5">
            <Label htmlFor="obs-resolucao" className="text-xs font-bold text-slate-700">
              Observação / Justificativa da decisão <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="obs-resolucao"
              rows={3}
              placeholder={
                acao === 'extraviado'
                  ? 'Descreva a ocorrência, investigação realizada e aprovação da perda...'
                  : 'Descreva onde foi localizado e para quem/onde retornou...'
              }
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              className="text-xs rounded-xl border-slate-300 resize-none"
            />
          </div>

          {/* Confirmação com PIN do Gestor */}
          <div className="space-y-1.5 bg-purple-50/70 border border-purple-200/80 rounded-xl p-3.5">
            <Label
              htmlFor="pin-gestor-resolucao"
              className="flex items-center gap-1.5 text-xs font-bold text-purple-950"
            >
              <KeyRound className="w-4 h-4 text-purple-700" />
              <span>PIN do Gestor para autorização *</span>
            </Label>
            <Input
              id="pin-gestor-resolucao"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="Digite seu PIN (4 a 6 dígitos)"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="bg-white rounded-xl text-center text-base tracking-widest font-mono font-bold h-11"
            />
            <p className="text-[11px] text-purple-800">
              Autenticação de segurança para homologar a alteração no histórico permanente.
            </p>
          </div>

          {erro && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              {erro}
            </div>
          )}

          {/* Botões */}
          <div className="pt-2 flex items-center gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={processando}
              onClick={() => {
                resetarCampos()
                onOpenChange(false)
              }}
              className="rounded-xl text-xs h-10 px-4"
            >
              Cancelar
            </Button>

            <Button
              type="button"
              disabled={processando}
              onClick={handleConfirmar}
              className={`rounded-xl text-xs font-bold h-10 px-5 text-white shadow-md press-pop ${
                acao === 'extraviado'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {processando ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  Confirmar Resolução
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
