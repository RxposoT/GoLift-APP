-- Quem acede a quê (GL-005A, issue #17). Sem uma permissão aqui, a app não tem acesso.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
grant usage on all sequences in schema public to authenticated;

do $$
declare tabela text;
begin
  for tabela in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', tabela);
  end loop;
end $$;

-- Comum a todos. O ecrã de login lê as frases para saber se há ligação.
grant select on public.daily_phrases to anon, authenticated;
create policy "Ler frases" on public.daily_phrases for select to anon, authenticated using (true);
grant select on public.exercises to authenticated;
create policy "Ler exercícios" on public.exercises for select to authenticated using (true);

-- Perfil
grant select, insert, update on public.profiles to authenticated;
create policy "Ler o próprio perfil" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "Criar o próprio perfil" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "Alterar o próprio perfil" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Treinos
grant select, insert, update, delete on public.workouts, public.workout_exercises to authenticated;
create policy "Gerir os próprios treinos" on public.workouts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Gerir exercícios dos próprios treinos" on public.workout_exercises for all to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));

grant select, insert on public.workout_sessions to authenticated;
create policy "Ler as próprias sessões" on public.workout_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Registar sessões nos próprios treinos" on public.workout_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));

grant select, insert, update, delete on public.workout_sets to authenticated;
create policy "Gerir séries das próprias sessões" on public.workout_sets for all to authenticated
  using (exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())));

-- Prontidão, peso e notificações
grant select, insert, update on public.daily_readiness to authenticated;
create policy "Gerir a própria prontidão" on public.daily_readiness for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.weight_history, public.push_tokens to authenticated;
create policy "Gerir o próprio peso" on public.weight_history for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Gerir as próprias notificações" on public.push_tokens for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Escrito só pelo backend; cada pessoa lê o que é seu
grant select on public.workout_feedback, public.ai_plans, public.ai_reports to authenticated;
create policy "Ler o próprio feedback" on public.workout_feedback for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Ler os próprios planos" on public.ai_plans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Ler os próprios relatórios" on public.ai_reports for select to authenticated
  using ((select auth.uid()) = user_id);
