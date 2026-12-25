-- YangCi的通讯便利店 · core schema, security and RPCs
--
-- Design notes
--   * Messages carry only envelope metadata in public.messages.
--   * Body text and the pre-rolled loss moment live in private.message_secrets.
--   * No table is writable directly by clients; all mutations go through the
--     SECURITY DEFINER functions below. Clients only get SELECT on messages
--     (needed by Supabase Realtime) and the delivery method reference table.
--   * Status is derived from server timestamps, so delivery still resolves
--     correctly when both browsers are closed.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.delivery_methods (
  id text primary key,
  name text not null,
  speed_kmh double precision not null check (speed_kmh > 0),
  loss_rate double precision not null check (loss_rate >= 0 and loss_rate < 1),
  min_seconds integer not null default 1 check (min_seconds >= 1),
  sort_order integer not null
);

insert into public.delivery_methods (id, name, speed_kmh, loss_rate, min_seconds, sort_order) values
  ('walk',       '步行',   5,           0.001,      1, 1),
  ('pigeon',     '信鸽',   70,          0.01,       1, 2),
  ('horse',      '骑马',   20,          0.001,      1, 3),
  ('motorcycle', '摩托车', 80,          0.00000002, 1, 4),
  ('car',        '汽车',   120,         0.00000002, 1, 5),
  ('train',      '高铁',   300,         0.00000002, 1, 6),
  ('plane',      '飞机',   800,         0.00000002, 1, 7),
  ('internet',   '互联网', 720000000,   0.00000001, 3, 8);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  uid text not null unique,
  nickname text not null default '新朋友',
  gender text not null default 'secret',
  avatar_preset text not null default 'cat',
  avatar_path text,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_uid_format check (uid ~ '^[1-9][0-9]{7}$'),
  constraint profiles_nickname_length check (char_length(nickname) between 1 and 20),
  constraint profiles_gender_check check (gender in ('male', 'female', 'other', 'secret')),
  constraint profiles_avatar_preset_check check (
    avatar_preset in ('cat', 'bunny', 'bear', 'frog', 'chick', 'pigeon', 'dog', 'fox')
  ),
  constraint profiles_avatar_path_length check (avatar_path is null or char_length(avatar_path) <= 300)
);

-- City-level information only. Nobody can read this table directly.
create table private.profile_cities (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  city_code text not null,
  city_name text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'declined')),
  created_at timestamptz not null default clock_timestamp(),
  responded_at timestamptz,
  constraint friend_requests_not_self check (from_user <> to_user),
  constraint friend_requests_unique_direction unique (from_user, to_user)
);

create index friend_requests_to_user_idx on public.friend_requests (to_user, status);
create index friend_requests_from_user_idx on public.friend_requests (from_user, status);

create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_a, user_b),
  constraint friendships_order check (user_a < user_b)
);

create index friendships_user_b_idx on public.friendships (user_b);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  client_token uuid not null,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  method_id text not null references public.delivery_methods (id),
  distance_km double precision not null check (distance_km >= 0),
  same_city boolean not null default false,
  duration_seconds integer not null check (duration_seconds >= 1),
  created_at timestamptz not null default clock_timestamp(),
  deliver_at timestamptz not null,
  constraint messages_not_self check (sender_id <> recipient_id),
  constraint messages_delivery_after_creation check (deliver_at > created_at),
  constraint messages_sender_client_token_unique unique (sender_id, client_token)
);

create index messages_sender_recipient_created_idx
  on public.messages (sender_id, recipient_id, created_at desc, id desc);
create index messages_recipient_sender_created_idx
  on public.messages (recipient_id, sender_id, created_at desc, id desc);

