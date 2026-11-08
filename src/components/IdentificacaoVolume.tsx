import { cn } from '@/lib/utils'

export interface VolumeIdentificavel {
  tipo: string
  numero_envelope?: string | null
  lacre?: string | null
  malote?: string | Record<string, unknown> | null
  maloteCodigo?: string | null
  expand?: {
    malote?: {
      codigo?: string
    }
  } | null
}

interface Props {
  volume: VolumeIdentificavel
  /** Quando true, renderiza apenas texto simples (para toasts/resumos). */
  texto?: boolean
  className?: string
}

/**
 * Identificação reutilizável do volume:
 * envelope → "Envelope 123456" · malote → "Malote M-01 · Lacre 0186235".
 */
export function IdentificacaoVolume({ volume, texto, className }: Props) {
  const maloteExpandido =
    volume.malote && typeof volume.malote === 'object'
      ? (volume.malote as { codigo?: string })
      : volume.expand?.malote && typeof volume.expand.malote === 'object'
        ? (volume.expand.malote as { codigo?: string })
        : null
  const codigoMalote = maloteExpandido?.codigo || volume.maloteCodigo || ''

  if (volume.tipo === 'envelope_banco') {
    const rotulo = `Envelope ${volume.numero_envelope || '—'}`
    return texto ? (
      <>{rotulo}</>
    ) : (
      <span className={cn('font-semibold text-[#1C2430]', className)}>{rotulo}</span>
    )
  }

  const partes = ['Malote', codigoMalote || '—']
  if (volume.lacre) partes.push(`Lacre ${volume.lacre}`)
  const rotulo = partes.join(' · ')

  return texto ? (
    <>{rotulo}</>
  ) : (
    <span className={cn('font-semibold text-[#1C2430]', className)}>{rotulo}</span>
  )
}

/** Versão em texto puro, para toasts e mensagens. */
IdentificacaoVolume.resumo = (volume: VolumeIdentificavel): string => {
  if (volume.tipo === 'envelope_banco') {
    return `Envelope ${volume.numero_envelope || '—'}`
  }
  const codigo =
    volume.maloteCodigo ||
    (volume.malote && typeof volume.malote === 'object'
      ? (volume.malote as { codigo?: string }).codigo
      : '') ||
    (volume.expand?.malote && typeof volume.expand.malote === 'object'
      ? (volume.expand.malote as { codigo?: string }).codigo
      : '') ||
    '—'
  return volume.lacre ? `Malote ${codigo} · Lacre ${volume.lacre}` : `Malote ${codigo}`
}
