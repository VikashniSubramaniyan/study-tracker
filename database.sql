create table if not exists study_sessions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text not null,
  topic       text,
  minutes     integer not null check (minutes > 0),
  study_date  date not null default current_date,
  created_at  timestamptz not null default now()
);

create index if not exists idx_sessions_user_date on study_sessions(user_id, study_date);

-- Row-level security: each user sees only their own rows
alter table study_sessions enable row level security;

create policy "read own sessions"   on study_sessions for select using (auth.uid() = user_id);
create policy "insert own sessions" on study_sessions for insert with check (auth.uid() = user_id);
create policy "delete own sessions" on study_sessions for delete using (auth.uid() = user_id);

-- Example queries
-- select subject, sum(minutes) as total from study_sessions where user_id = auth.uid() group by subject order by total desc;
-- select study_date, sum(minutes) from study_sessions where study_date >= current_date - 6 group by study_date order by study_date;
