create table if not exists workflow_v2_sessions (
  id text primary key,
  stage text not null,
  artifacts jsonb not null default '{}'::jsonb,
  validation jsonb,
  llm_mode text,
  model_selection jsonb,
  agent_model_selections jsonb,
  agent_execution_modes jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists workflow_v2_artifacts (
  session_id text not null references workflow_v2_sessions(id) on delete cascade,
  artifact_key text not null,
  artifact_type text not null,
  owner text not null,
  payload jsonb not null,
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (session_id, artifact_key)
);

create index if not exists workflow_v2_sessions_updated_at_idx
  on workflow_v2_sessions (updated_at desc);

create index if not exists workflow_v2_artifacts_type_idx
  on workflow_v2_artifacts (artifact_type);

create table if not exists workflow_v2_events (
  id text primary key,
  session_id text not null references workflow_v2_sessions(id) on delete cascade,
  timestamp timestamptz not null default timezone('utc', now()),
  stage text not null,
  agent text not null,
  level text not null,
  title text not null,
  message text not null,
  model_label text,
  execution_mode text
);

create index if not exists workflow_v2_events_session_timestamp_idx
  on workflow_v2_events (session_id, timestamp desc);

create table if not exists workflow_v2_failure_memory (
  key text primary key,
  title text not null,
  summary text not null,
  guidance text not null,
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  occurrence_count integer not null default 1,
  source_stage text not null,
  affected_agent text not null,
  last_session_id text not null
);

create index if not exists workflow_v2_failure_memory_occurrence_idx
  on workflow_v2_failure_memory (occurrence_count desc, last_seen_at desc);
