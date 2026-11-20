import { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import {
  buscarConfiguracoesPrazos,
  salvarConfiguracoesPrazos,
  verificarVolumesParadosManual,
  type ConfiguracoesPrazos,
} from '@/services/configuracoes'
import { dispararAtualizacaoAlertas } from '@/hooks/useAlertasGestor'
import {
  Settings,
  Store,
  Truck,
  Building2,
  Clock,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Play,
  HelpCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import CardLogomarca from '@/components/CardLogomarca'
import { useLogomarca } from '@/hooks/useLogomarca'

export default function ConfigPrazosGestor() {
  const { user } = useAuth()
  const { toast } = useToast()
  const { urlLogomarca, atualizar: atualizarLogomarca } = useLogomarca()

  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [verificando, setVerificando] = useState(false)

  // Formulário de prazos
  const [diasNaLoja, setDiasNaLoja] = useState<string>('2')
  const [diasComMotorista, setDiasComMotorista] = useState<string>('1')
  const [diasNoCofre, setDiasNoCofre] = useState<string>('7')
  const [ultimoSalvo, setUltimoSalvo] = useState<ConfiguracoesPrazos | null>(null)

  useEffect(() => {
    async function carregar() {
      setCarregando(true)
      try {
        const dados = await buscarConfiguracoesPrazos()
        setUltimoSalvo(dados)
        setDiasNaLoja(String(dados.dias_na_loja ?? 2))
        setDiasComMotorista(String(dados.dias_com_motorista ?? 1))
        setDiasNoCofre(String(dados.dias_no_cofre ?? 7))
      } catch (_) {
        toast({
          title: 'Erro ao carregar configurações',
          description: 'Usando prazos padrão.',
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    }
    carregar()
  }, [toast])

  if (!user || user.role !== 'gestor') {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-red-600 font-semibold">Acesso restrito ao Gestor.</p>
      </div>
    )
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()

    const nLoja = parseInt(diasNaLoja, 10)
    const nMotorista = parseInt(diasComMotorista, 10)
    const nCofre = parseInt(diasNoCofre, 10)

    if (
      isNaN(nLoja) ||
      nLoja < 1 ||
      isNaN(nMotorista) ||
      nMotorista < 1 ||
      isNaN(nCofre) ||
      nCofre < 1
    ) {
      toast({
        title: 'Valores inválidos',
        description: 'Todos os prazos devem ser números inteiros maiores ou iguais a 1 dia.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const res = await salvarConfiguracoesPrazos({
        dias_na_loja: nLoja,
        dias_com_motorista: nMotorista,
        dias_no_cofre: nCofre,
      })
      setUltimoSalvo(res)
      toast({
        title: 'Prazos atualizados com sucesso',
        description:
          'Os novos limites de dias serão aplicados nas próximas checagens de volumes parados.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar.'
      toast({
        title: 'Erro ao salvar',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const handleResetarPadrao = () => {
    setDiasNaLoja('2')
    setDiasComMotorista('1')
    setDiasNoCofre('7')
  }

  const handleExecutarChecagemManual = async () => {
    setVerificando(true)
    try {
      const res = await verificarVolumesParadosManual()
      dispararAtualizacaoAlertas()
      toast({
        title: 'Checagem executada com sucesso',
        description:
          res.alertasCriados > 0
            ? `${res.alertasCriados} novo(s) alerta(s) de volume parado foram gerados.`
            : 'Nenhum volume novo parado além do prazo foi encontrado.',
      })
    } catch (_) {
      toast({
        title: 'Erro ao verificar volumes parados',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setVerificando(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Logomarca do programa (anexo, preview, salvar/remover) */}
      <CardLogomarca
        idEmpresa={user.cliente_id}
        urlAtual={urlLogomarca}
        aoSalvar={atualizarLogomarca}
      />

      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#173A5F] text-white flex items-center justify-center shadow-md">
            <Settings className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-[#173A5F] tracking-tight">
              Configurações do Gestor
            </h1>
            <p className="text-xs text-[#5B6675]">
              Defina os prazos limites para alerta de volumes parados no fluxo
            </p>
          </div>
        </div>

        {/* Botão de verificação manual */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExecutarChecagemManual}
          disabled={verificando}
          className="h-9 px-3 rounded-xl border-[#173A5F]/20 text-[#173A5F] hover:bg-[#173A5F] hover:text-white font-semibold text-xs press-pop"
        >
          <Play className={`w-3.5 h-3.5 mr-1.5 ${verificando ? 'animate-spin' : ''}`} />
          <span>{verificando ? 'Checando...' : 'Verificar volumes parados agora'}</span>
        </Button>
      </div>

      {/* Card explicativo */}
      <Card className="rounded-2xl border border-amber-200 bg-amber-50/60 shadow-sm">
        <CardContent className="p-4 sm:p-5 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
          <HelpCircle className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-950 mb-1">
              Como funciona o alerta de volume parado?
            </p>
            <p>
              O sistema verifica periodicamente (a cada hora de forma automática) todos os volumes
              ativos que estejam em uma destas três situações: <strong>Na loja</strong>,{' '}
              <strong>Com o motorista</strong> ou <strong>No cofre do galpão</strong>. Se o volume
              permanecer na mesma situação por mais dias do que o limite configurado abaixo, um
              alerta de <strong>Volume parado</strong> é gerado na sua Central de Alertas.
            </p>
            <p className="mt-1 text-amber-800">
              Volumes já encerrados (conferidos, abertos pelo gestor ou cancelados) nunca geram
              alertas de parada.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Formulário de Prazos */}
      <form onSubmit={handleSalvar}>
        <Card className="rounded-2xl border border-black/10 bg-white shadow-sm overflow-hidden">
          <CardHeader className="p-5 sm:p-6 pb-2 border-b border-black/5 bg-[#173A5F]/[0.02]">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#173A5F]" />
              <CardTitle className="text-base sm:text-lg text-[#173A5F] font-bold">
                Prazos limites de permanência (em dias)
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-[#5B6675]">
              Valores inteiros maiores ou iguais a 1 dia.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-6">
            {carregando ? (
              <div className="p-8 text-center text-xs text-[#5B6675]">
                Carregando configurações...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* 1. Na loja */}
                <div className="p-4 rounded-xl border border-black/10 bg-[#F4F2ED]/40 space-y-3">
                  <div className="flex items-center gap-2 text-[#173A5F]">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center">
                      <Store className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">Na loja</h3>
                      <p className="text-[11px] text-[#5B6675]">Com a caixa após fechamento</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prazo-loja" className="text-xs font-semibold text-[#1C2430]">
                      Prazo limite (dias)
                    </Label>
                    <div className="relative">
                      <Input
                        id="prazo-loja"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={diasNaLoja}
                        onChange={(e) => setDiasNaLoja(e.target.value)}
                        className="h-11 rounded-xl text-base font-bold text-[#173A5F] font-mono pr-14"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#5B6675]">
                        dias
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5B6675] leading-tight">
                    Padrão: <strong>2 dias</strong>. Alerta se passar deste tempo sem ser entregue
                    ao motorista.
                  </p>
                </div>

                {/* 2. Com o motorista */}
                <div className="p-4 rounded-xl border border-black/10 bg-[#F4F2ED]/40 space-y-3">
                  <div className="flex items-center gap-2 text-[#173A5F]">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">Com o motorista</h3>
                      <p className="text-[11px] text-[#5B6675]">Em trânsito ou transporte</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="prazo-motorista"
                      className="text-xs font-semibold text-[#1C2430]"
                    >
                      Prazo limite (dias)
                    </Label>
                    <div className="relative">
                      <Input
                        id="prazo-motorista"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={diasComMotorista}
                        onChange={(e) => setDiasComMotorista(e.target.value)}
                        className="h-11 rounded-xl text-base font-bold text-[#173A5F] font-mono pr-14"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#5B6675]">
                        dias
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5B6675] leading-tight">
                    Padrão: <strong>1 dia</strong>. Alerta caso o transporte demore mais de 24h para
                    ser descarregado.
                  </p>
                </div>

                {/* 3. No cofre do galpão */}
                <div className="p-4 rounded-xl border border-black/10 bg-[#F4F2ED]/40 space-y-3">
                  <div className="flex items-center gap-2 text-[#173A5F]">
                    <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-800 flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">No cofre do galpão</h3>
                      <p className="text-[11px] text-[#5B6675]">Aguardando conferência ou envio</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prazo-cofre" className="text-xs font-semibold text-[#1C2430]">
                      Prazo limite (dias)
                    </Label>
                    <div className="relative">
                      <Input
                        id="prazo-cofre"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={diasNoCofre}
                        onChange={(e) => setDiasNoCofre(e.target.value)}
                        className="h-11 rounded-xl text-base font-bold text-[#173A5F] font-mono pr-14"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#5B6675]">
                        dias
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5B6675] leading-tight">
                    Padrão: <strong>7 dias</strong>. Alerta caso o volume permaneça estocado no
                    cofre por mais de uma semana.
                  </p>
                </div>
              </div>
            )}

            {/* Ações do Formulário */}
            <div className="pt-4 border-t border-black/10 flex flex-col sm:flex-row items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetarPadrao}
                disabled={salvando || carregando}
                className="text-xs text-[#5B6675] hover:text-[#173A5F]"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                <span>Restaurar padrões (2d / 1d / 7d)</span>
              </Button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  type="submit"
                  disabled={salvando || carregando}
                  className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#E4572E] hover:bg-[#c9451e] text-white font-semibold shadow-md press-pop"
                >
                  <Save className="w-4 h-4 mr-2" />
                  <span>{salvando ? 'Salvando...' : 'Salvar configurações'}</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
