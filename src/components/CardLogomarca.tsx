import { useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Image as ImageIcon, Upload, Trash2, Loader2 } from 'lucide-react'

interface CardLogomarcaProps {
  idEmpresa: string
  /** URL da logo já anexada (null = nenhuma). */
  urlAtual: string | null
  /** Chamado após salvar/remover para o app recarregar a logo. */
  aoSalvar: () => void
}

const TAMANHO_MAX = 2 * 1024 * 1024 // 2 MB, igual ao campo file na migração
const TIPOS_ACEITOS = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']

/**
 * Card "Logomarca do programa" em Configurações: anexar/trocar a logo da
 * empresa (campo file `logomarca` da coleção `empresa`), com preview e
 * opção de remover. Restrito a quem acessa Configurações (rota já protegida).
 */
export default function CardLogomarca({ idEmpresa, urlAtual, aoSalvar }: CardLogomarcaProps) {
  const { toast } = useToast()
  const inputArquivo = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [removendo, setRemovendo] = useState(false)

  const escolherArquivo = (f: File | null) => {
    if (!f) return
    if (!TIPOS_ACEITOS.includes(f.type)) {
      toast({
        title: 'Formato não aceito',
        description: 'Use uma imagem PNG, JPG, SVG ou WEBP.',
        variant: 'destructive',
      })
      return
    }
    if (f.size > TAMANHO_MAX) {
      toast({
        title: 'Arquivo muito grande',
        description: 'A logomarca deve ter no máximo 2 MB.',
        variant: 'destructive',
      })
      return
    }
    setArquivo(f)
    setPreview(URL.createObjectURL(f))
  }

  const salvar = async () => {
    if (!arquivo || !idEmpresa) return
    setSalvando(true)
    try {
      const form = new FormData()
      form.append('logomarca', arquivo)
      await pb.collection('empresa').update(idEmpresa, form)
      toast({
        title: 'Logomarca salva',
        description: 'A nova logo já aparece no menu, no login e nos PDFs.',
      })
      setArquivo(null)
      setPreview(null)
      if (inputArquivo.current) inputArquivo.current.value = ''
      aoSalvar()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar a logomarca.'
      toast({ title: 'Erro ao salvar', description: msg, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  const remover = async () => {
    if (!idEmpresa) return
    setRemovendo(true)
    try {
      await pb.collection('empresa').update(idEmpresa, { logomarca: null })
      toast({ title: 'Logomarca removida', description: 'O app volta a mostrar o texto padrão.' })
      setArquivo(null)
      setPreview(null)
      if (inputArquivo.current) inputArquivo.current.value = ''
      aoSalvar()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível remover a logomarca.'
      toast({ title: 'Erro ao remover', description: msg, variant: 'destructive' })
    } finally {
      setRemovendo(false)
    }
  }

  const imagemPreview = preview || urlAtual

  return (
    <Card className="rounded-2xl border border-black/10 bg-white shadow-sm overflow-hidden">
      <CardHeader className="p-5 sm:p-6 pb-2 border-b border-black/5 bg-[#173A5F]/[0.02]">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-5 h-5 text-[#173A5F]" />
          <CardTitle className="text-base sm:text-lg text-[#173A5F] font-bold">
            Logomarca do programa
          </CardTitle>
        </div>
        <CardDescription className="text-xs text-[#5B6675]">
          Aparece no menu lateral, na barra do celular, na tela de login e no cabeçalho dos PDFs
          (comprovante de entrega e relatórios). PNG, JPG, SVG ou WEBP, até 2 MB.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {/* Preview */}
          <div className="w-full sm:w-64 h-32 rounded-xl border border-dashed border-black/15 bg-[#F4F2ED]/60 flex items-center justify-center overflow-hidden flex-shrink-0">
            {imagemPreview ? (
              <img
                src={imagemPreview}
                alt="Pré-visualização da logomarca"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center text-center px-4">
                <ImageIcon className="w-8 h-8 text-slate-300 mb-1.5" />
                <p className="text-[11px] text-[#5B6675]">Nenhuma logomarca anexada</p>
              </div>
            )}
          </div>

          {/* Ações */}
          <div className="flex-1 w-full space-y-3">
            <input
              ref={inputArquivo}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml,image/webp"
              className="hidden"
              onChange={(e) => {
                escolherArquivo(e.target.files?.[0] || null)
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputArquivo.current?.click()}
                disabled={salvando || removendo}
                className="h-9 px-3 rounded-xl border-[#173A5F]/20 text-[#173A5F] hover:bg-[#173A5F] hover:text-white font-semibold text-xs press-pop"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                {imagemPreview ? 'Trocar imagem' : 'Escolher arquivo'}
              </Button>
              {arquivo && (
                <span className="text-xs text-[#5B6675] truncate max-w-[180px]">
                  {arquivo.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={salvar}
                disabled={!arquivo || salvando || removendo}
                className="h-9 px-5 rounded-xl bg-[#E4572E] hover:bg-[#c9451e] text-white font-semibold text-xs shadow-md press-pop"
              >
                {salvando ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  'Salvar logomarca'
                )}
              </Button>
              {urlAtual && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={remover}
                  disabled={salvando || removendo}
                  className="h-9 px-3 rounded-xl text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold text-xs"
                >
                  {removendo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                      Remover
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
