onRecordUpdate((e) => {
  const oldSituacao = e.record.original().getString('situacao')
  const newSituacao = e.record.getString('situacao')

  // Se o malote estava inativo, não pode ir diretamente para 'em_uso'
  if (oldSituacao === 'inativo' && newSituacao === 'em_uso') {
    throw new BadRequestError(
      'Malote inativo não pode ser colocado em uso diretamente. Reative-o como Disponível primeiro.',
    )
  }

  e.next()
}, 'malotes')
