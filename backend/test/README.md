# Testes de integração do financeiro

Os testes usam `node:test`, `fetch` e a API Express real. O servidor de testes escuta em uma porta efêmera e não inicia `server.js` nem usa a porta 3000.

## Banco obrigatório

Os testes nunca usam `DB_NAME`. Em `NODE_ENV=test`, o pool exige `DB_TEST_*` e recusa qualquer banco cujo nome não seja exatamente `salon_manager_test`. Antes de cada criação ou limpeza de fixture, os testes também confirmam o banco ativo com `SELECT DATABASE()`.

O arquivo `schema.sql` contém as mesmas tabelas, colunas, índices, enums e chaves estrangeiras do schema principal, direcionadas a `salon_manager_test`. Ele não cria nem configura o banco. O schema principal cria o banco com `utf8mb4_unicode_ci`; o banco de testes precisa ser criado manualmente com esse mesmo charset/collation antes de carregar o arquivo, pois as tabelas herdam o padrão do banco. O runner não executa esse SQL. Prepare o banco e as credenciais de teste separadamente; não use o `.env` da aplicação como arquivo de configuração de testes.

1. Crie ou solicite um banco MySQL/MariaDB chamado `salon_manager_test`, com charset `utf8mb4` e collation `utf8mb4_unicode_ci`, e um usuário com acesso somente a esse banco. O usuário precisa de `CREATE` para carregar o schema e `SELECT`, `INSERT`, `UPDATE` e `DELETE` para executar os testes. O teste de rollback usa um trigger temporário e requer também `TRIGGER`; sem essa permissão, esse cenário é ignorado.
2. Copie `../.env.test.example` para `../.env.test` e preencha `DB_TEST_HOST`, `DB_TEST_USER` e `DB_TEST_PASSWORD` com as credenciais exclusivas de teste. Não altere `DB_NAME` nem o `.env` de desenvolvimento.
3. Depois de confirmar que o cliente MySQL está conectado ao servidor correto e que o alvo é apenas `salon_manager_test`, carregue manualmente `schema.sql`. O arquivo começa com `USE salon_manager_test` e cria as tabelas do schema; não cria bancos, não contém `DROP` ou `TRUNCATE` e não deve ser carregado em outro banco.
4. Execute `npm test` dentro de `backend/`.

O runner não cria schema nem executa migrations. As fixtures são salões sintéticos com e-mail aleatório e são apagadas por `id_salao` após cada teste. A limpeza apaga somente registros ligados aos salões criados pela própria execução.
