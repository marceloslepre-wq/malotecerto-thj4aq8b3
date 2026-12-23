/// <reference path="../pb_data/types.d.ts" />

/**
 * Garante que todo usuário (exceto master) fique ligado a uma empresa (cliente_id).
 *
 * Usuário sem cliente_id não enxerga NADA da empresa: as regras de entregas,
 * volumes, malotes etc. exigem cliente_id = @request.auth.cliente_id, e a tela
 * fica vazia sem erro (caso do Motorista Gilvan, que não via a entrega nº 11).
 *
 * - Cadastro: o multitenant_autofill.pb.js já copia o cliente_id de quem cadastra
 *   (ou da loja). Se mesmo assim ficar vazio — por exemplo, cadastro feito pelo
 *   login master, que não tem empresa — recusa com mensagem clara.
 * - Edição: se a edição deixaria o cliente_id vazio, mantém o valor anterior.
 *
 * Só atua em requisições da API (telas); migrações e hooks internos não passam aqui.
 */

onRecordCreateRequest((e) => {
  const role = e.record.getString('role')
  if (role !== 'master' && !e.record.getString('cliente_id')) {
    const authEhMaster = e.auth && e.auth.getString('role') === 'master'
    throw new BadRequestError(
      authEhMaster
        ? 'O login master não pertence a nenhuma empresa. Entre como Gestor da empresa para cadastrar este usuário.'
        : 'Não foi possível identificar a empresa deste usuário. Cadastre-o pelo login do Gestor da empresa.',
    )
  }
  e.next()
}, 'users')

onRecordUpdateRequest((e) => {
  const role = e.record.getString('role')
  if (role !== 'master' && !e.record.getString('cliente_id')) {
    let anterior = ''
    try {
      anterior = e.record.original().getString('cliente_id')
    } catch (_) {}
    if (anterior) {
      e.record.set('cliente_id', anterior)
    }
  }
  e.next()
}, 'users')
