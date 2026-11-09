import { useEffect, useState } from 'react'
import { CalendarDays, FileText, Landmark, Wallet } from 'lucide-react'
import { Loader2 } from 'lucide-react'
import {
  buscarConteudoDoVolume,
  type DocumentoVolume,
  type VolumeConteudo,
  rotuloTipoDocumento,
} from '@/services/volumeConteudo'
import { formatarData, formatarMoeda } from '@/lib/formatters'
import type { Volume } from '@/types/database'

function documentosDoConteudo(documentos: unknown): DocumentoVolume[] {
  if (!Array.isArray(documentos)) return []
  return documentos as DocumentoVolume[]
}

/**
 * Quadro "Movimento da loja" — valor, documentos com quantidade, data do
 * movimento e observação, lidos de volume_conteudo. Só aparece para quem
 * pode ver conteúdo (Caixa criadora e Gestor): o componente não é renderizado
 * para os outros papéis, e o servidor também bloqueia a leitura.
 */
export default function QuadroMovimentoDaLoja({
  volume,
  conteudoPronto,
}: {
  volume: Volume
  /** Conteúdo já carregado pela tela (evita segunda leitura do volume_conteudo). */
  conteudoPronto?: VolumeConteudo | null
}) {
  const [conteudoProprio, setConteudoProprio] = useState<VolumeConteudo | null>(null)
  const [carregando, setCarregando] = useState(conteudoPronto === undefined)

  useEffect(() => {
    if (conteudoPronto !== undefined) {
      setConteudoProprio(null)
      setCarregando(false)
      return
    }
    let ativo = true
    setCarregando(true)
    setConteudoProprio(null)
    buscarConteudoDoVolume(volume.id)
      .then((c) => {
        if (ativo) setConteudoProprio(c)
      })
      .catch(() => {
        if (ativo) setConteudoProprio(null)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [volume.id, conteudoPronto])

  const conteudo = conteudoPronto !== undefined ? conteudoPronto : conteudoProprio

  if (carregando) {
    return (
      <div className="flex items-center gap-2 text-xs text-[#5B6675] py-1">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando movimento da loja...
      </div>
    )
  }

  if (!conteudo) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#5B6675]">
        Sem registro de movimento da loja para este volume.
      </div>
    )
  }

  const docs = documentosDoConteudo(conteudo.documentos)
  const dataMovimento = conteudo.data_movimento
    ? formatarData(conteudo.data_movimento)
    : formatarData(volume.expand?.fechamento?.data_movimento || volume.created)

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2">
        <Landmark className="w-4 h-4 text-emerald-700" />
        <span className="text-sm font-bold text-[#173A5F]">Movimento da loja</span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-white border border-emerald-100 p-2.5">
          <span className="text-[11px] text-[#5B6675] block">Valor em dinheiro</span>
          <span className="font-bold text-[#173A5F] flex items-center gap-1 mt-0.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
            {formatarMoeda(conteudo.valor || 0)}
          </span>
        </div>
        <div className="rounded-xl bg-white border border-emerald-100 p-2.5">
          <span className="text-[11px] text-[#5B6675] block">Data do movimento</span>
          <span className="font-bold text-[#173A5F] flex items-center gap-1 mt-0.5">
            <CalendarDays className="w-3.5 h-3.5 text-emerald-700" />
            {dataMovimento}
          </span>
        </div>
      </div>

      <div className="rounded-xl bg-white border border-emerald-100 p-2.5">
        <span className="text-[11px] text-[#5B6675] block mb-1">Documentos</span>
        {docs.length === 0 ? (
          <span className="text-xs text-[#5B6675]">Nenhum documento informado</span>
        ) : (
          <ul className="space-y-1">
            {docs.map((d, i) => {
              const desc = (d.descricao || '').trim()
              const qtd = Number(d.quantidade) || 0
              if (qtd === 0 && !desc) return null
              return (
                <li key={i} className="text-xs text-[#1C2430] flex items-start gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <span>
                    {qtd > 0 && <strong className="font-semibold">{qtd}× </strong>}
                    {rotuloTipoDocumento(d.tipo || 'outros')}
                    {desc ? ` — ${desc}` : ''}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {conteudo.observacao && (
        <div className="rounded-xl bg-white border border-emerald-100 p-2.5">
          <span className="text-[11px] text-[#5B6675] block">Observação</span>
          <span className="text-xs text-[#1C2430]">{conteudo.observacao}</span>
        </div>
      )}
    </div>
  )
}
