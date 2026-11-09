import { useEffect, useState } from 'react'
import { Store, Calendar, Banknote, FileText, StickyNote, Loader2 } from 'lucide-react'
import { formatarData, formatarMoeda } from '@/lib/formatters'
import {
  buscarConteudoDoVolume,
  rotuloTipoDocumento,
  type VolumeConteudo,
} from '@/services/volumeConteudo'
import type { Volume } from '@/types/database'

/**
 * Busca o conteúdo privado do volume (valor/documentos/data/observação) em
 * volume_conteudo. Para motorista e financeiro o serviço falha em silêncio e
 * devolve null — o quadro simplesmente não aparece.
 */
export function useConteudoDoVolume(volume: Volume | null, ativo: boolean): VolumeConteudo | null {
  const [conteudo, setConteudo] = useState<VolumeConteudo | null>(null)
  const volumeId = volume?.id || ''

  useEffect(() => {
    if (!ativo || !volumeId) {
      setConteudo(null)
      return
    }
    let vigente = true
    setConteudo(null)
    buscarConteudoDoVolume(volumeId)
      .then((c) => {
        if (vigente) setConteudo(c)
      })
      .catch(() => {
        if (vigente) setConteudo(null)
      })
    return () => {
      vigente = false
    }
  }, [volumeId, ativo])

  return conteudo
}

/**
 * Valor real do volume: prefere o valor gravado em volume_conteudo (os volumes
 * antigos têm valor 0 na coleção volumes); sem conteúdo, usa o valor do volume.
 */
export function valorRealDoVolume(volume: Volume, conteudo: VolumeConteudo | null): number {
  if (conteudo && Number(conteudo.valor) > 0) return Number(conteudo.valor)
  return volume.valor || 0
}

function Linha({
  icone,
  rotulo,
  children,
}: {
  icone: React.ReactNode
  rotulo: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-2 text-xs">
      <span className="mt-0.5 shrink-0 text-slate-400">{icone}</span>
      <span className="text-[#5B6675] w-28 shrink-0 pt-px">{rotulo}</span>
      <span className="font-semibold text-[#173A5F] min-w-0 break-words">{children}</span>
    </div>
  )
}

/**
 * Quadro "Movimento da loja": dados do fechamento do dia registrados pela
 * Caixa (data do movimento, valor em dinheiro, documentos com quantidade e
 * observação). Exibido só para Caixa criadora e Gestor — a leitura de
 * volume_conteudo é bloqueada no servidor para os demais papéis.
 */
export function QuadroMovimentoDaLoja({
  volume,
  conteudo,
  carregando,
}: {
  volume: Volume
  conteudo: VolumeConteudo | null
  carregando?: boolean
}) {
  if (!conteudo && !carregando) return null

  const documentos = Array.isArray(conteudo?.documentos) ? conteudo!.documentos! : []

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
          <Store className="w-4 h-4 text-emerald-600" />
          Movimento da loja
        </p>
        {carregando && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />}
      </div>

      {conteudo && (
        <div className="space-y-1.5">
          <Linha icone={<Calendar className="w-3.5 h-3.5" />} rotulo="Data do movimento:">
            {conteudo.data_movimento ? formatarData(conteudo.data_movimento) : '—'}
          </Linha>
          <Linha icone={<Banknote className="w-3.5 h-3.5" />} rotulo="Valor em dinheiro:">
            {formatarMoeda(conteudo.valor || 0)}
          </Linha>
          {documentos.length > 0 && (
            <div className="flex items-start gap-2 text-xs">
              <FileText className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" />
              <span className="text-[#5B6675] w-28 shrink-0 pt-px">Documentos:</span>
              <ul className="font-semibold text-[#173A5F] min-w-0 space-y-0.5">
                {documentos.map((d, i) => (
                  <li key={i}>
                    {rotuloTipoDocumento(d.tipo)}
                    {Number(d.quantidade) > 0 ? ` · ${d.quantidade}` : ''}
                    {d.descricao ? ` — ${d.descricao}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {conteudo.observacao && (
            <Linha icone={<StickyNote className="w-3.5 h-3.5" />} rotulo="Observação:">
              {conteudo.observacao}
            </Linha>
          )}
        </div>
      )}

      {!conteudo && carregando && (
        <p className="text-xs text-emerald-800/70">Carregando movimento da loja...</p>
      )}

      <p className="text-[10px] text-emerald-800/70">
        Dados conferidos na entrega final pelo Gestor.
      </p>
    </div>
  )
}
