/**
 * Datas CALENDÁRIAS (date-only, "yyyy-mm-dd") — sem hora e sem fuso.
 *
 * O PocketBase grava campos de data como "yyyy-mm-dd 00:00:00.000Z"
 * (meia-noite UTC). Se o valor for convertido com new Date() e depois exibido
 * no fuso do Brasil (UTC-3), a meia-noite UTC vira 21:00 do dia ANTERIOR —
 * é exatamente esse o desvio de "um dia a menos" relatado no fechamento.
 *
 * Regra do sistema: a data do movimento é uma DATA CALENDÁRIA. O que o
 * usuário seleciona no calendário é o que o banco grava e o que as telas,
 * comprovantes e relatórios mostram — para qualquer fuso do Brasil.
 */

/** Verifica se o resto da string (após "yyyy-mm-dd") é só meia-noite UTC. */
export function ehMeiaNoiteUtc(resto: string): boolean {
  const t = resto.trim()
  // vazio | " " | "T" | "00:00" | "00:00:00" | "00:00:00.000Z" | " 00:00:00.000Z"
  return t === '' || t === 'T' || /^0{2}(:0{2}(:0{2}(\.0+Z?)?)?)?$/.test(t)
}

/** Extrai a parte "yyyy-mm-dd" de uma string de data do PocketBase. */
export function diaCalendario(valor: string | null | undefined): string {
  if (!valor) return ''
  return valor.slice(0, 10)
}

/** Verifica se a string é uma data calendário "yyyy-mm-dd". */
export function ehDataCalendario(valor: string | null | undefined): valor is string {
  return !!valor && /^\d{4}-\d{2}-\d{2}$/.test(valor)
}

/**
 * Formata uma data do banco como dd/mm/aaaa, SEM conversão de fuso quando ela
 * é data calendário (só data ou meia-noite UTC). Timestamps reais (com hora de
 * evento, ex.: created) continuam convertidos para o fuso local.
 */
export function formatarDataCalendario(valor: string | null | undefined): string {
  if (!valor) return '-'
  const m = valor.trim().match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/)
  if (!m) return '-'
  if (ehMeiaNoiteUtc(m[4])) {
    return `${m[3]}/${m[2]}/${m[1]}`
  }
  // timestamp real de evento: formata no fuso local
  const d = new Date(valor)
  if (isNaN(d.getTime())) return '-'
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/** Data de HOJE no fuso local, em "yyyy-mm-dd". */
export function dataCalendarioHoje(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
