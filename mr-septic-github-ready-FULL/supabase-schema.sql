create extension if not exists "uuid-ossp";

create table if not exists customers (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade,
  permit_number text,
  name text not null,
  address text not null,
  city text,
  zip text,
  phone text,
  email text,
  system_type text,
  service_expiration text not null,
  active boolean default true,
  deleted_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists inspections (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid references customers(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  due_type text not null,
  due_date date not null,
  completed_date date not null,
  notes text,
  photo_count integer default 0,
  created_at timestamptz default now()
);

create table if not exists inspection_photos (
  id uuid primary key default uuid_generate_v4(),
  inspection_id uuid references inspections(id) on delete cascade,
  customer_id uuid references customers(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  storage_path text not null,
  created_at timestamptz default now()
);

alter table customers enable row level security;
alter table inspections enable row level security;
alter table inspection_photos enable row level security;

drop policy if exists "own customers" on customers;
create policy "own customers" on customers for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "own inspections" on inspections;
create policy "own inspections" on inspections for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "own photos" on inspection_photos;
create policy "own photos" on inspection_photos for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('inspection-photos', 'inspection-photos', false)
on conflict (id) do nothing;

drop policy if exists "upload own inspection photos" on storage.objects;
create policy "upload own inspection photos" on storage.objects for insert
with check (bucket_id = 'inspection-photos' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "view own inspection photos" on storage.objects;
create policy "view own inspection photos" on storage.objects for select
using (bucket_id = 'inspection-photos' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "delete own inspection photos" on storage.objects;
create policy "delete own inspection photos" on storage.objects for delete
using (bucket_id = 'inspection-photos' and auth.uid()::text = (storage.foldername(name))[1]);