# Base de dados GoLift

A base de dados nasce das migrações em [`supabase/migrations/`](../supabase/migrations). É o único caminho, igual na CI, em staging e em produção.

## Alterar

1. Criar um ficheiro novo em `supabase/migrations/`, com o nome `AAAAMMDDHHMMSS_o_que_muda.sql`. Uma migração integrada não se edita.
2. Dar as permissões e as regras de acesso de cada tabela nova. Sem elas, a app não tem acesso.
3. Cobrir o acesso em `supabase/tests/`, com as contas A, B e anónima.

## Testar

A CI cria a base do zero e corre os testes em cada PR com alterações SQL ou em `supabase/`. Com Docker, o mesmo comando corre no computador:

```bash
node scripts/verify.mjs --area database --full
```

Se a base já estiver ligada, correr antes `npx supabase@3.8.0 db reset --local`, para aplicar as migrações novas.

Um teste marcado com `todo` mostra uma falha conhecida e diz a tarefa que a fecha.

## Ficheiros antigos

Os SQL desta pasta são históricos e não servem para instalar. Saem em PRs próprios. O [inventário](../docs/sdd/GL-005A-1.md) guarda o que eram.
