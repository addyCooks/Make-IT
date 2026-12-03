-- Make IT, Phase 20: limits for the connector's login.
--
-- When somebody adds Make IT as a connector in Claude (or a coding agent), they sign in through Supabase's OAuth server and
-- the app gets a login that is an ordinary login of that person plus one extra claim, client_id (the app they allowed).
-- Supabase's scopes do not limit what such a login may do in the database, so these rules do. The consent page promises
-- that the app can see the person's boards, read them, make new ones and change them (the drawing itself goes through the
-- sync server, which checks the role); it can NOT delete boards, rename them, invite people, change who is on a board, or
-- touch the person's profile or saved practice interviews. That promise is kept here, in the database, so it holds
-- whatever the app (or somebody who got hold of its login) asks for.
--
-- The rules are RESTRICTIVE policies: they are added to the existing ones, never replace them, so a website login (no
-- client_id) is exactly as before, and the connector's login only ever gets less than the person has. The sync server uses
-- the service role, which these rules do not apply to.
--
-- Not covered: the two functions accept_invite and set_board_thumbnail, which an app login could still call. Joining a board
-- needs an invite secret that the app would not have, and a thumbnail is only a small picture.

-- Is this login the website's own (true), or one that was given to an app (false)? The sign of an app login is the claim.
create function public.is_website_login() returns boolean
  language sql stable
  as $$ select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id') $$;

revoke all on function public.is_website_login() from public;
grant execute on function public.is_website_login() to authenticated;

-- boards: an app may see and make boards, not rename or delete them
create policy connector_boards_update on public.boards as restrictive
  for update to authenticated
  using ((select public.is_website_login()))
  with check ((select public.is_website_login()));
create policy connector_boards_delete on public.boards as restrictive
  for delete to authenticated
  using ((select public.is_website_login()));

-- who is on a board: an app may see it, not change it
create policy connector_members_update on public.board_members as restrictive
  for update to authenticated
  using ((select public.is_website_login()))
  with check ((select public.is_website_login()));
create policy connector_members_delete on public.board_members as restrictive
  for delete to authenticated
  using ((select public.is_website_login()));

-- invite links: an app may not see, make or switch off any
create policy connector_invites_none on public.board_invites as restrictive
  for all to authenticated
  using ((select public.is_website_login()))
  with check ((select public.is_website_login()));

-- the person's profile: an app may read names (a board shows who is on it), not change anything
create policy connector_profiles_update on public.profiles as restrictive
  for update to authenticated
  using ((select public.is_website_login()))
  with check ((select public.is_website_login()));

-- saved practice interviews are the person's own business, not the connector's
create policy connector_interviews_none on public.interviews as restrictive
  for all to authenticated
  using ((select public.is_website_login()))
  with check ((select public.is_website_login()));
