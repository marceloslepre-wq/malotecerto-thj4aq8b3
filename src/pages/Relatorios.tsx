import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Calendar,
  Clock,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  ShieldAlert,
  Store,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatarData, formatarMoeda, rotuloPapel } from '@/lib/formatters'
import { listarLojas } from '@/services/lojas'
import type { Loja } from '@/types/database'
import {
  obterMovimentoPorPeriodo,
  obterDiferencasExtravios,
  obterTempoDeCadaEtapa,
  obterVolumesPorPessoa,
  type FiltrosRelatorio,
  type LinhaMovimentoDia,
  type LinhaDiferencaExtravio,
  type RelatorioTempoEtapas,
  type RelatorioPorPessoa,
} from '@/services/relatorios'
import { exportarRelatorioPdf, exportarXlsx, nomeArquivoRelatorio } from '@/lib/relatoriosExport'
import { useLogomarca } from '@/hooks/useLogomarca'

type Aba = 'movimento' | 'diferencas' | 'tempo_etapas' | 'por_pessoa'

/** Arredonda para 2 casas (evita ruído de ponto flutuante na planilha). */
function arredondar(valor: number): number {
  return Math.round((Number(valor) || 0) * 100) / 100
}

export default function Relatorios() {
  const { urlLogomarca } = useLogomarca()
  const [aba, setAba] = useState<Aba>('movimento')
  const [lojas, setLojas] = useState<Loja[]>([])
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')
  const [lojaId, setLojaId] = useState('todas')

  const [movimento, setMovimento] = useState<LinhaMovimentoDia[] | null>(null)
  const [diferencas, setDiferencas] = useState<LinhaDiferencaExtravio[] | null>(null)
  const [tempoEtapas, setTempoEtapas] = useState<RelatorioTempoEtapas | null>(null)
  const [porPessoa, setPorPessoa] = useState<RelatorioPorPessoa | null>(null)

  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [exportando, setExportando] = useState(false)

  const filtros: FiltrosRelatorio = useMemo(
    () => ({
      dataInicio,
      dataFim,
      lojaId: lojaId === 'todas' ? '' : lojaId,
    }),
    [dataInicio, dataFim, lojaId],
  )

  useEffect(() => {
    listarLojas()
      .then(setLojas)
      .catch(() => setLojas([]))
  }, [])

  const aplicarFiltros = async () => {
    setCarregando(true)
    setErro('')
    try {
      if (aba === 'movimento') {
        const rel = await obterMovimentoPorPeriodo(filtros)
        setMovimento(rel.dias)
      } else if (aba === 'diferencas') {
        const linhas = await obterDiferencasExtravios(filtros)
        setDiferencas(linhas)
      } else if (aba === 'tempo_etapas') {
        const dados = await obterTempoDeCadaEtapa(filtros)
        setTempoEtapas(dados)
      } else if (aba === 'por_pessoa') {
        const dados = await obterVolumesPorPessoa(filtros)
        setPorPessoa(dados)
      }
    } catch (e) {
      console.error('Erro ao gerar relatório:', e)
      setErro('Não foi possível gerar o relatório. Tente novamente.')
    } finally {
      setCarregando(false)
    }
  }

  // Carrega o relatório da aba ativa ao entrar e ao trocar de aba
  useEffect(() => {
    aplicarFiltros()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba])

  const limparFiltros = () => {
    setDataInicio('')
    setDataFim('')
    setLojaId('todas')
  }

  const temFiltroAtivo = dataInicio !== '' || dataFim !== '' || lojaId !== 'todas'

  const textoFiltro = useMemo(() => {
    const partes: string[] = []
    if (dataInicio || dataFim) {
      const de = dataInicio ? formatarData(dataInicio) : 'início'
      const ate = dataFim ? formatarData(dataFim) : 'hoje'
      partes.push(`Período: ${de} a ${ate}`)
    } else {
      partes.push('Período: todos')
    }
    const loja = lojas.find((l) => l.id === (lojaId === 'todas' ? '' : lojaId))
    partes.push(`Loja: ${loja ? loja.nome : 'Todas'}`)
    return partes.join(' · ')
  }, [dataInicio, dataFim, lojaId, lojas])

  // ---------------------------------------------------------------- exportar
  const exportarExcel = async () => {
    setExportando(true)
    try {
      if (aba === 'movimento') {
        const nome = nomeArquivoRelatorio('movimento-por-periodo', dataInicio, dataFim)
        const linhas: (string | number)[][] = (movimento || []).map((d) => [
          formatarData(d.dia),
          d.quantidade,
          arredondar(d.valorDeclarado),
          arredondar(d.valorConferido),
          arredondar(d.diferenca),
        ])
        if (movimentoTotal) {
          linhas.push([
            'TOTAL',
            movimentoTotal.quantidade,
            arredondar(movimentoTotal.valorDeclarado),
            arredondar(movimentoTotal.valorConferido),
            arredondar(movimentoTotal.diferenca),
          ])
        }
        await exportarXlsx(
          `${nome}.xlsx`,
          'Movimento por período',
          ['Dia', 'Volumes', 'Valor declarado', 'Valor conferido', 'Diferença'],
          linhas,
        )
      } else if (aba === 'diferencas') {
        const nome = nomeArquivoRelatorio('diferencas-e-extravios', dataInicio, dataFim)
        const linhas: (string | number)[][] = (diferencas || []).map((l) => [
          formatarData(l.data),
          l.lojaNome,
          l.responsavelNome,
          l.identificacao,
          l.situacao === 'extraviado' ? 'Extraviado' : 'Conferido com diferença',
          arredondar(l.valorDeclarado),
          arredondar(l.valorContadoOuPerda),
          l.observacoes,
        ])
        await exportarXlsx(
          `${nome}.xlsx`,
          'Diferenças e extravios',
          [
            'Data',
            'Loja',
            'Com quem estava',
            'Volume',
            'Situação',
            'Valor declarado',
            'Valor contado/perda',
            'Observações',
          ],
          linhas,
        )
      } else if (aba === 'tempo_etapas') {
        const nome = nomeArquivoRelatorio('tempo-de-cada-etapa', dataInicio, dataFim)
        const linhas: (string | number)[][] = (tempoEtapas?.etapas || []).map((e) => [
          e.nome,
          e.descricao,
          e.tempoMedioFormatado,
          e.volumesConcluidos,
          e.volumesEmAndamento,
        ])
        await exportarXlsx(
          `${nome}.xlsx`,
          'Tempo de cada etapa',
          ['Etapa', 'Descrição', 'Tempo médio', 'Concluídos', 'Em andamento'],
          linhas,
        )
      } else if (aba === 'por_pessoa') {
        const nome = nomeArquivoRelatorio('volumes-por-pessoa', dataInicio, dataFim)
        const linhas: (string | number)[][] = (porPessoa?.pessoas || []).map((p) => [
          p.nome,
          rotuloPapel(p.papel),
          p.volumesEntregues,
          p.volumesRecebidos,
          p.volumesRecusados,
          p.totalMovimentacoes,
          p.motivosRecusa && p.motivosRecusa.length > 0 ? p.motivosRecusa.join('; ') : '—',
        ])
        if (porPessoa?.total) {
          linhas.push([
            'TOTAL',
            '—',
            porPessoa.total.volumesEntregues,
            porPessoa.total.volumesRecebidos,
            porPessoa.total.volumesRecusados,
            porPessoa.total.totalMovimentacoes,
            '—',
          ])
        }
        await exportarXlsx(
          `${nome}.xlsx`,
          'Volumes por pessoa',
          ['Usuário', 'Perfil', 'Entregou', 'Recebeu', 'Recusou', 'Total', 'Motivos de recusa'],
          linhas,
        )
      }
    } finally {
      setExportando(false)
    }
  }

  const exportarPdf = async () => {
    setExportando(true)
    try {
      if (aba === 'movimento') {
        const nome = nomeArquivoRelatorio('movimento-por-periodo', dataInicio, dataFim)
        const linhas = (movimento || []).map((d) => [
          formatarData(d.dia),
          d.quantidade,
          formatarMoeda(d.valorDeclarado),
          formatarMoeda(d.valorConferido),
          formatarMoeda(d.diferenca),
        ])
        if (movimentoTotal) {
          linhas.push([
            'TOTAL',
            movimentoTotal.quantidade,
            formatarMoeda(movimentoTotal.valorDeclarado),
            formatarMoeda(movimentoTotal.valorConferido),
            formatarMoeda(movimentoTotal.diferenca),
          ])
        }
        await exportarRelatorioPdf({
          nomeArquivo: `${nome}.pdf`,
          titulo: 'Movimento por período',
          textoFiltro,
          colunas: ['Dia', 'Volumes', 'Declarado', 'Conferido', 'Diferença'],
          larguras: [40, 22, 36, 36, 36],
          alinharDireita: [false, true, true, true, true],
          linhas,
          indicesLinhaDestaque: movimentoTotal ? [linhas.length - 1] : [],
          urlLogomarca,
        })
      } else if (aba === 'diferencas') {
        const nome = nomeArquivoRelatorio('diferencas-e-extravios', dataInicio, dataFim)
        const linhas = (diferencas || []).map((l) => [
          formatarData(l.data),
          l.lojaNome,
          l.responsavelNome,
          l.identificacao,
          l.situacao === 'extraviado' ? 'Extraviado' : 'Com diferença',
          formatarMoeda(l.valorDeclarado),
          formatarMoeda(l.valorContadoOuPerda),
          l.observacoes || '—',
        ])
        await exportarRelatorioPdf({
          nomeArquivo: `${nome}.pdf`,
          titulo: 'Diferenças e extravios',
          textoFiltro,
          colunas: [
            'Data',
            'Loja',
            'Com quem',
            'Volume',
            'Situação',
            'Declarado',
            'Contado/Perda',
            'Observações',
          ],
          larguras: [20, 24, 22, 28, 20, 20, 20, 26],
          alinharDireita: [false, false, false, false, false, true, true, false],
          linhas,
          urlLogomarca,
        })
      } else if (aba === 'tempo_etapas') {
        const nome = nomeArquivoRelatorio('tempo-de-cada-etapa', dataInicio, dataFim)
        const linhas = (tempoEtapas?.etapas || []).map((e) => [
          e.nome,
          e.descricao,
          e.tempoMedioFormatado,
          String(e.volumesConcluidos),
          String(e.volumesEmAndamento),
        ])
        await exportarRelatorioPdf({
          nomeArquivo: `${nome}.pdf`,
          titulo: 'Tempo de cada etapa',
          textoFiltro,
          colunas: ['Etapa', 'Descrição', 'Tempo médio', 'Concluídos', 'Em andamento'],
          larguras: [40, 68, 28, 22, 22],
          alinharDireita: [false, false, true, true, true],
          linhas,
          urlLogomarca,
        })
      } else if (aba === 'por_pessoa') {
        const nome = nomeArquivoRelatorio('volumes-por-pessoa', dataInicio, dataFim)
        const linhas = (porPessoa?.pessoas || []).map((p) => [
          p.nome,
          rotuloPapel(p.papel),
          p.volumesEntregues,
          p.volumesRecebidos,
          p.volumesRecusados,
          p.totalMovimentacoes,
        ])
        if (porPessoa?.total) {
          linhas.push([
            'TOTAL',
            '—',
            porPessoa.total.volumesEntregues,
            porPessoa.total.volumesRecebidos,
            porPessoa.total.volumesRecusados,
            porPessoa.total.totalMovimentacoes,
          ])
        }
        await exportarRelatorioPdf({
          nomeArquivo: `${nome}.pdf`,
          titulo: 'Volumes por pessoa',
          textoFiltro,
          colunas: ['Usuário', 'Perfil', 'Entregou', 'Recebeu', 'Recusou', 'Total'],
          larguras: [48, 32, 25, 25, 25, 25],
          alinharDireita: [false, false, true, true, true, true],
          linhas,
          indicesLinhaDestaque: porPessoa?.total ? [linhas.length - 1] : [],
          urlLogomarca,
        })
      }
    } finally {
      setExportando(false)
    }
  }

  // ----------------------------------------------------------------- dados
  const movimentoTotal = useMemo(() => {
    if (!movimento || movimento.length === 0) return null
    return movimento.reduce(
      (acc, d) => ({
        quantidade: acc.quantidade + d.quantidade,
        valorDeclarado: acc.valorDeclarado + d.valorDeclarado,
        valorConferido: acc.valorConferido + d.valorConferido,
        diferenca: acc.diferenca + d.diferenca,
      }),
      { quantidade: 0, valorDeclarado: 0, valorConferido: 0, diferenca: 0 },
    )
  }, [movimento])

  // ------------------------------------------------------------------- view
  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#173A5F]">Relatórios</h1>
        <p className="text-sm text-[#5B6675] mt-0.5">
          Análise do movimento, divergências, tempos e produtividade da equipe — acesso exclusivo do
          Gestor.
        </p>
      </div>

      {/* Abas */}
      <div className="flex gap-2 flex-wrap">
        <Button
          variant={aba === 'movimento' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setAba('movimento')}
          className="gap-1.5"
        >
          <BarChart3 className="w-4 h-4" /> Movimento por período
        </Button>
        <Button
          variant={aba === 'diferencas' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setAba('diferencas')}
          className="gap-1.5"
        >
          <ShieldAlert className="w-4 h-4" /> Diferenças e extravios
        </Button>
        <Button
          variant={aba === 'tempo_etapas' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setAba('tempo_etapas')}
          className="gap-1.5"
        >
          <Clock className="w-4 h-4" /> Tempo de cada etapa
        </Button>
        <Button
          variant={aba === 'por_pessoa' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setAba('por_pessoa')}
          className="gap-1.5"
        >
          <Users className="w-4 h-4" /> Por pessoa
        </Button>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#173A5F]">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>Filtros</span>
            {temFiltroAtivo && (
              <Badge variant="secondary" className="text-[11px] bg-blue-50 text-blue-700">
                Ativos
              </Badge>
            )}
          </div>
          {temFiltroAtivo && (
            <Button
              variant="ghost"
              size="sm"
              onClick={limparFiltros}
              className="text-xs text-slate-500 hover:text-red-600 h-8 px-2"
            >
              <X className="w-3.5 h-3.5 mr-1" /> Limpar filtros
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Data início</label>
            <Input
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              className="h-9 text-xs px-2"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Data fim</label>
            <Input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="h-9 text-xs px-2"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5B6675]">Loja</label>
            <Select value={lojaId} onValueChange={setLojaId}>
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue placeholder="Todas as lojas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as lojas</SelectItem>
                {lojas.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#5B6675]">{textoFiltro}</span>
          <Button size="sm" onClick={aplicarFiltros} disabled={carregando}>
            {carregando ? (
              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
            ) : (
              <BarChart3 className="w-4 h-4 mr-1" />
            )}
            Gerar relatório
          </Button>
        </div>
      </div>

      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {erro}
        </div>
      )}

      {/* Relatório 1 — Movimento por período */}
      {aba === 'movimento' && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-bold text-[#173A5F] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                Movimento por período
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarExcel}
                  disabled={exportando || !movimento}
                  className="gap-1.5 text-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Exportar Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarPdf}
                  disabled={exportando || !movimento}
                  className="gap-1.5 text-xs"
                >
                  <FileText className="w-3.5 h-3.5" /> Exportar PDF
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {carregando && !movimento ? (
              <div className="flex items-center justify-center py-10 text-[#5B6675]">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Gerando relatório...
              </div>
            ) : !movimento || movimento.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
                Nenhum movimento encontrado para os filtros selecionados.
              </div>
            ) : (
              <>
                {/* Tabela desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-[#5B6675]">
                        <th className="text-left py-2 font-semibold">Dia</th>
                        <th className="text-right py-2 font-semibold">Volumes</th>
                        <th className="text-right py-2 font-semibold">Valor declarado</th>
                        <th className="text-right py-2 font-semibold">Valor conferido</th>
                        <th className="text-right py-2 font-semibold">Diferença</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimento.map((d) => (
                        <tr key={d.dia} className="border-b border-slate-100">
                          <td className="py-2 text-[#1C2430]">{formatarData(d.dia)}</td>
                          <td className="py-2 text-right text-[#1C2430]">{d.quantidade}</td>
                          <td className="py-2 text-right text-[#1C2430]">
                            {formatarMoeda(d.valorDeclarado)}
                          </td>
                          <td className="py-2 text-right text-[#1C2430]">
                            {formatarMoeda(d.valorConferido)}
                          </td>
                          <td
                            className={`py-2 text-right font-medium ${
                              d.diferenca < 0
                                ? 'text-red-600'
                                : d.diferenca > 0
                                  ? 'text-emerald-600'
                                  : 'text-[#1C2430]'
                            }`}
                          >
                            {formatarMoeda(d.diferenca)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {movimentoTotal && (
                      <tfoot>
                        <tr className="border-t-2 border-[#173A5F]/30 font-bold text-[#173A5F]">
                          <td className="py-2">TOTAL</td>
                          <td className="py-2 text-right">{movimentoTotal.quantidade}</td>
                          <td className="py-2 text-right">
                            {formatarMoeda(movimentoTotal.valorDeclarado)}
                          </td>
                          <td className="py-2 text-right">
                            {formatarMoeda(movimentoTotal.valorConferido)}
                          </td>
                          <td className="py-2 text-right">
                            {formatarMoeda(movimentoTotal.diferenca)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Cards mobile */}
                <div className="md:hidden space-y-2">
                  {movimento.map((d) => (
                    <div
                      key={d.dia}
                      className="rounded-xl border border-slate-200 p-3 space-y-1.5 bg-white"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#173A5F]">
                          {formatarData(d.dia)}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                          {d.quantidade} vol.
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-xs text-[#5B6675]">
                        <span>
                          Declarado:{' '}
                          <strong className="text-[#1C2430]">
                            {formatarMoeda(d.valorDeclarado)}
                          </strong>
                        </span>
                        <span>
                          Conferido:{' '}
                          <strong className="text-[#1C2430]">
                            {formatarMoeda(d.valorConferido)}
                          </strong>
                        </span>
                        <span className="col-span-2">
                          Diferença:{' '}
                          <strong
                            className={
                              d.diferenca < 0
                                ? 'text-red-600'
                                : d.diferenca > 0
                                  ? 'text-emerald-600'
                                  : 'text-[#1C2430]'
                            }
                          >
                            {formatarMoeda(d.diferenca)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                  {movimentoTotal && (
                    <div className="rounded-xl border-2 border-[#173A5F]/30 bg-slate-50 p-3 text-sm font-bold text-[#173A5F] space-y-1">
                      <div className="flex items-center justify-between">
                        <span>TOTAL</span>
                        <span>{movimentoTotal.quantidade} vol.</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-xs">
                        <span>Declarado: {formatarMoeda(movimentoTotal.valorDeclarado)}</span>
                        <span>Conferido: {formatarMoeda(movimentoTotal.valorConferido)}</span>
                        <span className="col-span-2">
                          Diferença: {formatarMoeda(movimentoTotal.diferenca)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Relatório 2 — Diferenças e extravios */}
      {aba === 'diferencas' && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-bold text-[#173A5F] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Diferenças e extravios
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarExcel}
                  disabled={exportando || !diferencas}
                  className="gap-1.5 text-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Exportar Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarPdf}
                  disabled={exportando || !diferencas}
                  className="gap-1.5 text-xs"
                >
                  <FileText className="w-3.5 h-3.5" /> Exportar PDF
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {carregando && !diferencas ? (
              <div className="flex items-center justify-center py-10 text-[#5B6675]">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Gerando relatório...
              </div>
            ) : !diferencas || diferencas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
                Nenhuma diferença ou extravio encontrado para os filtros selecionados.
              </div>
            ) : (
              <div className="space-y-3">
                {diferencas.map((l) => (
                  <div
                    key={l.volumeId}
                    className={[
                      'rounded-xl border p-3 space-y-2 bg-white',
                      l.situacao === 'extraviado'
                        ? 'border-red-200 bg-red-50/30'
                        : 'border-amber-200 bg-amber-50/30',
                    ].join(' ')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#173A5F]">{l.identificacao}</p>
                        <p className="text-xs text-[#5B6675] flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> {formatarData(l.data)}
                          {' · '}
                          <Store className="w-3 h-3" /> {l.lojaNome}
                        </p>
                      </div>
                      <Badge
                        className={
                          l.situacao === 'extraviado'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }
                      >
                        {l.situacao === 'extraviado' ? 'Extraviado' : 'Com diferença'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs text-[#5B6675]">
                      <span>
                        Com quem estava:{' '}
                        <strong className="text-[#1C2430]">{l.responsavelNome}</strong>
                      </span>
                      <span>
                        Valor declarado:{' '}
                        <strong className="text-[#1C2430]">
                          {formatarMoeda(l.valorDeclarado)}
                        </strong>
                      </span>
                      <span>
                        {l.situacao === 'extraviado' ? 'Perda' : 'Diferença'}:{' '}
                        <strong
                          className={l.valorContadoOuPerda < 0 ? 'text-red-600' : 'text-[#1C2430]'}
                        >
                          {formatarMoeda(l.valorContadoOuPerda)}
                        </strong>
                      </span>
                    </div>
                    {l.observacoes && (
                      <p className="text-xs text-[#1C2430] bg-slate-50 border border-slate-100 rounded-lg p-2 leading-relaxed">
                        {l.observacoes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Relatório 3 — Tempo de cada etapa */}
      {aba === 'tempo_etapas' && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-bold text-[#173A5F] flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                Tempo de cada etapa
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarExcel}
                  disabled={exportando || !tempoEtapas}
                  className="gap-1.5 text-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Exportar Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarPdf}
                  disabled={exportando || !tempoEtapas}
                  className="gap-1.5 text-xs"
                >
                  <FileText className="w-3.5 h-3.5" /> Exportar PDF
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {carregando && !tempoEtapas ? (
              <div className="flex items-center justify-center py-10 text-[#5B6675]">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Gerando relatório...
              </div>
            ) : !tempoEtapas || tempoEtapas.totalVolumesAnalisados === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
                Nenhum volume encontrado para os filtros selecionados.
              </div>
            ) : (
              <>
                <div className="mb-4 text-xs text-[#5B6675]">
                  Calculado a partir do histórico imutável de custódia e conferências de{' '}
                  <strong className="text-[#173A5F] font-semibold">
                    {tempoEtapas.totalVolumesAnalisados} volume(s)
                  </strong>{' '}
                  analisado(s).
                </div>

                {/* Tabela desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-[#5B6675]">
                        <th className="text-left py-2 font-semibold">Etapa</th>
                        <th className="text-left py-2 font-semibold">O que mede</th>
                        <th className="text-right py-2 font-semibold">Tempo médio</th>
                        <th className="text-right py-2 font-semibold">Concluídos</th>
                        <th className="text-right py-2 font-semibold">Em andamento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tempoEtapas.etapas.map((etapa) => (
                        <tr
                          key={etapa.chave}
                          className="border-b border-slate-100 hover:bg-slate-50/50"
                        >
                          <td className="py-2.5 font-bold text-[#173A5F]">{etapa.nome}</td>
                          <td className="py-2.5 text-xs text-[#5B6675]">{etapa.descricao}</td>
                          <td className="py-2.5 text-right font-bold text-indigo-700">
                            {etapa.tempoMedioFormatado}
                          </td>
                          <td className="py-2.5 text-right text-[#1C2430]">
                            {etapa.volumesConcluidos}
                          </td>
                          <td className="py-2.5 text-right text-[#5B6675]">
                            {etapa.volumesEmAndamento > 0 ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] bg-amber-50 text-amber-700 border-amber-200"
                              >
                                {etapa.volumesEmAndamento}
                              </Badge>
                            ) : (
                              '0'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Cards mobile */}
                <div className="md:hidden space-y-3">
                  {tempoEtapas.etapas.map((etapa) => (
                    <div
                      key={etapa.chave}
                      className="rounded-xl border border-slate-200 p-3 space-y-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#173A5F]">{etapa.nome}</p>
                          <p className="text-xs text-[#5B6675]">{etapa.descricao}</p>
                        </div>
                        <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-xs shrink-0">
                          {etapa.tempoMedioFormatado}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#5B6675] pt-1 border-t border-slate-100">
                        <span>
                          Concluídos:{' '}
                          <strong className="text-[#1C2430]">{etapa.volumesConcluidos}</strong>
                        </span>
                        <span>
                          Em andamento:{' '}
                          <strong className="text-[#1C2430]">{etapa.volumesEmAndamento}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Relatório 4 — Por pessoa */}
      {aba === 'por_pessoa' && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-bold text-[#173A5F] flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                Volumes por pessoa
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarExcel}
                  disabled={exportando || !porPessoa}
                  className="gap-1.5 text-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Exportar Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarPdf}
                  disabled={exportando || !porPessoa}
                  className="gap-1.5 text-xs"
                >
                  <FileText className="w-3.5 h-3.5" /> Exportar PDF
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {carregando && !porPessoa ? (
              <div className="flex items-center justify-center py-10 text-[#5B6675]">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Gerando relatório...
              </div>
            ) : !porPessoa || porPessoa.pessoas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-[#5B6675]">
                Nenhuma movimentação de entrega/recebimento encontrada para os filtros selecionados.
              </div>
            ) : (
              <>
                {/* Tabela desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-[#5B6675]">
                        <th className="text-left py-2 font-semibold">Usuário</th>
                        <th className="text-left py-2 font-semibold">Perfil</th>
                        <th className="text-right py-2 font-semibold">Entregou</th>
                        <th className="text-right py-2 font-semibold">Recebeu</th>
                        <th className="text-right py-2 font-semibold">Recusou</th>
                        <th className="text-right py-2 font-semibold">Total movimentações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {porPessoa.pessoas.map((p) => (
                        <tr
                          key={p.usuarioId}
                          className="border-b border-slate-100 hover:bg-slate-50/50"
                        >
                          <td className="py-2.5 font-bold text-[#173A5F]">
                            {p.nome}
                            {p.motivosRecusa && p.motivosRecusa.length > 0 && (
                              <p className="text-[11px] font-normal text-red-600 mt-0.5">
                                Motivo(s) recusa: {p.motivosRecusa.join(' · ')}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 text-xs text-[#5B6675]">{rotuloPapel(p.papel)}</td>
                          <td className="py-2.5 text-right font-medium text-[#1C2430]">
                            {p.volumesEntregues}
                          </td>
                          <td className="py-2.5 text-right font-medium text-[#1C2430]">
                            {p.volumesRecebidos}
                          </td>
                          <td
                            className={`py-2.5 text-right font-medium ${
                              p.volumesRecusados > 0 ? 'text-red-600 font-bold' : 'text-[#5B6675]'
                            }`}
                          >
                            {p.volumesRecusados}
                          </td>
                          <td className="py-2.5 text-right font-bold text-[#173A5F]">
                            {p.totalMovimentacoes}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {porPessoa.total && (
                      <tfoot>
                        <tr className="border-t-2 border-[#173A5F]/30 font-bold text-[#173A5F] bg-slate-50/60">
                          <td className="py-2.5" colSpan={2}>
                            TOTAL
                          </td>
                          <td className="py-2.5 text-right">{porPessoa.total.volumesEntregues}</td>
                          <td className="py-2.5 text-right">{porPessoa.total.volumesRecebidos}</td>
                          <td className="py-2.5 text-right text-red-600">
                            {porPessoa.total.volumesRecusados}
                          </td>
                          <td className="py-2.5 text-right text-base text-[#173A5F]">
                            {porPessoa.total.totalMovimentacoes}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Cards mobile */}
                <div className="md:hidden space-y-2">
                  {porPessoa.pessoas.map((p) => (
                    <div
                      key={p.usuarioId}
                      className="rounded-xl border border-slate-200 p-3 space-y-1.5 bg-white"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-[#173A5F]">{p.nome}</p>
                          <p className="text-xs text-[#5B6675]">{rotuloPapel(p.papel)}</p>
                        </div>
                        <Badge variant="outline" className="text-xs font-bold text-[#173A5F]">
                          {p.totalMovimentacoes} total
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-xs text-[#5B6675] pt-1 border-t border-slate-100">
                        <span>
                          Entregou: <strong className="text-[#1C2430]">{p.volumesEntregues}</strong>
                        </span>
                        <span>
                          Recebeu: <strong className="text-[#1C2430]">{p.volumesRecebidos}</strong>
                        </span>
                        <span>
                          Recusou:{' '}
                          <strong
                            className={p.volumesRecusados > 0 ? 'text-red-600' : 'text-[#1C2430]'}
                          >
                            {p.volumesRecusados}
                          </strong>
                        </span>
                      </div>
                      {p.motivosRecusa && p.motivosRecusa.length > 0 && (
                        <p className="text-[11px] text-red-600 bg-red-50 border border-red-100 rounded-md p-1.5 mt-1">
                          Motivos de recusa: {p.motivosRecusa.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}

                  {porPessoa.total && (
                    <div className="rounded-xl border-2 border-[#173A5F]/30 bg-slate-50 p-3 text-sm font-bold text-[#173A5F] space-y-1">
                      <div className="flex items-center justify-between">
                        <span>TOTAL GERAL</span>
                        <span className="text-base">{porPessoa.total.totalMovimentacoes} mov.</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-xs font-semibold pt-1 border-t border-slate-200">
                        <span>Entregues: {porPessoa.total.volumesEntregues}</span>
                        <span>Recebidos: {porPessoa.total.volumesRecebidos}</span>
                        <span className="text-red-600">
                          Recusados: {porPessoa.total.volumesRecusados}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
