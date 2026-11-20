import { useCallback, useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/context/AuthContext'
import { Package, Loader2, Send, CheckSquare, Square, XCircle, Clock } from 'lucide-react'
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
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { formatarDataHora, formatarMoeda, rotuloPapel } from '@/lib/formatters'
import { listarMeusVolumes } from '@/services/volumes'
import {
  criarEntrega,
  cancelarEntrega,
  listarItensDaEntrega,
  DestinatarioEntrega,
} from '@/services/entregas'
import { listarDestinatariosDisponiveis } from '@/services/destinatarios'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { IdentificacaoVolume } from '@/components/IdentificacaoVolume'
import { buscarNomesUsuarios } from '@/services/nomesUsuarios'
import { usePodeVerConteudo, moedaSe } from '@/lib/privacidade'
import type { Volume } from '@/types/database'
import type { Entrega, EntregaVolume } from '@/types/entregas'

export default function EntregarVolumes() {
  const { user } = useAuth()
  const { toast } = useToast()
  const veConteudo = usePodeVerConteudo()

  const [carregando, setCarregando] = useState(true)
  const [volumes, setVolumes] = useState<Volume[]>([])
  const [entregasPendentes, setEntregasPendentes] = useState<
    { entrega: Entrega; itens: EntregaVolume[] }[]
  >([])
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [destinatarios, setDestinatarios] = useState<DestinatarioEntrega[]>([])
  const [destinatarioId, setDestinatarioId] = useState('')

  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [pin, setPin] = useState('')
  const [erroPin, setErroPin] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [cancelandoId, setCancelandoId] = useState('')
  const [nomesRecebedores, setNomesRecebedores] = useState<Record<string, string>>({})

  const carregar = useCallback(async () => {
    if (!user?.id) return
    setCarregando(true)
    try {
      const [lista, minhasEntregas] = await Promise.all([
        listarMeusVolumes(user.id, { incluirCancelados: false }),
        pb.collection('entregas').getFullList<Entrega>({
          filter: `entregou_por = "${user.id}" && situacao = "aguardando"`,
          sort: '-enviado_em',
          expand: 'recebeu_por',
        }),
      ])
      setVolumes(lista)

      const pendentes: { entrega: Entrega; itens: EntregaVolume[] }[] = []
      const idsRecebedores: string[] = []
      for (const entrega of minhasEntregas) {
        const itens = await listarItensDaEntrega(entrega.id)
        pendentes.push({ entrega, itens })
        if (!entrega.expand?.recebeu_por?.name && entrega.recebeu_por) {
          idsRecebedores.push(entrega.recebeu_por)
        }
      }
      if (idsRecebedores.length > 0) {
        const mapa = await buscarNomesUsuarios(idsRecebedores)
        setNomesRecebedores((prev) => ({ ...prev, ...mapa }))
      }
      setEntregasPendentes(pendentes)
    } catch (err) {
      toast({
        title: 'Erro ao carregar seus volumes',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [user?.id, toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  // Destinatários: TODOS os usuários ativos da mesma empresa (todos os papéis),
  // via rota segura do backend (isola por cliente_id e ignora regra de leitura de users)
  useEffect(() => {
    if (!user?.id) return
    let vivo = true
    listarDestinatariosDisponiveis()
      .then((lista) => {
        if (vivo) setDestinatarios(lista)
      })
      .catch((err) => {
        console.error('Erro ao listar destinatários:', err)
        if (vivo) setDestinatarios([])
      })
    return () => {
      vivo = false
    }
  }, [user?.id])

  /** Volumes que podem entrar em uma entrega agora */
  const disponiveis = useMemo(
    () =>
      volumes.filter(
        (v) =>
          v.situacao !== 'em_entrega' &&
          v.situacao !== 'cancelado' &&
          v.situacao !== 'divergencia' &&
          v.situacao !== 'com_gestor' &&
          v.situacao !== 'aberto_pelo_gestor' &&
          v.situacao !== 'conferido' &&
          v.situacao !== 'conferido_com_diferenca',
      ),
    [volumes],
  )

  const selecionadosLista = useMemo(
    () => disponiveis.filter((v) => selecionados.has(v.id)),
    [disponiveis, selecionados],
  )
  const totalSelecionado = selecionadosLista.reduce((s, v) => s + (v.valor || 0), 0)

  const alternar = (id: string) => {
    setSelecionados((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) {
        novo.delete(id)
      } else {
        novo.add(id)
      }
      return novo
    })
  }

  const alternarTodos = () => {
    setSelecionados((atual) => {
      if (atual.size === disponiveis.length && disponiveis.length > 0) return new Set()
      return new Set(disponiveis.map((v) => v.id))
    })
  }

  const abrirDialogo = () => {
    if (selecionados.size === 0) {
      toast({ title: 'Selecione ao menos um volume', variant: 'destructive' })
      return
    }
    if (!destinatarioId) {
      toast({ title: 'Selecione para quem entregar', variant: 'destructive' })
      return
    }
    setPin('')
    setErroPin('')
    setDialogoAberto(true)
  }

  const confirmarEnvio = async () => {
    if (!pin.trim()) {
      setErroPin('Informe seu PIN.')
      return
    }
    setEnviando(true)
    try {
      const resposta = await criarEntrega({
        recebedor: destinatarioId,
        volumes: [...selecionados],
        pin: pin.trim(),
      })
      setDialogoAberto(false)
      setSelecionados(new Set())
      setDestinatarioId('')
      toast({
        title: `Entrega nº ${resposta.numero} enviada`,
        description: 'Aguardando a confirmação de quem recebe.',
      })
      await carregar()
      window.dispatchEvent(new CustomEvent('controle-volumes-atualizado'))
      window.dispatchEvent(new CustomEvent('entrega-confirmada'))
    } catch (err) {
      toast({
        title: 'Erro ao criar a entrega',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setEnviando(false)
    }
  }

  const confirmarCancelamento = async (entregaId: string, numero: number) => {
    setCancelandoId(entregaId)
    try {
      await cancelarEntrega(entregaId)
      toast({
        title: `Entrega nº ${numero} cancelada`,
        description: 'Os volumes voltaram para a sua responsabilidade.',
      })
      await carregar()
      window.dispatchEvent(new CustomEvent('controle-volumes-atualizado'))
      window.dispatchEvent(new CustomEvent('entrega-confirmada'))
    } catch (err) {
      toast({
        title: 'Erro ao cancelar a entrega',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setCancelandoId('')
    }
  }

  const todosMarcados = disponiveis.length > 0 && selecionados.size === disponiveis.length
  const nomeDestinatario = destinatarios.find((d) => d.id === destinatarioId)?.name || '—'

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Entregar volumes</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          O volume só sai da sua responsabilidade quando quem recebe confirmar no celular dele.
        </p>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-10 text-[#5B6675]">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando volumes...
        </div>
      ) : (
        <>
          {/* Entregas aguardando a confirmação de quem recebe */}
          {entregasPendentes.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#5B6675] flex items-center gap-2">
                <Clock className="w-4 h-4" /> Aguardando confirmação
              </h2>
              {entregasPendentes.map(({ entrega, itens }) => {
                const volumesDaEntrega = itens
                  .map((i) => i.expand?.volume)
                  .filter((v): v is Volume => !!v)
                const total = volumesDaEntrega.reduce((s, v) => s + (v.valor || 0), 0)
                return (
                  <div
                    key={entrega.id}
                    className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-amber-900">
                          Entrega nº {entrega.numero} — em entrega para{' '}
                          {entrega.expand?.recebeu_por?.name ||
                            nomesRecebedores[entrega.recebeu_por] ||
                            '—'}
                        </p>
                        <p className="text-xs text-amber-800 mt-0.5">
                          {formatarDataHora(entrega.enviado_em)} ·{' '}
                          {rotuloPapel(entrega.papel_destino)}
                        </p>
                      </div>
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 shrink-0">
                        Aguardando
                      </Badge>
                    </div>
                    <ul className="text-sm space-y-1">
                      {volumesDaEntrega.map((v) => (
                        <li key={v.id} className="flex items-center justify-between gap-2">
                          <IdentificacaoVolume volume={v} className="text-[#1C2430]" />
                          <span className="font-semibold text-[#1C2430]">
                            {moedaSe(veConteudo, v.valor)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex items-center justify-between pt-1">
                      <p className="text-sm font-bold text-amber-900">
                        {volumesDaEntrega.length} volume(s)
                        {veConteudo ? ` · ${formatarMoeda(total)}` : ''}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={cancelandoId === entrega.id}
                        onClick={() => confirmarCancelamento(entrega.id, entrega.numero)}
                        className="h-10 rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-semibold"
                      >
                        {cancelandoId === entrega.id ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <XCircle className="w-4 h-4 mr-2" />
                        )}
                        Cancelar entrega
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Seleção de volumes para nova entrega */}
          {disponiveis.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#5B6675]">
                  Volumes com você
                </h2>
                <button
                  type="button"
                  onClick={alternarTodos}
                  className="text-sm font-semibold text-[#173A5F] hover:underline"
                >
                  {todosMarcados ? 'Limpar seleção' : 'Selecionar todos'}
                </button>
              </div>

              <ul className="space-y-2.5">
                {disponiveis.map((v) => {
                  const marcado = selecionados.has(v.id)
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => alternar(v.id)}
                        className={cnCard(marcado)}
                      >
                        <div className="flex items-center gap-3">
                          {marcado ? (
                            <CheckSquare className="w-5 h-5 text-[#E4572E] shrink-0" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1 text-left">
                            <IdentificacaoVolume volume={v} className="text-sm" />
                            <p className="text-xs text-[#5B6675] mt-0.5">
                              {veConteudo
                                ? `${
                                    v.tipo === 'envelope_banco'
                                      ? 'Envelope do banco'
                                      : 'Malote com lacre'
                                  } · ${formatarMoeda(v.valor || 0)}`
                                : v.tipo === 'envelope_banco'
                                  ? 'Envelope do banco'
                                  : 'Malote com lacre'}
                            </p>
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>

              {/* Quantidade e valor total selecionados */}
              <div className="rounded-2xl bg-[#173A5F] text-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Package className="w-4 h-4" />
                  {selecionados.size} volume(s) selecionado(s)
                </div>
                <div className="text-lg font-bold">{moedaSe(veConteudo, totalSelecionado)}</div>
              </div>

              {/* Destinatário: TODOS os usuários ativos da empresa (qualquer perfil) */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-[#1C2430]">Entregar para:</Label>
                {destinatarios.length === 0 ? (
                  <p className="text-sm text-[#5B6675]">
                    Nenhum usuário ativo encontrado na sua empresa. Solicite ao gestor o cadastro.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {destinatarios.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDestinatarioId(d.id)}
                        className={cnDestinatario(destinatarioId === d.id)}
                      >
                        <div className="text-left">
                          <p className="text-sm font-semibold">
                            {d.name} —{' '}
                            <span className="font-medium">
                              {d.perfil && d.perfil.trim() !== '' ? d.perfil : rotuloPapel(d.role)}
                            </span>
                          </p>
                          {d.loja?.nome && <p className="text-xs opacity-70">{d.loja.nome}</p>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Button
                type="button"
                disabled={selecionados.size === 0 || !destinatarioId}
                onClick={abrirDialogo}
                className="w-full h-14 rounded-xl bg-[#E4572E] hover:bg-[#C74822] text-white font-bold text-base shadow-md press-pop disabled:opacity-50"
              >
                <Send className="w-5 h-5 mr-2" />
                {selecionados.size === 0
                  ? 'Selecione ao menos um volume'
                  : !destinatarioId
                    ? 'Selecione quem vai receber'
                    : 'Enviar para confirmação'}
              </Button>
            </div>
          ) : (
            entregasPendentes.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
                Você não tem volumes disponíveis para entregar agora.
              </div>
            )
          )}
        </>
      )}

      {/* Diálogo de PIN de quem envia */}
      <Dialog open={dialogoAberto} onOpenChange={(abrir) => !abrir && setDialogoAberto(false)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#173A5F]">Confirme com seu PIN</DialogTitle>
            <DialogDescription>
              {selecionados.size} volume(s)
              {veConteudo ? ` · ${formatarMoeda(totalSelecionado)}` : ''} · para {nomeDestinatario}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="pin" className="text-sm font-semibold text-[#1C2430]">
              Seu PIN *
            </Label>
            <Input
              id="pin"
              type="password"
              inputMode="numeric"
              maxLength={8}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="rounded-xl text-center text-lg tracking-[0.4em]"
              autoFocus
            />
            {erroPin && <p className="text-xs text-red-600">{erroPin}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogoAberto(false)}
              className="h-12 rounded-xl"
            >
              Voltar
            </Button>
            <Button
              type="button"
              onClick={confirmarEnvio}
              disabled={enviando}
              className="h-12 rounded-xl bg-[#E4572E] hover:bg-[#C74822] text-white font-semibold"
            >
              {enviando ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function cnCard(marcado: boolean): string {
  return [
    'w-full rounded-2xl border p-4 shadow-sm transition-all press-pop',
    marcado
      ? 'border-[#E4572E] bg-orange-50/60 ring-1 ring-[#E4572E]/30'
      : 'border-slate-200/80 bg-white hover:border-slate-300',
  ].join(' ')
}

function cnDestinatario(selecionado: boolean): string {
  return [
    'w-full rounded-xl border p-3 transition-all press-pop',
    selecionado
      ? 'border-[#173A5F] bg-[#173A5F] text-white shadow-md'
      : 'border-slate-200 bg-white text-[#1C2430] hover:border-[#173A5F]/40',
  ].join(' ')
}
