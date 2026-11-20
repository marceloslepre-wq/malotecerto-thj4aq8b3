/**
 * 0044: anexo da logomarca à empresa-mãe — NO-OP com comentário explícito.
 *
 * TENTATIVA ORIGINAL (removida): usar `$filesystem.fileFromPath(...)` para
 * anexar o PNG do asset. No JSVM desta instância (PocketBase v0.23) o loader
 * de migrações NÃO registra `$filesystem` (jsvm.go de v0.23 chama baseBinds,
 * dbxBinds, securityBinds, osBinds e filepathBinds — sem BindFilesystem;
 * corrigido só em versões posteriores) e a migração falhava com
 * "ReferenceError: $filesystem is not defined" no deploy.
 *
 * O anexo inicial da logo é feito pela TELA: card "Logomarca do programa" em
 * Configurações (src/components/CardLogomarca.tsx), que grava o campo file
 * `logomarca` da coleção `empresa` (criado pela migração 0042). Nenhuma
 * migração tenta anexar binário — evita try/catch silencioso e erros de deploy.
 */
migrate(
  (app) => {
    // no-op deliberado: o anexo inicial é feito pela tela de Configurações
  },
  (app) => {
    // no-op deliberado
  },
)
