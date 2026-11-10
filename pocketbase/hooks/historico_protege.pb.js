/**
 * Proteção do histórico no backend:
 * O histórico é imutável e permanente para todos os usuários (gestores, caixas, motoristas, etc.).
 * Nenhuma tentativa de update ou delete em `historico` é permitida.
 *
 * NOTA: helpers declarados DENTRO dos handlers para compatibilidade com JSVM do PocketBase.
 */

onRecordUpdateRequest((e) => {
  throw new ForbiddenError('O histórico de movimentações é imutável e não pode ser editado.')
}, 'historico')

onRecordDeleteRequest((e) => {
  throw new ForbiddenError('O histórico de movimentações é permanente e não pode ser excluído.')
}, 'historico')
