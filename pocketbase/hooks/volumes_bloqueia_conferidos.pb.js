/**
 * Bloqueio de alteração e exclusão de volumes já conferidos.
 *
 * Garante no backend que, uma vez que o volume tenha atingido a situação
 * 'conferido' ou 'conferido_com_diferenca', ele não possa ser alterado nem excluído,
 * mantendo a auditoria 100% íntegra.
 */

onRecordUpdate((e) => {
  const original = e.record.original()
  if (original) {
    const sitOrig = original.getString('situacao')
    if (sitOrig === 'conferido' || sitOrig === 'conferido_com_diferenca') {
      throw new BadRequestError(
        'Este volume já foi conferido pelo Gestor e não pode mais ser alterado.',
      )
    }
  }
  e.next()
}, 'volumes')

onRecordDelete((e) => {
  const sit = e.record.getString('situacao')
  if (sit === 'conferido' || sit === 'conferido_com_diferenca') {
    throw new BadRequestError('Este volume já foi conferido pelo Gestor e não pode ser excluído.')
  }
  e.next()
}, 'volumes')
