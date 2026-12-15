-- ===== TYPES =====
create type user_role as enum ('player', 'admin', 'superuser');
create type t_format as enum ('ctf', '1v1', '2v2', '3v3');
create type t_status as enum (
  'draft',
  'open',
  'full',
  'teams_locked',
  'live',
  'finished'
);
create type region_code as enum ('reg1', 'reg2');
-- reg1 = Asia/India, reg2 = EU/US
create type region_scope as enum ('reg1', 'reg2', 'all');
-- ===== TABLES =====
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  discord_username text unique not null,
  skid text unique not null,
  kdr numeric(5, 2) not null check (kdr >= 0),
  region region_code not null,
  kdr_verified boolean not null default false,
  screenshot_path text,
  role user_role not null default 'player',
  created_at timestamptz default now()
);
create table kdr_changes (
  id bigserial primary key,
  player_id uuid references profiles on delete cascade,
  old_kdr numeric(5, 2),
  new_kdr numeric(5, 2),
  changed_by uuid,
  changed_at timestamptz default now()
);
create table tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  format t_format not null,
  team_size int not null check (team_size > 0),
  max_players int not null,
  region region_scope not null default 'all',
  thumbnail_url text,
  start_time timestamptz,
  status t_status not null default 'draft',
  schedule_type text not null default 'round_robin' check (
    schedule_type in ('round_robin', 'single_elimination')
  ),
  has_third_place boolean not null default false,
  created_at timestamptz default now(),
  check (max_players % team_size = 0),
  check (max_players >= team_size * 2)
);
create table registrations (
  tournament_id uuid references tournaments on delete cascade,
  player_id uuid references profiles on delete cascade,
  joined_at timestamptz default now(),
  primary key (tournament_id, player_id)
);
create table teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references tournaments on delete cascade,
  name text not null,
  avg_kdr numeric(5, 2),
  seed int
);
create table team_members (
  team_id uuid references teams on delete cascade,
  player_id uuid references profiles on delete cascade,
  primary key (team_id, player_id)
);
create table matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references tournaments on delete cascade,
  round int not null,
  match_number int not null,
  team_a uuid references teams,
  team_b uuid references teams,
  score_a int default 0,
  score_b int default 0,
  winner uuid references teams,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed')),
  is_bye boolean not null default false,
  is_third_place boolean not null default false,
  next_match_id uuid references matches,
  next_slot text check (next_slot in ('a', 'b')),
  scheduled_at timestamptz
);
create index on matches (tournament_id, round);
-- ===== HELPERS =====
create function my_role() returns user_role as $$
select role
from profiles
where id = auth.uid() $$ language sql security definer stable;
-- create the profile row automatically on signup
create function handle_new_user() returns trigger as $$ begin
insert into profiles (id, discord_username, skid, kdr, region)
values (
    new.id,
    new.raw_user_meta_data->>'discord_username',
    new.raw_user_meta_data->>'skid',
    (new.raw_user_meta_data->>'kdr')::numeric,
    (new.raw_user_meta_data->>'region')::region_code
  );
return new;
end;
$$ language plpgsql security definer;
create trigger on_auth_user_created
after
insert on auth.users for each row execute function handle_new_user();
-- friendly duplicate check the signup form can call before signing up
create function signup_available(p_skid text, p_discord text) returns jsonb as $$
select jsonb_build_object(
    'skid_taken',
    exists (
      select 1
      from profiles
      where lower(skid) = lower(p_skid)
    ),
    'discord_taken',
    exists (
      select 1
      from profiles
      where lower(discord_username) = lower(p_discord)
    )
  ) $$ language sql security definer stable;
grant execute on function signup_available(text, text) to anon,
  authenticated;
-- lock KDR, SKID, region, verified (admins only) and role (superuser only)
create function protect_profile_fields() returns trigger as $$ begin if auth.uid() is null then return new;
end if;
-- SQL editor / server-side admin use
if new.role is distinct
from old.role
  and my_role() <> 'superuser' then raise exception 'Only a superuser can change roles';
