-- Estrutura base do GoLift (GL-005A, issue #17). Parte de uma base vazia.
-- Depois de aplicada, este ficheiro não muda: cada correção é uma migração nova.

-- Tabelas

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  email text not null,
  tipo integer default 0,
  idade integer,
  peso numeric(5,1),
  altura numeric(5,1),
  objetivo text,
  peso_alvo numeric(5,1),
  plano text default 'free',
  plano_ativo_ate timestamptz,
  stripe_customer_id text,
  avatar_url text,
  treino_dias_semana integer,
  treino_duracao integer,
  treino_equipamento text,
  treino_nivel text,
  treino_split text,
  lesoes text,
  preferencias_exercicios text[],
  xp integer default 0,
  nivel integer default 1,
  streak integer default 0,
  streak_max integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.exercises (
  id bigserial primary key,
  nome text not null unique,
  descricao text,
  video text,
  grupo_tipo text,
  sub_tipo text,
  created_at timestamptz default now()
);

create table public.workouts (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  nome text not null,
  data_treino date default current_date,
  is_ia integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.workout_exercises (
  id bigserial primary key,
  workout_id bigint not null references public.workouts (id) on delete cascade,
  exercise_id bigint not null references public.exercises (id) on delete cascade,
  ordem integer default 0,
  unique (workout_id, exercise_id)
);

create table public.workout_sessions (
  id bigserial primary key,
  workout_id bigint not null references public.workouts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  data_inicio timestamptz default now(),
  data_fim timestamptz,
  duracao_segundos integer default 0
);

create table public.workout_sets (
  id bigserial primary key,
  session_id bigint not null references public.workout_sessions (id) on delete cascade,
  exercise_id bigint not null references public.exercises (id) on delete cascade,
  numero_serie integer not null,
  repeticoes integer default 0,
  peso numeric(6,1) default 0,
  data_serie timestamptz default now()
);

create table public.daily_readiness (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  data date not null default current_date,
  sono_horas numeric(3,1),
  sono_qualidade integer check (sono_qualidade between 1 and 5),
  stress integer check (stress between 1 and 5),
  energia integer check (energia between 1 and 5),
  musculo_dolorido text[],
  prontidao_score integer check (prontidao_score between 1 and 10),
  tags text[],
  created_at timestamptz default now(),
  unique (user_id, data)
);

create table public.workout_feedback (
  id bigserial primary key,
  session_id bigint not null unique references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sentir_score integer check (sentir_score between 1 and 5),
  dor_zones text[],
  dor_intensidade integer check (dor_intensidade between 1 and 5),
  energia_treino integer check (energia_treino between 1 and 5),
  comparacao text check (comparacao in ('melhor', 'igual', 'pior')),
  notas text,
  created_at timestamptz default now()
);

create table public.weight_history (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  week text not null,
  weight numeric(5,1) not null,
  created_at timestamptz default now(),
  unique (user_id, week)
);

create table public.ai_plans (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  mes text not null,
  conteudo jsonb not null,
  parametros jsonb,
  descanso_segundos integer default 90,
  arquivado boolean default false,
  criado_em timestamptz default now(),
  unique (user_id, mes)
);

create table public.ai_reports (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  semana_inicio text not null,
  conteudo jsonb not null,
  criado_em timestamptz default now(),
  unique (user_id, semana_inicio)
);

create table public.daily_phrases (
  id bigserial primary key,
  data date not null unique,
  frase text not null,
  criado_por uuid references public.profiles (id) on delete set null,
  criada_em timestamptz default now()
);

create table public.push_tokens (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null,
  platform text not null,
  created_at timestamptz default now(),
  unique (user_id, token)
);

create index on public.workouts (user_id);
create index on public.workout_sessions (user_id);
create index on public.workout_sessions (workout_id);
create index on public.workout_sets (session_id);
create index on public.workout_sets (exercise_id);
create index on public.workout_feedback (user_id);

-- Funções

create function public.get_user_records(p_user_id uuid)
returns table (exercise_id bigint, exercise_name text, peso numeric, repeticoes integer, data_serie timestamptz)
language sql security definer set search_path = '' as $$
  select ws.exercise_id, e.nome, max(ws.peso),
    (select ws2.repeticoes from public.workout_sets ws2
      join public.workout_sessions s2 on s2.id = ws2.session_id
      where s2.user_id = p_user_id and ws2.exercise_id = ws.exercise_id and ws2.peso = max(ws.peso)
      limit 1),
    max(ws.data_serie)
  from public.workout_sets ws
  join public.workout_sessions s on s.id = ws.session_id
  join public.exercises e on e.id = ws.exercise_id
  where s.user_id = p_user_id and ws.peso > 0
  group by ws.exercise_id, e.nome
  order by max(ws.peso) desc
  limit 20;
$$;

-- Dias seguidos com treino: cada sequência tem o mesmo valor de (dia - posição).
create function public.get_user_streak(p_user_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  with dias as (
    select distinct data_fim::date as dia from public.workout_sessions
    where user_id = p_user_id and data_fim is not null
  ), sequencias as (
    select max(dia) as fim, count(*) as total
    from (select dia, dia - (row_number() over (order by dia))::integer as grupo from dias) d
    group by grupo
  )
  select jsonb_build_object(
    'streak', coalesce((select total from sequencias where fim >= current_date - 1 order by fim desc limit 1), 0),
    'maxStreak', coalesce((select max(total) from sequencias), 0));
$$;

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nome, email, tipo)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', new.email), new.email,
    coalesce((new.raw_user_meta_data ->> 'tipo')::integer, 0));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
