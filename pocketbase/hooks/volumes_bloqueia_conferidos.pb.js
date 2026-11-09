/**
 * Bloqueio de alteração e exclusão de volumes já conferidos ou finalizados pelo Gestor.
 *
 * Garante no backend que, uma vez que o volume tenha atingido a situação
 * 'conferido', 'conferido_com_diferenca' ou 'aberto_pelo_gestor', ele não possa
 * ser alterado nem excluído via API, mantendo a auditoria 100% íntegra.
 */

onRecordUpdate((e) => {
  const original = e.record.original()
  if (original) {
    const sitOrig = original.getString('situacao')
    if (
      sitOrig === 'conferido' ||
      sitOrig === 'conferido_com_diferenca' ||
      sitOrig === 'aberto_pelo_gestor' ||
      sitOrig === 'extraviado'
    ) {
      throw new BadRequestError(
        'Este volume já foi conferido/encerrado pelo Gestor e não pode mais ser alterado.',
      )
    }
  }
  e.next()
}, 'volumes')

onRecordDelete((e) => {
  const sit = e.record.getString('situacao')
  if (
    sit === 'conferido' ||
    sit === 'conferido_com_diferenca' ||
    sit === 'aberto_pelo_gestor' ||
    sit === 'extraviado'
  ) {
    throw new BadRequestError(
      'Este volume já foi conferido/encerrado pelo Gestor e não pode ser excluído.',
    )
  }
  e.next()
}, 'volumes')
