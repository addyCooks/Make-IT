-- Make IT, Phase 11: saved practice interviews.
--
-- A person's finished interviews (the topic, the chat, the scores and feedback, and optionally a copy of the board)
-- belong to that person alone. Row level security decides it here, so a browser that talks to the database directly
-- gets exactly the same answers as the app does:
--
--   see      only your own interviews
--   add      only for yourself
--   delete   only your own
--   edit     nobody (a past interview is a record, not a draft)

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic text not null check (char_length(topic) between 3 and 120),
  -- how long the interview was meant to be
  minutes integer not null check (minutes between 1 and 180),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  -- the average of the four scores
  overall numeric(3, 1) not null check (overall between 0 and 10),
  -- { scores: { scalability, reliability, dataDesign, communication }, strengths: [...], improvements: [...], summary }
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  -- [ { role: 'interviewer' | 'candidate', text, at } ]
  chat jsonb not null default '[]'::jsonb check (jsonb_typeof(chat) = 'array'),
  -- the board as the AI saw it (words, not a picture)
  board_text text not null default '' check (char_length(board_text) <= 20000),
  -- a copy of the board as a .makeit file's text, so it can be opened again; optional
  scene text check (scene is null or char_length(scene) <= 1000000),
  created_at timestamptz not null default now(),
  check (ended_at >= started_at)
);

create index interviews_by_user on public.interviews (user_id, created_at desc);

-- what a browser may do, at all (column by column where it matters)
revoke all on public.interviews from anon, authenticated;
grant select, delete on public.interviews to authenticated;
grant insert (user_id, topic, minutes, started_at, ended_at, overall, result, chat, board_text, scene)
  on public.interviews to authenticated;

alter table public.interviews enable row level security;

create policy interviews_select on public.interviews for select to authenticated
  using (user_id = (select auth.uid()));
create policy interviews_insert on public.interviews for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy interviews_delete on public.interviews for delete to authenticated
  using (user_id = (select auth.uid()));