end if;
if (
  new.kdr is distinct
  from old.kdr
    or new.skid is distinct
  from old.skid
    or new.region is distinct
  from old.region
    or new.kdr_verified is distinct
  from old.kdr_verified
)
and my_role() not in ('admin', 'superuser') then raise exception 'Only an admin can change this field';
end if;
return new;
end;
$$ language plpgsql;
create trigger protect_profile before
update on profiles for each row execute function protect_profile_fields();
-- log every KDR change
create function log_kdr_change() returns trigger as $$ begin if new.kdr is distinct
from old.kdr then
insert into kdr_changes (player_id, old_kdr, new_kdr, changed_by)
values (new.id, old.kdr, new.kdr, auth.uid());
end if;
return new;
end;
$$ language plpgsql security definer;
create trigger log_kdr
after
update on profiles for each row execute function log_kdr_change();
-- ===== JOIN / LEAVE (seat limit + region safe) =====
create function join_tournament(t_id uuid) returns void as $$
declare t tournaments;
cnt int;
p_region region_code;
begin
select * into t
from tournaments
where id = t_id for
update;
-- locks the row
if t.id is null then raise exception 'Tournament not found';
end if;
if t.status <> 'open' then raise exception 'Registration closed';
end if;
select region into p_region
from profiles
where id = auth.uid();
if t.region <> 'all'
and t.region::text <> p_region::text then raise exception 'This tournament is for another region';
end if;
select count(*) into cnt
from registrations
where tournament_id = t_id;
if cnt >= t.max_players then raise exception 'Tournament full';
end if;
insert into registrations (tournament_id, player_id)
values (t_id, auth.uid());
if cnt + 1 = t.max_players then
update tournaments
set status = 'full'
where id = t_id;
end if;
end;
$$ language plpgsql security definer;
create function leave_tournament(t_id uuid) returns void as $$
declare t tournaments;
begin
select * into t
from tournaments
where id = t_id for
update;
if t.status not in ('open', 'full') then raise exception 'Teams are locked';
end if;
delete from registrations
where tournament_id = t_id
  and player_id = auth.uid();
if t.status = 'full' then
update tournaments
set status = 'open'
where id = t_id;
end if;
end;
$$ language plpgsql security definer;
-- ===== BRACKET: auto-advance winners =====
create function advance_winner() returns trigger as $$
declare nxt matches;
begin if new.next_match_id is not null
and new.winner is distinct
from old.winner then
select * into nxt
from matches
where id = new.next_match_id;
if nxt.status = 'completed'
and not nxt.is_bye then raise exception 'Next-round match already has a result; cannot change this one';
end if;
if new.winner is not null then if new.next_slot = 'a' then
update matches
set team_a = new.winner
where id = new.next_match_id;
else
update matches
set team_b = new.winner
where id = new.next_match_id;
end if;
end if;
end if;
return new;
end;
$$ language plpgsql security definer;
create trigger on_match_winner
after
update on matches for each row execute function advance_winner();
-- ===== PUBLIC VIEW (no Discord, no screenshot) =====
create view public_players as
select id,
  skid,
  kdr,
  kdr_verified,
  region
from profiles;
-- ===== SECURITY (RLS) =====
alter table profiles enable row level security;
alter table kdr_changes enable row level security;
alter table tournaments enable row level security;
alter table registrations enable row level security;
alter table teams enable row level security;
alter table team_members enable row level security;
alter table matches enable row level security;
create policy "own or admin reads" on profiles for
select using (
    id = auth.uid()
    or my_role() in ('admin', 'superuser')
  );
create policy "own or admin updates" on profiles for
update using (
    id = auth.uid()
    or my_role() in ('admin', 'superuser')
  );
create policy "admins read kdr log" on kdr_changes for
select using (my_role() in ('admin', 'superuser'));
create policy "read tournaments" on tournaments for
select using (
    status <> 'draft'
    or my_role() in ('admin', 'superuser')
  );
create policy "superuser manages tournaments" on tournaments for all using (my_role() = 'superuser');
create policy "read registrations" on registrations for
select using (true);
create policy "read teams" on teams for
select using (true);
create policy "superuser manages teams" on teams for all using (my_role() = 'superuser');
create policy "read team members" on team_members for
select using (true);
create policy "superuser manages team members" on team_members for all using (my_role() = 'superuser');
create policy "read matches" on matches for
select using (true);
create policy "admins update matches" on matches for
update using (my_role() in ('admin', 'superuser'));
create policy "superuser manages matches" on matches for all using (my_role() = 'superuser');
-- ===== STORAGE BUCKETS =====
insert into storage.buckets (id, name, public)
values ('stats-screenshots', 'stats-screenshots', false),
  (
    'tournament-thumbnails',
    'tournament-thumbnails',
    true
  ) on conflict (id) do nothing;
create policy "upload own screenshot" on storage.objects for
insert to authenticated with check (
    bucket_id = 'stats-screenshots'
    and (storage.foldername(name)) [1] = auth.uid()::text
  );
create policy "read own or admin screenshots" on storage.objects for
select to authenticated using (
    bucket_id = 'stats-screenshots'
    and (
      (storage.foldername(name)) [1] = auth.uid()::text
      or my_role() in ('admin', 'superuser')
    )
  );
create policy "anyone views thumbnails" on storage.objects for
select using (bucket_id = 'tournament-thumbnails');
create policy "superuser manages thumbnails" on storage.objects for all to authenticated using (
  bucket_id = 'tournament-thumbnails'
  and my_role() = 'superuser'
) with check (
  bucket_id = 'tournament-thumbnails'
  and my_role() = 'superuser'
);