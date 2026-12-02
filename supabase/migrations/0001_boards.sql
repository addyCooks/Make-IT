-- Make IT, Phase 8: accounts, saved boards and roles.
--
-- Who may do what is decided HERE, by row level security, and not only in the app: a browser that
-- talks to the database directly gets exactly the same answers as the app does.
--
--   owner   renames and deletes the board, invites people, changes roles, removes people
--   editor  draws on the board (enforced by the sync server, see server/) and sets its thumbnail
--   viewer  looks and moves around, nothing else
--
-- The saved drawing itself (boards.state) is never readable or writable by a browser: only the sync
-- server (it uses the service role, which bypasses row level security) reads and writes it, and it
-- does so only for people who are members of the board.

-- ---------------------------------------------------------------- profiles

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- every new account gets a profile, from what the login provider (GitHub, Google) told us
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'user_name',
      nullif(split_part(coalesce(new.email, ''), '@', 1), '')
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- boards

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Untitled board' check (char_length(name) between 1 and 100),
  -- a small picture of the board for the dashboard, as a data address
  thumbnail text check (
    thumbnail is null or (char_length(thumbnail) <= 200000 and thumbnail like 'data:image/%')
  ),
  -- the Yjs document, written by the sync server as base64 (never by a browser)
  state text,
  created_at timestamptz not null default now(),
  -- when the drawing was last changed (set by the sync server when it saves)
  updated_at timestamptz not null default now()
);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

-- a board has exactly one owner
create unique index board_members_one_owner on public.board_members (board_id) where role = 'owner';
create index board_members_by_user on public.board_members (user_id);

create table public.board_invites (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')),
  -- only a fingerprint (sha-256) of the secret is stored, so reading this table does not give anybody a way in
  token_hash text not null unique,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0,
  revoked boolean not null default false
);

create index board_invites_by_board on public.board_invites (board_id);

-- whoever creates a board is its owner
create function public.add_owner_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.board_members (board_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;

create trigger on_board_created
  after insert on public.boards
  for each row execute function public.add_owner_membership();

-- ---------------------------------------------------------------- helpers

-- The signed-in person's role on a board, or null. It looks past row level security (security
-- definer), which also keeps the rules below from asking themselves in a circle.
create function public.board_role(p_board uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.board_members m
  where m.board_id = p_board and m.user_id = (select auth.uid())
$$;

-- Joins a board with an invite link. The secret in the link is checked against its fingerprint.
-- Somebody who is already in keeps the role they have, unless the link gives a better one
-- (viewer -> editor); nobody is ever lowered and the owner stays the owner.
create function public.accept_invite(p_token text) returns table (board_id uuid, role text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_invite public.board_invites%rowtype;
  v_existing text;
begin
  if v_user is null then
    raise exception 'You need to sign in first' using errcode = '28000';
  end if;
  if p_token is null or p_token = '' then
    raise exception 'This invite link is not valid' using errcode = 'P0001';
  end if;

  select * into v_invite from public.board_invites i
  where i.token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
  for update;

  if not found or v_invite.revoked or v_invite.expires_at <= now() then
    raise exception 'This invite link is not valid any more' using errcode = 'P0001';
  end if;

  select m.role into v_existing from public.board_members m
  where m.board_id = v_invite.board_id and m.user_id = v_user;

  if v_existing is null or (v_existing = 'viewer' and v_invite.role = 'editor') then
    if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
      raise exception 'This invite link has been used as often as allowed' using errcode = 'P0001';
    end if;
    if v_existing is null then
      insert into public.board_members (board_id, user_id, role)
      values (v_invite.board_id, v_user, v_invite.role);
    else
      update public.board_members m set role = v_invite.role
      where m.board_id = v_invite.board_id and m.user_id = v_user;
    end if;
    update public.board_invites i set uses = i.uses + 1 where i.id = v_invite.id;
    v_existing := v_invite.role;
  end if;

  board_id := v_invite.board_id;
  role := v_existing;
  return next;
end $$;

-- Owners and editors set the picture the dashboard shows.
create function public.set_board_thumbnail(p_board uuid, p_thumbnail text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.board_role(p_board), '') not in ('owner', 'editor') then
    raise exception 'You may not change this board' using errcode = '42501';
  end if;
  update public.boards set thumbnail = p_thumbnail where id = p_board;
end $$;

-- ---------------------------------------------------------------- permissions
-- Start from nothing, then give exactly what is needed, column by column where it matters.

revoke all on public.profiles, public.boards, public.board_members, public.board_invites
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

-- not `state`: the saved drawing is for the sync server only
grant select (id, owner_id, name, thumbnail, created_at, updated_at) on public.boards to authenticated;
grant insert (owner_id, name) on public.boards to authenticated;
grant update (name) on public.boards to authenticated;
grant delete on public.boards to authenticated;

-- people are added by invites only (accept_invite), never by a direct insert
grant select, delete on public.board_members to authenticated;
grant update (role) on public.board_members to authenticated;

grant select, delete on public.board_invites to authenticated;
grant insert (board_id, role, token_hash, max_uses, expires_at) on public.board_invites to authenticated;
grant update (revoked) on public.board_invites to authenticated;

revoke all on function public.board_role(uuid), public.accept_invite(text),
  public.set_board_thumbnail(uuid, text) from public, anon;
grant execute on function public.board_role(uuid), public.accept_invite(text),
  public.set_board_thumbnail(uuid, text) to authenticated;

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.board_invites enable row level security;

-- yourself, and the people you share a board with
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.board_members mine
      join public.board_members theirs on theirs.board_id = mine.board_id
      where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- (the owner is always allowed to see their own new board: the membership row is added a moment later)
create policy boards_select on public.boards for select to authenticated
  using (owner_id = (select auth.uid()) or public.board_role(id) is not null);
create policy boards_insert on public.boards for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy boards_update on public.boards for update to authenticated
  using (public.board_role(id) = 'owner') with check (public.board_role(id) = 'owner');
create policy boards_delete on public.boards for delete to authenticated
  using (public.board_role(id) = 'owner');

create policy members_select on public.board_members for select to authenticated
  using (public.board_role(board_id) is not null);
-- the owner switches others between editor and viewer; nobody becomes an owner and the owner can not be changed
create policy members_update on public.board_members for update to authenticated
  using (public.board_role(board_id) = 'owner' and user_id <> (select auth.uid()))
  with check (role in ('editor', 'viewer'));
-- the owner removes others; anybody except the owner can leave
create policy members_delete on public.board_members for delete to authenticated
  using (
    (public.board_role(board_id) = 'owner' and user_id <> (select auth.uid()))
    or (user_id = (select auth.uid()) and role <> 'owner')
  );

create policy invites_all on public.board_invites for all to authenticated
  using (public.board_role(board_id) = 'owner')
  with check (public.board_role(board_id) = 'owner' and created_by = (select auth.uid()));
