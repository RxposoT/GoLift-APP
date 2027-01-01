-- Contas A, B e anónima contra a base criada pelas migrações. Tudo é desfeito no fim.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(32);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@exemplo.test', '{"nome":"Conta A"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@exemplo.test', '{"nome":"Conta B"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@exemplo.test', '{"tipo":1}');
insert into exercises (id, nome) values (-1, 'Exercício de teste');
insert into workouts (id, user_id, nome) values
  (-1, '00000000-0000-0000-0000-00000000000a', 'Treino A'),
  (-2, '00000000-0000-0000-0000-00000000000b', 'Treino B');
insert into workout_exercises (workout_id, exercise_id) values (-1, -1), (-2, -1);
insert into workout_sessions (id, workout_id, user_id, data_fim) values
  (-1, -1, '00000000-0000-0000-0000-00000000000a', now()),
  (-2, -1, '00000000-0000-0000-0000-00000000000a', now() - interval '1 day'),
  (-3, -1, '00000000-0000-0000-0000-00000000000a', now() - interval '5 days'),
  (-4, -1, '00000000-0000-0000-0000-00000000000a', now() - interval '6 days'),
  (-5, -1, '00000000-0000-0000-0000-00000000000a', now() - interval '7 days'),
  (-6, -2, '00000000-0000-0000-0000-00000000000b', now());
insert into workout_sets (session_id, exercise_id, numero_serie, repeticoes, peso) values
  (-1, -1, 1, 8, 60), (-1, -1, 2, 5, 80), (-6, -1, 1, 3, 100);
insert into workout_feedback (session_id, user_id) select id, user_id from workout_sessions where id in (-1, -6);
insert into daily_readiness (user_id) select id from profiles where nome like 'Conta%';
insert into weight_history (user_id, week, weight) select id, '2027-W01', 70 from profiles where nome like 'Conta%';
insert into ai_plans (user_id, mes, conteudo) select id, '2027-01', '{}' from profiles where nome like 'Conta%';
insert into ai_reports (user_id, semana_inicio, conteudo) select id, '2027-01-01', '{}' from profiles where nome like 'Conta%';
insert into push_tokens (user_id, token, platform) select id, 'token', 'ios' from profiles where nome like 'Conta%';
insert into daily_phrases (data, frase) values ('1900-01-01', 'Frase de teste');

select is((select count(*)::integer from pg_tables where schemaname = 'public'), 13, 'Há 13 tabelas');
select is_empty($$select tablename from pg_tables where schemaname = 'public' and not rowsecurity$$,
  'Todas as tabelas têm regras de acesso ativas');
select is((select nome from profiles where email = 'a@exemplo.test'), 'Conta A', 'O registo cria o perfil');
select cmp_ok((select count(*)::integer from exercises where id > 0), '>=', 200, 'O catálogo tem exercícios');

-- Conta A
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select results_eq('select nome from profiles', array['Conta A'], 'A só lê o próprio perfil');
select lives_ok($$update profiles set idade = 30, xp = 10 where nome = 'Conta A'$$, 'A altera o próprio perfil');
select is((select idade from profiles), 30, 'A alteração do perfil fica gravada');

select is((select count(*)::integer from workouts), 1, 'A só lê os próprios treinos');
select is((select count(*)::integer from workout_exercises), 1, 'A só lê os exercícios dos próprios treinos');
select is((select count(*)::integer from workout_sessions), 5, 'A só lê as próprias sessões');
select is((select count(*)::integer from workout_sets), 2, 'A só lê as próprias séries');
select is((select count(*)::integer from workout_feedback), 1, 'A só lê o próprio feedback');
select is((select count(*)::integer from daily_readiness), 1, 'A só lê a própria prontidão');
select is((select count(*)::integer from weight_history), 1, 'A só lê o próprio peso');
select is((select count(*)::integer from ai_plans), 1, 'A só lê os próprios planos de IA');
select is((select count(*)::integer from ai_reports), 1, 'A só lê os próprios relatórios de IA');
select is((select count(*)::integer from push_tokens), 1, 'A só lê as próprias notificações');

select lives_ok($$
  with s as (insert into workout_sessions (workout_id, user_id) values (-1, auth.uid()) returning id)
  select id from s$$, 'A regista uma sessão no próprio treino');
select lives_ok($$insert into workout_sets (session_id, exercise_id, numero_serie) values (-1, -1, 3)$$,
  'A regista séries na própria sessão');
select lives_ok($$insert into push_tokens (user_id, token, platform) values (auth.uid(), 'token', 'ios')
  on conflict (user_id, token) do update set platform = excluded.platform$$, 'A volta a registar o mesmo telemóvel');
select throws_ok($$insert into workout_sessions (workout_id, user_id) values (-2, auth.uid())$$,
  '42501', null, 'A não regista sessões no treino de B');
select throws_ok($$insert into workout_sets (session_id, exercise_id, numero_serie) values (-6, -1, 2)$$,
  '42501', null, 'A não regista séries na sessão de B');
select throws_ok($$insert into workouts (user_id, nome) values ('00000000-0000-0000-0000-00000000000b', 'X')$$,
  '42501', null, 'A não cria treinos em nome de B');
select throws_ok($$insert into exercises (nome) values ('X')$$, '42501', null, 'A não altera o catálogo');
select throws_ok($$update ai_plans set conteudo = '[]'$$, '42501', null, 'A não escreve planos de IA');

select results_eq('select peso, repeticoes from get_user_records(auth.uid())',
  $$values (80.0::numeric, 5)$$, 'Os recordes de A estão certos');
select is(get_user_streak(auth.uid()), '{"streak": 2, "maxStreak": 3}'::jsonb, 'Os dias seguidos de A estão certos');

-- Sem conta
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select isnt_empty('select id from daily_phrases', 'Sem conta, o login consegue testar a ligação');
select throws_ok('select id from profiles', '42501', null, 'Sem conta, não se leem perfis');
select throws_ok('select id from ai_plans', '42501', null, 'Sem conta, não se leem planos de IA');

-- Falhas conhecidas. Cada tarefa indicada retira o seu "todo".
select todo('fica para a GL-001B', 1);
select throws_ok($$select * from get_user_records('00000000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'Os recordes são privados');
reset role;
select todo('fica para a GL-001A', 1);
select is((select tipo from profiles where email = 'c@exemplo.test'), 0, 'Uma conta nova é sempre normal');

select * from finish();
rollback;