create table private.message_secrets (
  message_id uuid primary key references public.messages (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  loss_after_seconds integer check (loss_after_seconds is null or loss_after_seconds >= 0)
);

create table private.uid_lookup_log (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  looked_up_at timestamptz not null default clock_timestamp()
);

create index uid_lookup_log_user_time_idx
  on private.uid_lookup_log (user_id, looked_up_at desc);

-- ---------------------------------------------------------------------------
-- Auth trigger: every account gets an 8 digit, non-sequential UID immediately.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidate text;
begin
  for v_attempt in 1..100 loop
    -- 10000000 .. 99999999 inclusive
    v_candidate := (10000000 + floor(random() * 90000000))::bigint::text;
    begin
      insert into public.profiles (id, uid) values (new.id, v_candidate);
      return new;
    exception when unique_violation then
      -- Extremely unlikely collision: try another random UID.
    end;
  end loop;
  raise exception 'UID_GENERATION_FAILED';
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function private.require_user_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  return v_uid;
end;
$$;

create or replace function private.normalize_uid(p_uid text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_uid, ''), '[^0-9]', '', 'g');
$$;

create or replace function private.haversine_km(
  p_lat1 double precision,
  p_lng1 double precision,
  p_lat2 double precision,
  p_lng2 double precision
)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371.0088 * asin(sqrt(least(1.0, greatest(0.0,
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2))
      * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  ))));
$$;

