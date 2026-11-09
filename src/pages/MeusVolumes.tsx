import { useCallback, useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/context/AuthContext'
import { Package, Loader2, XCircle, ShieldBan, Landmark } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  rotuloSituacaoVolume,
} from '@/lib/formatters'
import { listarMeusVolumes, cancelarVolume } from '@/services/volumes'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { buscarConteudosDosVolumes, type VolumeConteudo } from '@/services/volumeConteudo'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { VolumeDetalhesModal } from '@/components/VolumeDetalhesModal'
import { usePodeVerConteudo, moedaSe } from '@/lib/privacidade'
import type { Volume } from '@/types/database'

export function urlFotoVolume(volume: Volume, thumb = ''): string {
  const arquivo = typeof volume.foto === 'string' ? volume.foto : ''
  if (!arquivo) return ''
  return pb.files.getURL(
    {
      id: volume.id,
      collectionId: volume.collectionId || 'volumes',
      collectionName: 'volumes',
    } as never,
    arquivo,
    {
      ...(thumb ? { thumb } : {}),
      ...(pb.authStore.token ? { token: pb.authStore.token } : {}),
    },
  )
}

export default function MeusVolumes() {
  const { user } = useAuth()
  const { toast } = useToast()
  const veConteudo = usePodeVerConteudo()

  const [volumes, setVolumes] = useState<Volume[]>([])
  const [carregando, setCarregando] = useState(true)
  const [volumeParaCancelar, setVolumeParaCancelar] = useState<Volume | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erroMotivo, setErroMotivo] = useState('')
  const [cancelando, setCancelando] = useState(false)
  const [nomesUsuarios, setNomesUsuarios] = useState<Record<string, string>>({})
  const [conteudos, setConteudos] = useState<Record<string, VolumeConteudo>>({})
  const [volumeSelecionado, setVolumeSelecionado] = useState<Volume | null>(null)
  const [modalDetalheAberto, setModalDetalheAberto] = useState(false)

  const carregar = useCallback(async () => {
    if (!user?.id) return
    setCarregando(true)
    try {
      const lista = await listarMeusVolumes(user.id, {
        incluirCancelados: true,
        excluirEncerrados: true,
      })
      // Garante também no lado cliente que nenhum volume encerrado permaneça
      const listaSemEncerrados = lista.filter(
        (v) =>
          v.situacao !== 'conferido' &&
          v.situacao !== 'conferido_com_diferenca' &&
          v.situacao !== 'aberto_pelo_gestor' &&
          (v.situacao as string) !== 'extraviado',
      )

      const ids: string[] = []
      for (const v of listaSemEncerrados) {
        if (!v.expand?.criado_por?.name && v.criado_por) ids.push(v.criado_por)
        if (!v.expand?.cancelado_por?.name && v.cancelado_por) ids.push(v.cancelado_por)
      }
      if (ids.length > 0) {
        const mapa = await buscarNomesUsuarios(ids)
        setNomesUsuarios((prev) => ({ ...prev, ...mapa }))
      }
      setVolumes(listaSemEncerrados)

      // Valor real vem de volume_conteudo (Caixa/Gestor; para os demais a leitura falha e devolve vazio)
      if (veConteudo && listaSemEncerrados.length > 0) {
        const mapaConteudo = await buscarConteudosDosVolumes(listaSemEncerrados.map((v) => v.id))
        setConteudos(mapaConteudo)
      } else {
        setConteudos({})
      }
    } catch (err) {
      toast({
        title: 'Erro ao carregar volumes',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [user?.id, toast, veConteudo])

  useEffect(() => {
    carregar()
  }, [carregar])

  const ativos = useMemo(
    () =>
      volumes.filter(
        (v) =>
          v.situacao !== 'cancelado' &&
          v.situacao !== 'conferido' &&
          v.situacao !== 'conferido_com_diferenca' &&
          v.situacao !== 'aberto_pelo_gestor' &&
          (v.situacao as string) !== 'extraviado',
      ),
    [volumes],
  )
  const valorDoVolume = (v: Volume): number =>
    veConteudo ? (conteudos[v.id]?.valor ?? v.valor ?? 0) : 0
  const totalAtivos = ativos.reduce((s, v) => s + valorDoVolume(v), 0)

  const abrirCancelar = (e: React.MouseEvent, volume: Volume) => {
    e.stopPropagation()
    setVolumeParaCancelar(volume)
    setMotivo('')
    setErroMotivo('')
  }

  const abrirDetalhes = (volume: Volume) => {
    setVolumeSelecionado(volume)
    setModalDetalheAberto(true)
  }

  const confirmarCancelar = async () => {
    if (!motivo.trim()) {
      setErroMotivo('Informe o motivo do cancelamento.')
      return
    }
    if (!volumeParaCancelar) return
    setCancelando(true)
    try {
      await cancelarVolume(volumeParaCancelar.id, motivo.trim())
      toast({
        title: 'Volume cancelado',
        description: `${IdentificacaoVolume.resumo(volumeParaCancelar)} foi cancelado e permanece no histórico.`,
      })
      setVolumeParaCancelar(null)
      await carregar()
      window.dispatchEvent(new CustomEvent('controle-volumes-atualizado'))
      window.dispatchEvent(new CustomEvent('entrega-confirmada'))
    } catch (err) {
      toast({
        title: 'Erro ao cancelar volume',
        description: err instanceof Error ? err.message : getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setCancelando(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Meus volumes</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Volumes sob sua responsabilidade (cancelados continuam no histórico).
        </p>
      </div>

      {/* Totais */}
      <div className="flex items-center justify-between rounded-xl bg-[#173A5F] text-white px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Package className="w-4 h-4" />
          {ativos.length} volume(s) sob sua custódia
        </div>
        <div className="text-lg font-bold">{moedaSe(veConteudo, totalAtivos)}</div>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-10 text-[#5B6675]">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando volumes...
        </div>
      ) : volumes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
          Nenhum volume registrado ainda.
        </div>
      ) : (
        <ul className="space-y-3">
          {volumes.map((v) => {
            const cancelado = v.situacao === 'cancelado'
            return (
              <li
                key={v.id}
                onClick={() => abrirDetalhes(v)}
                className={[
                  cnCard(cancelado),
                  'cursor-pointer hover:border-blue-400 hover:shadow-md transition-all',
                ].join(' ')}
              >
                <div className="flex gap-3">
                  {/* Miniatura da foto */}
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                    {typeof v.foto === 'string' && v.foto ? (
                      <img
                        src={urlFotoVolume(v, '100x100')}
                        alt={`Foto do volume ${IdentificacaoVolume.resumo(v)}`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Package className="w-6 h-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <IdentificacaoVolume volume={v} className="text-sm" />
                      <Badge className={cnBadge(cancelado, v.situacao)}>
                        {cancelado ? 'Cancelado' : rotuloSituacaoVolume(v.situacao)}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#5B6675] mt-0.5">
                      {v.tipo === 'envelope_banco' ? 'Envelope do banco' : 'Malote com lacre'} ·{' '}
                      {formatarData(v.expand?.fechamento?.data_movimento || v.created)}
                    </p>
                    <p className="text-base font-bold text-[#173A5F] mt-1">
                      {moedaSe(veConteudo, valorDoVolume(v))}
                    </p>
                    <p className="text-[11px] text-[#5B6675] mt-0.5">
                      Cadastrado por{' '}
                      {v.expand?.criado_por?.name ||
                        (v.criado_por ? nomesUsuarios[v.criado_por] : '') ||
                        '—'}{' '}
                      em {formatarDataHora(v.created)}
                    </p>
                    {cancelado && (
                      <p className="text-[11px] text-red-700 mt-0.5">
                        <ShieldBan className="w-3 h-3 inline mr-1 -mt-0.5" />
                        Cancelado em {formatarDataHora(v.cancelado_em || '')}
                        {(v.expand?.cancelado_por?.name ||
                          (v.cancelado_por ? nomesUsuarios[v.cancelado_por] : '')) &&
                          ` por ${
                            v.expand?.cancelado_por?.name || nomesUsuarios[v.cancelado_por!]
                          }`}
                        {v.cancelado_motivo ? ` — motivo: ${v.cancelado_motivo}` : ''}
                      </p>
                    )}
                    {v.expand?.fechamento?.expand?.loja?.nome && (
                      <p className="text-[11px] text-[#5B6675] mt-0.5 flex items-center gap-1">
                        <Landmark className="w-3 h-3" />
                        {v.expand.fechamento.expand.loja.nome}
                      </p>
                    )}
                  </div>
                </div>

                {!cancelado &&
                  user?.role === 'caixa' &&
                  v.criado_por === user.id &&
                  v.situacao === 'na_loja' && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(e) => abrirCancelar(e, v)}
                      className="mt-3 w-full h-12 rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-semibold"
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Cancelar volume
                    </Button>
                  )}
              </li>
            )
          })}
        </ul>
      )}

      {/* Modal de Detalhe do Volume */}
      <VolumeDetalhesModal
        volume={volumeSelecionado}
        nomeResponsavel={
          volumeSelecionado
            ? volumeSelecionado.expand?.responsavel_atual?.name ||
              nomesUsuarios[volumeSelecionado.responsavel_atual]
            : ''
        }
        nomeCriador={
          volumeSelecionado
            ? volumeSelecionado.expand?.criado_por?.name ||
              nomesUsuarios[volumeSelecionado.criado_por]
            : ''
        }
        aberto={modalDetalheAberto}
        onOpenChange={setModalDetalheAberto}
      />

      {/* Diálogo de cancelamento */}
      <Dialog
        open={!!volumeParaCancelar}
        onOpenChange={(abrir) => !abrir && setVolumeParaCancelar(null)}
      >
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#173A5F]">Cancelar volume</DialogTitle>
            <DialogDescription>
              {volumeParaCancelar && (
                <>
                  <IdentificacaoVolume texto volume={volumeParaCancelar} />
                  {veConteudo
                    ? ` — ${formatarMoeda(valorDoVolume(volumeParaCancelar))}.`
                    : '.'} O
                  volume permanece no histórico e o malote (se houver) volta a ficar Disponível.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="motivo" className="text-sm font-semibold text-[#1C2430]">
              Motivo do cancelamento *
            </Label>
            <Textarea
              id="motivo"
              rows={3}
              placeholder="Ex.: envelope danificado, erro de digitação..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="rounded-xl"
            />
            {erroMotivo && <p className="text-xs text-red-600">{erroMotivo}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVolumeParaCancelar(null)}
              className="h-12 rounded-xl"
            >
              Voltar
            </Button>
            <Button
              type="button"
              onClick={confirmarCancelar}
              disabled={cancelando}
              className="h-12 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              {cancelando ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4 mr-2" />
              )}
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function cnCard(cancelado: boolean): string {
  return [
    'rounded-2xl border bg-white p-4 shadow-sm',
    cancelado ? 'border-red-200 bg-red-50/40' : 'border-slate-200/80',
  ].join(' ')
}

function cnBadge(cancelado: boolean, situacao?: string): string {
  if (cancelado) {
    return 'bg-red-100 text-red-700 hover:bg-red-100'
  }
  if (situacao === 'com_financeiro' || situacao === 'no_cofre') {
    return 'bg-indigo-100 text-indigo-700 hover:bg-indigo-100'
  }
  if (situacao === 'com_gestor') {
    return 'bg-purple-100 text-purple-700 hover:bg-purple-100'
  }
  if (situacao === 'com_motorista') {
    return 'bg-blue-100 text-blue-700 hover:bg-blue-100'
  }
  return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
}
