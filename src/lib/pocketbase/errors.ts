import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')

  // Mensagens do servidor (ex.: hooks que lançam BadRequestError) chegam em
  // error.response.message; o SDK às vezes copia para error.message só quando
  // não é "Failed to create record.". Garantimos que a mensagem real vença.
  const resposta = error.response as { message?: string } | undefined
  const msgServidor = resposta?.message || error.message || ''
  if (msgServidor && !isMensagemGenerica(msgServidor)) return msgServidor

  return msgServidor || 'An unexpected error occurred.'
}

// Mensagens genéricas do PocketBase que não ajudam o usuário — quando só
// sobra uma delas, a tela mostra o texto amigável que ela mesma monta.
const MENSAGENS_GENERICAS = [
  'failed to create record',
  'failed to update record',
  'failed to delete record',
  'something went wrong',
  'an unexpected error occurred',
]

function isMensagemGenerica(msg: string): boolean {
  const normalizada = msg.toLowerCase().trim()
  return MENSAGENS_GENERICAS.some((g) => normalizada === g || normalizada.startsWith(g))
}
