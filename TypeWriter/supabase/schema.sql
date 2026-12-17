-- TypeWriter: live backend on Supabase.
-- Run this in the Supabase SQL editor, then put your project URL and anon key in js/config.js.

create table if not exists rooms (
  code       text primary key,
  meet_date  date,
  created_at timestamptz not null default now()
);

create table if not exists members (
  id         text primary key,             -- the person's desk id
  room_code  text not null references rooms(code) on delete cascade,
  name       text not null,
  joined_at  timestamptz not null default now()
);

-- Every printed thing (note, sticky, journal, letter, photo strip).
-- `data` holds the whole item, including the sender/receiver location
-- snapshot (city, time zone, rounded lat/lng) taken at send/arrival time.
create table if not exists items (
  id         text primary key,
  room_code  text not null references rooms(code) on delete cascade,
  created_at timestamptz not null,
  data       jsonb not null
);
create index if not exists items_room_time on items(room_code, created_at);

-- Last known presence + location per person (city level only).
-- The live heartbeat itself goes over a Realtime broadcast channel.
create table if not exists presence (
  user_id    text primary key,
  room_code  text not null references rooms(code) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table items replica identity full;
alter publication supabase_realtime add table items;

-- PROTOTYPE ACCESS ONLY: anyone with the anon key can read/write.
-- Before real use, switch to Supabase Auth and limit each table to the two
-- members of a room.
alter table rooms    enable row level security;
alter table members  enable row level security;
alter table items    enable row level security;
alter table presence enable row level security;
create policy proto_rooms    on rooms    for all using (true) with check (true);
create policy proto_members  on members  for all using (true) with check (true);
create policy proto_items    on items    for all using (true) with check (true);
create policy proto_presence on presence for all using (true) with check (true);
