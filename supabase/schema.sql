-- PARTNER CAPITAL starter schema (Supabase / PostgreSQL)
create extension if not exists pgcrypto;
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('admin','investor')),
  created_at timestamptz not null default now()
);
create table if not exists public.investors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id),
  full_name text not null,
  nik text,
  address text,
  contact text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_type text not null check(account_type in ('cash','bank','other')),
  opening_balance numeric(18,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_date date not null,
  transaction_type text not null check(transaction_type in ('purchase','expense','sale','capital_in','capital_out','profit_distribution')),
  description text not null,
  amount numeric(18,2) not null check(amount >= 0),
  cash_account_id uuid references public.cash_accounts(id),
  investor_id uuid references public.investors(id),
  batch_code text,
  quantity numeric(14,2),
  unit text,
  counterparty text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.agreements (
  id uuid primary key default gen_random_uuid(),
  agreement_number text,
  investor_id uuid not null references public.investors(id),
  manager_name text not null,
  manager_nik text,
  manager_address text,
  investor_nik text,
  investor_address text,
  capital_amount numeric(18,2) not null check(capital_amount > 0),
  profit_investor_pct numeric(5,2) not null default 60 check(profit_investor_pct between 0 and 100),
  profit_manager_pct numeric(5,2) not null default 40 check(profit_manager_pct between 0 and 100),
  start_date date,
  duration text,
  signing_place text,
  court_name text,
  status text not null default 'draft' check(status in ('draft','active','ended')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check(profit_investor_pct + profit_manager_pct = 100)
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  table_name text not null,
  record_id uuid,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.investors enable row level security;
alter table public.cash_accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.agreements enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.current_user_role() returns text
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

-- Authenticated Admin may manage records. Investor may read business records only.
create policy "profiles read own or admin" on public.profiles for select to authenticated
using (id = auth.uid() or public.current_user_role() = 'admin');
create policy "admin manage profiles" on public.profiles for all to authenticated
using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');
create policy "investors readable" on public.investors for select to authenticated using (true);
create policy "admin manage investors" on public.investors for all to authenticated
using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');
create policy "cash readable" on public.cash_accounts for select to authenticated using (true);
create policy "admin manage cash" on public.cash_accounts for all to authenticated
using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');
create policy "transactions readable" on public.transactions for select to authenticated using (true);
create policy "admin manage transactions" on public.transactions for all to authenticated
using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');
create policy "agreements readable" on public.agreements for select to authenticated using (true);
create policy "admin manage agreements" on public.agreements for all to authenticated
using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');
create policy "audit admin only" on public.audit_logs for select to authenticated using (public.current_user_role() = 'admin');
create policy "audit insert admin" on public.audit_logs for insert to authenticated with check (public.current_user_role() = 'admin');
