-- ===== NEW COLUMNS =====
alter table profiles
add column ign text;
update profiles
set ign = discord_username
where ign is null;
alter table profiles
alter column ign
set not null;
alter table profiles
add constraint profiles_ign_len check (
    char_length(ign) between 2 and 32
  );
alter table profiles
add column is_suspended boolean not null default false;
alter table tournaments
add column description text;
alter table tournaments
add constraint tournaments_desc_len check (
    description is null
    or char_length(description) <= 1000
  );
-- staff accounts are always verified
update profiles
set kdr_verified = true
where role in ('admin', 'superuser');
-- ===== SIGNUP TRIGGER NOW STORES IGN =====
create or replace function handle_new_user() returns trigger as $$ begin
insert into profiles (id, discord_username, skid, kdr, region, ign)
values (
    new.id,
    new.raw_user_meta_data->>'discord_username',
    new.raw_user_meta_data->>'skid',
    (new.raw_user_meta_data->>'kdr')::numeric,
    (new.raw_user_meta_data->>'region')::region_code,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'ign'), ''),
      new.raw_user_meta_data->>'discord_username'
    )
  );
return new;
end;
$$ language plpgsql security definer;
-- ===== PROFILE PROTECTION (admins can no longer touch staff) =====
create or replace function protect_profile_fields() returns trigger as $$
declare caller user_role;
begin if auth.uid() is null then return new;
end if;
-- service role / SQL editor
caller := my_role();
if caller = 'admin'
and auth.uid() <> old.id
and old.role <> 'player' then raise exception 'Admins cannot edit admin or superadmin accounts';
end if;
if new.role is distinct
from old.role then if caller <> 'superuser' then raise exception 'Only a superadmin can change roles';
end if;
if auth.uid() = old.id then raise exception 'You cannot change your own role';
end if;
if old.role = 'superuser' then raise exception 'A superadmin account cannot be demoted here';
end if;
end if;
if new.kdr is distinct
from old.kdr
  or new.skid is distinct
from old.skid
  or new.region is distinct
from old.region
  or new.kdr_verified is distinct
from old.kdr_verified then if not (
    caller = 'superuser'
    or (
      caller = 'admin'
      and auth.uid() <> old.id
      and old.role = 'player'
    )
  ) then raise exception 'You are not allowed to change this field';
end if;
end if;
if new.is_suspended is distinct
from old.is_suspended then if caller <> 'superuser' then raise exception 'Only a superadmin can suspend accounts';
end if;
if old.role = 'superuser' then raise exception 'A superadmin cannot be suspended';
end if;
end if;
return new;
end;
$$ language plpgsql;
drop policy if exists "own or admin updates" on profiles;
create policy "profile updates" on profiles for
update using (
    id = auth.uid()
    or my_role() = 'superuser'
    or (
      my_role() = 'admin'
      and role = 'player'
    )
  );
-- ===== JOIN: VERIFIED + NOT SUSPENDED ONLY =====
create or replace function join_tournament(t_id uuid) returns void as $$
declare t tournaments;
p profiles;
cnt int;
begin
select * into p
from profiles
where id = auth.uid();
if p.id is null then raise exception 'Please log in first';
end if;
if p.is_suspended then raise exception 'Your account is suspended';
end if;
if not p.kdr_verified then raise exception 'Your KDR must be verified by an admin before you can join';
end if;
select * into t
from tournaments
where id = t_id for
update;
if t.id is null then raise exception 'Tournament not found';
end if;
if t.status <> 'open' then raise exception 'Registration closed';
end if;
if t.region <> 'all'
and t.region::text <> p.region::text then raise exception 'This tournament is for another region';
end if;
select count(*) into cnt
from registrations
where tournament_id = t_id;
if cnt >= t.max_players then raise exception 'Tournament full';
end if;
insert into registrations (tournament_id, player_id)
values (t_id, p.id);
if cnt + 1 = t.max_players then
update tournaments
set status = 'full'
where id = t_id;
end if;
end;
$$ language plpgsql security definer;
-- ===== SUPERADMIN: REMOVE A PLAYER FROM ONE TOURNAMENT =====
create or replace function admin_remove_from_tournament(t_id uuid, p_id uuid) returns void as $$
declare t tournaments;
begin if my_role() <> 'superuser' then raise exception 'Only a superadmin can remove players';
end if;
select * into t
from tournaments
where id = t_id for
update;
if t.id is null then raise exception 'Tournament not found';
end if;
if t.status not in ('draft', 'open', 'full') then raise exception 'Teams are locked. Reset the teams before removing players';
end if;
delete from team_members tm using teams tt
where tm.team_id = tt.id
  and tt.tournament_id = t_id
  and tm.player_id = p_id;
delete from registrations
where tournament_id = t_id
  and player_id = p_id;
if t.status = 'full' then
update tournaments
set status = 'open'
where id = t_id;
end if;
end;
$$ language plpgsql security definer;
revoke execute on function admin_remove_from_tournament(uuid, uuid)
from public,
  anon;
grant execute on function admin_remove_from_tournament(uuid, uuid) to authenticated;
-- ===== PUBLIC VIEW: IGN + ROLE, NO SKID / DISCORD =====
drop view if exists public_players;
create view public_players as
select id,
  ign,
  kdr,
  kdr_verified,
  region,
  role
from profiles;
grant select on public_players to anon,
  authenticated;