create or replace function private.profile_public_json(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id::text,
    'uid', p.uid,
    'nickname', p.nickname,
    'gender', p.gender,
    'avatarPreset', p.avatar_preset,
    'avatarPath', p.avatar_path
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

-- Returns the agreed approximate city-centre distance. Same-city pairs use the
-- explicit 10 km placeholder. Raises CITY_REQUIRED if either side has no city.
create or replace function private.delivery_distance(p_user_a uuid, p_user_b uuid)
returns table (distance_km double precision, same_city boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_a record;
  v_b record;
begin
  select c.city_code, c.lat, c.lng into v_a
  from private.profile_cities c where c.user_id = p_user_a;
  if not found then raise exception 'CITY_REQUIRED'; end if;

  select c.city_code, c.lat, c.lng into v_b
  from private.profile_cities c where c.user_id = p_user_b;
  if not found then raise exception 'CITY_REQUIRED'; end if;

  if v_a.city_code = v_b.city_code then
    return query select 10::double precision, true;
  else
    return query select
      round(private.haversine_km(v_a.lat, v_a.lng, v_b.lat, v_b.lng)::numeric, 3)::double precision,
      false;
  end if;
end;
$$;

create or replace function private.calc_duration(p_distance_km double precision, p_method_id text)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(m.min_seconds, ceiling(p_distance_km / m.speed_kmh * 3600.0)::integer)
  from public.delivery_methods m
  where m.id = p_method_id;
$$;

create or replace function private.message_to_json(
  p_message_id uuid,
  p_viewer uuid,
  p_now timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sender uuid;
  v_recipient uuid;
  v_method text;
  v_distance double precision;
  v_same boolean;
  v_duration integer;
  v_created timestamptz;
  v_deliver timestamptz;
  v_body text;
  v_loss integer;
  v_status text;
  v_body_out text;
  v_resolved timestamptz;
begin
  select m.sender_id, m.recipient_id, m.method_id, m.distance_km, m.same_city,
         m.duration_seconds, m.created_at, m.deliver_at, s.body, s.loss_after_seconds
    into v_sender, v_recipient, v_method, v_distance, v_same,
         v_duration, v_created, v_deliver, v_body, v_loss
  from public.messages m
  join private.message_secrets s on s.message_id = m.id
  where m.id = p_message_id
    and (m.sender_id = p_viewer or m.recipient_id = p_viewer);

  if not found then return null; end if;

  if v_loss is not null and p_now >= v_created + make_interval(secs => v_loss) then
    v_status := 'lost';
    v_resolved := v_created + make_interval(secs => v_loss);
  elsif p_now >= v_deliver then
    v_status := 'delivered';
    v_resolved := v_deliver;
  else
    v_status := 'transit';
    v_resolved := null;
  end if;

  -- Senders always know what they wrote. Recipients only unlock delivered text.
  if v_sender = p_viewer or v_status = 'delivered' then
    v_body_out := v_body;
  else
    v_body_out := null;
  end if;

  return jsonb_build_object(
    'id', p_message_id::text,
    'senderId', v_sender::text,
    'recipientId', v_recipient::text,
    'methodId', v_method,
    'distanceKm', v_distance,
    'sameCity', v_same,
    'durationSeconds', v_duration,
    'createdAt', v_created,
    'deliverAt', v_deliver,
    'status', v_status,
    'body', v_body_out,
    'resolvedAt', v_resolved
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile RPCs
-- ---------------------------------------------------------------------------

create or replace function public.get_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.profile_public_json(p.id) || jsonb_build_object(
    'cityCode', c.city_code,
    'cityName', c.city_name,
    'onboardedAt', p.onboarded_at,
    'createdAt', p.created_at
  )
  from public.profiles p
  left join private.profile_cities c on c.user_id = p.id
  where p.id = private.require_user_id();
$$;

create or replace function public.get_server_time()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select clock_timestamp();
$$;

create or replace function public.save_profile(
  p_nickname text,
  p_gender text,
  p_avatar_preset text,
  p_avatar_path text,
  p_city_code text,
  p_city_name text,
  p_city_lat double precision,
  p_city_lng double precision
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_nickname text := btrim(coalesce(p_nickname, ''));
  v_avatar_path text := nullif(btrim(coalesce(p_avatar_path, '')), '');
begin
  if char_length(v_nickname) < 1 or char_length(v_nickname) > 20 then
    raise exception 'INVALID_NICKNAME';
  end if;
  if p_gender is null or p_gender not in ('male', 'female', 'other', 'secret') then
    raise exception 'INVALID_GENDER';
  end if;
  if p_avatar_preset is null or p_avatar_preset not in
       ('cat', 'bunny', 'bear', 'frog', 'chick', 'pigeon', 'dog', 'fox') then
    raise exception 'INVALID_AVATAR';
  end if;
  if v_avatar_path is not null
     and (left(v_avatar_path, char_length(v_me::text) + 1) <> v_me::text || '/'
          or char_length(v_avatar_path) > 300) then
    raise exception 'INVALID_AVATAR';
  end if;
  if p_city_code is null or p_city_code !~ '^[0-9]{6}$' then
    raise exception 'INVALID_CITY';
  end if;
  if p_city_name is null or char_length(btrim(p_city_name)) < 1
     or char_length(p_city_name) > 30 then
    raise exception 'INVALID_CITY';
  end if;
  if p_city_lat is null or p_city_lat < -90 or p_city_lat > 90
     or p_city_lng is null or p_city_lng < -180 or p_city_lng > 180 then
    raise exception 'INVALID_CITY';
  end if;

  update public.profiles
     set nickname = v_nickname,
         gender = p_gender,
         avatar_preset = p_avatar_preset,
         avatar_path = v_avatar_path,
         onboarded_at = coalesce(onboarded_at, clock_timestamp()),
         updated_at = clock_timestamp()
   where id = v_me;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  insert into private.profile_cities (user_id, city_code, city_name, lat, lng, updated_at)
  values (v_me, p_city_code, btrim(p_city_name), p_city_lat, p_city_lng, clock_timestamp())
  on conflict (user_id) do update
    set city_code = excluded.city_code,
        city_name = excluded.city_name,
        lat = excluded.lat,
        lng = excluded.lng,
        updated_at = excluded.updated_at;

  return public.get_me();
end;
$$;

-- ---------------------------------------------------------------------------
-- UID lookup and friend RPCs
-- ---------------------------------------------------------------------------

create or replace function public.find_user_by_uid(p_uid text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_uid text := private.normalize_uid(p_uid);
  v_now timestamptz := clock_timestamp();
  v_recent integer;
  v_target public.profiles%rowtype;
  v_relation text := 'none';
  v_request uuid := null;
begin
  if v_uid !~ '^[1-9][0-9]{7}$' then raise exception 'INVALID_UID'; end if;

  -- Politeness throttle: at most 30 exact UID lookups per user per minute.
  delete from private.uid_lookup_log where looked_up_at < v_now - interval '1 hour';
  select count(*) into v_recent
    from private.uid_lookup_log
   where user_id = v_me and looked_up_at > v_now - interval '1 minute';
  if v_recent >= 30 then raise exception 'RATE_LIMITED'; end if;
  insert into private.uid_lookup_log (user_id, looked_up_at) values (v_me, v_now);

  select * into v_target from public.profiles p where p.uid = v_uid;
  if not found then return null; end if;

  if v_target.id = v_me then
    v_relation := 'self';
  elsif exists (
    select 1 from public.friendships f
    where (f.user_a = v_me and f.user_b = v_target.id)
       or (f.user_a = v_target.id and f.user_b = v_me)
  ) then
    v_relation := 'friends';
  elsif exists (
    select 1 from public.friend_requests r
    where r.from_user = v_me and r.to_user = v_target.id and r.status = 'pending'
  ) then
    v_relation := 'outgoing';
    select r.id into v_request from public.friend_requests r
     where r.from_user = v_me and r.to_user = v_target.id and r.status = 'pending';
  elsif exists (
    select 1 from public.friend_requests r
    where r.from_user = v_target.id and r.to_user = v_me and r.status = 'pending'
  ) then
    v_relation := 'incoming';
    select r.id into v_request from public.friend_requests r
     where r.from_user = v_target.id and r.to_user = v_me and r.status = 'pending';
  end if;

  return private.profile_public_json(v_target.id) || jsonb_build_object(
    'relation', v_relation,
    'requestId', v_request
  );
end;
$$;

create or replace function public.send_friend_request(p_target_uid text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_uid text := private.normalize_uid(p_target_uid);
  v_target uuid;
  v_request uuid;
  v_incoming uuid;
begin
  if v_uid !~ '^[1-9][0-9]{7}$' then raise exception 'INVALID_UID'; end if;
  select p.id into v_target from public.profiles p where p.uid = v_uid;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_me then raise exception 'CANNOT_ADD_SELF'; end if;
  if exists (
    select 1 from public.friendships f
    where (f.user_a = v_me and f.user_b = v_target)
       or (f.user_a = v_target and f.user_b = v_me)
  ) then
    raise exception 'ALREADY_FRIENDS';
  end if;
  if exists (
    select 1 from public.friend_requests r
    where r.from_user = v_me and r.to_user = v_target and r.status = 'pending'
  ) then
    raise exception 'REQUEST_ALREADY_SENT';
  end if;

  -- If they already asked us, a mutual "add" simply accepts their request.
  select r.id into v_incoming
    from public.friend_requests r
   where r.from_user = v_target and r.to_user = v_me and r.status = 'pending';
  if v_incoming is not null then
    insert into public.friendships (user_a, user_b)
    values (least(v_me, v_target), greatest(v_me, v_target))
    on conflict do nothing;
    delete from public.friend_requests where id = v_incoming;
    return jsonb_build_object('status', 'friends', 'requestId', null);
  end if;

  insert into public.friend_requests (from_user, to_user, status, created_at, responded_at)
  values (v_me, v_target, 'pending', clock_timestamp(), null)
  on conflict (from_user, to_user) do update
    set status = 'pending', created_at = clock_timestamp(), responded_at = null
  returning id into v_request;

  return jsonb_build_object('status', 'pending', 'requestId', v_request);
end;
$$;

create or replace function public.respond_friend_request(p_request_id uuid, p_accept boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_request public.friend_requests%rowtype;
begin
  if p_accept is null then raise exception 'INVALID_REQUEST'; end if;
  select * into v_request from public.friend_requests r
   where r.id = p_request_id for update;
  if not found or v_request.to_user <> v_me then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_request.status <> 'pending' then raise exception 'REQUEST_NOT_PENDING'; end if;

  if p_accept then
    insert into public.friendships (user_a, user_b)
    values (least(v_request.from_user, v_me), greatest(v_request.from_user, v_me))
    on conflict do nothing;
    delete from public.friend_requests where id = p_request_id;
    return jsonb_build_object('status', 'accepted', 'otherId', v_request.from_user::text);
  end if;

  update public.friend_requests
     set status = 'declined', responded_at = clock_timestamp()
   where id = p_request_id;
  return jsonb_build_object('status', 'declined', 'otherId', v_request.from_user::text);
end;
$$;

create or replace function public.cancel_friend_request(p_request_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
begin
  delete from public.friend_requests r
   where r.id = p_request_id and r.from_user = v_me and r.status = 'pending';
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  return jsonb_build_object('status', 'cancelled');
end;
$$;

create or replace function public.remove_friend(p_friend_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
begin
  delete from public.friendships f
   where (f.user_a = v_me and f.user_b = p_friend_id)
      or (f.user_a = p_friend_id and f.user_b = v_me);
  if not found then raise exception 'NOT_FRIENDS'; end if;
  return jsonb_build_object('status', 'removed');
end;
$$;

create or replace function public.get_friend_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_now timestamptz := clock_timestamp();
  v_friends jsonb;
  v_incoming jsonb;
  v_outgoing jsonb;
begin
  select coalesce(jsonb_agg(
    private.profile_public_json(p.id) || jsonb_build_object(
      'friendsSince', f.created_at,
      'lastMessage', case when lm.id is null then null else jsonb_build_object(
        'id', lm.id::text,
        'methodId', lm.method_id,
        'status', case
          when lm.loss_after_seconds is not null
               and v_now >= lm.created_at + make_interval(secs => lm.loss_after_seconds) then 'lost'
          when v_now >= lm.deliver_at then 'delivered'
          else 'transit'
        end,
        'createdAt', lm.created_at,
        'preview', case
          when lm.loss_after_seconds is not null
               and v_now >= lm.created_at + make_interval(secs => lm.loss_after_seconds) then
            case when lm.sender_id = v_me then '你寄出的信在路上丢失了' else '有一封信在路上丢失了' end
          when v_now >= lm.deliver_at then
            left(regexp_replace(lm.body, '[[:space:]]+', ' ', 'g'), 32)
          when lm.sender_id = v_me then '正在路上…'
          else '有一封' || dm.name || '信件正在路上…'
        end
      ) end
    )
    order by coalesce(lm.created_at, f.created_at) desc, p.uid
  ), '[]'::jsonb) into v_friends
  from public.friendships f
  join public.profiles p
    on p.id = case when f.user_a = v_me then f.user_b else f.user_a end
  left join lateral (
    select m.id, m.method_id, m.sender_id, m.created_at, m.deliver_at,
           s.body, s.loss_after_seconds
    from public.messages m
    join private.message_secrets s on s.message_id = m.id
    where (m.sender_id = v_me and m.recipient_id = p.id)
       or (m.sender_id = p.id and m.recipient_id = v_me)
    order by m.created_at desc, m.id desc
    limit 1
  ) lm on true
  left join public.delivery_methods dm on dm.id = lm.method_id
  where f.user_a = v_me or f.user_b = v_me;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id::text,
      'direction', 'incoming',
      'other', private.profile_public_json(p.id),
      'createdAt', r.created_at
    ) order by r.created_at desc, r.id
  ), '[]'::jsonb) into v_incoming
  from public.friend_requests r
  join public.profiles p on p.id = r.from_user
  where r.to_user = v_me and r.status = 'pending';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id::text,
      'direction', 'outgoing',
      'other', private.profile_public_json(p.id),
      'createdAt', r.created_at
    ) order by r.created_at desc, r.id
  ), '[]'::jsonb) into v_outgoing
  from public.friend_requests r
  join public.profiles p on p.id = r.to_user
  where r.from_user = v_me and r.status = 'pending';

  return jsonb_build_object(
    'friends', v_friends,
    'incomingRequests', v_incoming,
    'outgoingRequests', v_outgoing
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Message RPCs
-- ---------------------------------------------------------------------------

create or replace function public.get_conversation(
  p_friend_id uuid,
  p_before timestamptz default null,
  p_limit integer default 40
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_now timestamptz := clock_timestamp();
  v_limit integer := least(greatest(coalesce(p_limit, 40), 1), 100);
  v_count integer;
  v_oldest timestamptz;
  v_messages jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_distance double precision;
  v_same boolean;
  v_friend jsonb;
begin
  if not exists (
    select 1 from public.friendships f
    where (f.user_a = v_me and f.user_b = p_friend_id)
       or (f.user_a = p_friend_id and f.user_b = v_me)
  ) then
    raise exception 'NOT_FRIENDS';
  end if;

  select distance_km, same_city into v_distance, v_same
    from private.delivery_distance(v_me, p_friend_id);
  v_friend := private.profile_public_json(p_friend_id);

  select count(*), min(q.created_at) into v_count, v_oldest
  from (
    select m.created_at
    from public.messages m
    where ((m.sender_id = v_me and m.recipient_id = p_friend_id)
        or (m.sender_id = p_friend_id and m.recipient_id = v_me))
      and (p_before is null or m.created_at < p_before)
    order by m.created_at desc, m.id desc
    limit v_limit
  ) q;

  if v_count > 0 then
    select coalesce(jsonb_agg(private.message_to_json(q.id, v_me, v_now) order by q.created_at, q.id), '[]'::jsonb)
      into v_messages
    from (
      select m.id, m.created_at
      from public.messages m
      where ((m.sender_id = v_me and m.recipient_id = p_friend_id)
          or (m.sender_id = p_friend_id and m.recipient_id = v_me))
        and (p_before is null or m.created_at < p_before)
      order by m.created_at desc, m.id desc
      limit v_limit
    ) q;

    select exists (
      select 1 from public.messages m
      where ((m.sender_id = v_me and m.recipient_id = p_friend_id)
          or (m.sender_id = p_friend_id and m.recipient_id = v_me))
        and m.created_at < v_oldest
    ) into v_has_more;
  end if;

  return jsonb_build_object(
    'friend', v_friend,
    'distanceKm', v_distance,
    'sameCity', v_same,
    'messages', v_messages,
    'hasMore', v_has_more
  );
end;
$$;

create or replace function public.send_message(
  p_recipient_id uuid,
  p_body text,
  p_method_id text,
  p_client_token uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_body text := btrim(coalesce(p_body, ''));
  v_now timestamptz := clock_timestamp();
  v_existing uuid;
  v_method public.delivery_methods%rowtype;
  v_distance double precision;
  v_same boolean;
  v_duration integer;
  v_lost boolean;
  v_loss_seconds integer := null;
  v_id uuid;
  v_created timestamptz;
  v_deliver timestamptz;
begin
  if p_client_token is null then raise exception 'INVALID_CLIENT_TOKEN'; end if;
  if p_recipient_id is null or p_recipient_id = v_me then raise exception 'INVALID_RECIPIENT'; end if;
  if char_length(v_body) < 1 then raise exception 'MESSAGE_EMPTY'; end if;
  if char_length(v_body) > 1000 then raise exception 'MESSAGE_TOO_LONG'; end if;
  if not exists (
    select 1 from public.friendships f
    where (f.user_a = v_me and f.user_b = p_recipient_id)
       or (f.user_a = p_recipient_id and f.user_b = v_me)
  ) then
    raise exception 'NOT_FRIENDS';
  end if;

  -- Idempotent retries: the same send attempt returns the same message.
  select m.id into v_existing from public.messages m
   where m.sender_id = v_me and m.client_token = p_client_token;
  if v_existing is not null then
    return private.message_to_json(v_existing, v_me, v_now);
  end if;

  select * into v_method from public.delivery_methods m where m.id = p_method_id;
  if not found then raise exception 'INVALID_METHOD'; end if;

  select distance_km, same_city into v_distance, v_same
    from private.delivery_distance(v_me, p_recipient_id);
  v_distance := round(v_distance::numeric, 3)::double precision;
  v_duration := private.calc_duration(v_distance, p_method_id);
  if v_duration is null or v_duration < 1 then raise exception 'INVALID_METHOD'; end if;

  -- Secure enough for server-side suspense: random() is evaluated in the
  -- backend and its result is never sent to the browser before it happens.
  v_lost := random() < v_method.loss_rate;
  if v_lost then
    v_loss_seconds := floor(random() * v_duration)::integer; -- 0 .. duration-1
  end if;
  v_created := clock_timestamp();
  v_deliver := v_created + make_interval(secs => v_duration);

  begin
    insert into public.messages (
      id, client_token, sender_id, recipient_id, method_id, distance_km,
      same_city, duration_seconds, created_at, deliver_at
    ) values (
      gen_random_uuid(), p_client_token, v_me, p_recipient_id, p_method_id,
      v_distance, v_same, v_duration, v_created, v_deliver
    )
    returning id into v_id;
  exception when unique_violation then
    select m.id into v_existing from public.messages m
     where m.sender_id = v_me and m.client_token = p_client_token;
    if v_existing is null then raise; end if;
    return private.message_to_json(v_existing, v_me, v_now);
  end;

  insert into private.message_secrets (message_id, body, loss_after_seconds)
  values (v_id, v_body, v_loss_seconds);

  return private.message_to_json(v_id, v_me, clock_timestamp());
end;
$$;

create or replace function public.get_message_states(p_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.require_user_id();
  v_now timestamptz := clock_timestamp();
  v_result jsonb;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return '[]'::jsonb; end if;
  if cardinality(p_ids) > 200 then raise exception 'INVALID_REQUEST'; end if;

  select coalesce(jsonb_agg(private.message_to_json(x.id, v_me, v_now)), '[]'::jsonb)
    into v_result
  from (
    select distinct i.id
    from unnest(p_ids) as i(id)
    join public.messages m on m.id = i.id
    where m.sender_id = v_me or m.recipient_id = v_me
  ) x;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security and privileges
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.messages enable row level security;
alter table public.delivery_methods enable row level security;
alter table private.profile_cities enable row level security;
alter table private.message_secrets enable row level security;
alter table private.uid_lookup_log enable row level security;

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.friend_requests from public, anon, authenticated;
revoke all on table public.friendships from public, anon, authenticated;
revoke all on table public.messages from public, anon, authenticated;
revoke all on table public.delivery_methods from public, anon, authenticated;
revoke all on table private.profile_cities from public, anon, authenticated;
revoke all on table private.message_secrets from public, anon, authenticated;
revoke all on table private.uid_lookup_log from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

grant select on table public.delivery_methods to authenticated;
grant select on table public.messages to authenticated;

create policy delivery_methods_read_authenticated
  on public.delivery_methods for select to authenticated using (true);

create policy messages_read_participants
  on public.messages for select to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);

-- Revoke the implicit PUBLIC execute privilege from every function, then
-- expose only the business RPCs to signed-in users.
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.get_me() from public, anon, authenticated;
grant execute on function public.get_me() to authenticated;

revoke execute on function public.get_server_time() from public, anon, authenticated;
grant execute on function public.get_server_time() to authenticated;

revoke execute on function public.save_profile(text, text, text, text, text, text, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.save_profile(text, text, text, text, text, text, double precision, double precision)
  to authenticated;

revoke execute on function public.find_user_by_uid(text) from public, anon, authenticated;
grant execute on function public.find_user_by_uid(text) to authenticated;

revoke execute on function public.send_friend_request(text) from public, anon, authenticated;
grant execute on function public.send_friend_request(text) to authenticated;

revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

revoke execute on function public.cancel_friend_request(uuid) from public, anon, authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;

revoke execute on function public.remove_friend(uuid) from public, anon, authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;

revoke execute on function public.get_friend_overview() from public, anon, authenticated;
grant execute on function public.get_friend_overview() to authenticated;

revoke execute on function public.get_conversation(uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.get_conversation(uuid, timestamptz, integer) to authenticated;

revoke execute on function public.send_message(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.send_message(uuid, text, text, uuid) to authenticated;

revoke execute on function public.get_message_states(uuid[]) from public, anon, authenticated;
grant execute on function public.get_message_states(uuid[]) to authenticated;
