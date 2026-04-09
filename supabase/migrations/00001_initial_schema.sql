-- Veros MVP Schema
-- All MVP tables, RLS policies, storage buckets

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================================
-- CREATE ALL TABLES FIRST (no RLS policies yet)
-- ============================================================

-- USERS
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email varchar not null,
  full_name varchar,
  date_of_birth date,
  ssn_token varchar,
  is_internal_staff boolean not null default false,
  created_at timestamptz not null default now()
);

-- KYC RECORDS
create table public.kyc_records (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  provider varchar not null default 'claude_vision',
  legal_name varchar,
  date_of_birth date,
  id_number varchar,
  expiry_date date,
  issuing_country varchar,
  id_front_path varchar,
  id_back_path varchar,
  status varchar not null default 'pending',
  raw_extraction jsonb,
  created_at timestamptz not null default now()
);

-- TRUSTS
create table public.trusts (
  id uuid primary key default uuid_generate_v4(),
  legal_name varchar,
  status varchar not null default 'onboarding',
  trust_type varchar not null default 'revocable',
  tax_status varchar not null default 'grantor_trust',
  jurisdiction varchar,
  situs_state varchar,
  ein varchar,
  opened_at date,
  created_at timestamptz not null default now()
);

-- TRUST PARTIES
create table public.trust_parties (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  user_id uuid references public.users(id),
  party_name varchar not null,
  party_type varchar not null,
  beneficiary_type varchar,
  share_percent numeric(7,4),
  age_of_distribution int,
  distribution_standard varchar default 'HEMS',
  is_minor boolean not null default false,
  sequence_no int,
  created_at timestamptz not null default now()
);

-- TRUST PROFILES
create table public.trust_profiles (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  primary_purpose text[] not null default '{}',
  has_co_trustees boolean not null default false,
  has_real_estate boolean not null default false,
  has_equity boolean not null default false,
  income_matching boolean not null default false,
  education_trigger boolean not null default false,
  special_instructions text,
  created_at timestamptz not null default now()
);

-- TRUST INTAKE FORMS
create table public.trust_intake_forms (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  status varchar not null default 'in_progress',
  locked_at timestamptz,
  created_at timestamptz not null default now()
);

-- TRUST INTAKE ANSWERS
create table public.trust_intake_answers (
  id uuid primary key default uuid_generate_v4(),
  form_id uuid not null references public.trust_intake_forms(id) on delete cascade,
  trust_id uuid not null references public.trusts(id) on delete cascade,
  field_key varchar not null,
  field_value jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique(form_id, field_key)
);

-- ASSETS
create table public.assets (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  asset_type varchar not null,
  title varchar not null,
  estimated_value numeric(19,4),
  estimated_valued_at date,
  cost_basis numeric(19,4),
  ownership_status varchar not null default 'pending_transfer',
  custodian_account_ref varchar,
  notes text,
  acquired_at date,
  disposed_at date,
  created_at timestamptz not null default now()
);

-- ASSET VALUATIONS
create table public.asset_valuations (
  id uuid primary key default uuid_generate_v4(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  value numeric(19,4) not null,
  source varchar not null,
  valued_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- DISTRIBUTION SCHEDULES
create table public.distribution_schedules (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  beneficiary_party_id uuid not null references public.trust_parties(id) on delete cascade,
  schedule_type varchar not null,
  trigger_event varchar,
  trigger_age int,
  percent_of_corpus numeric(7,4),
  distribution_standard varchar not null default 'HEMS',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- DOCUMENTS
create table public.documents (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  doc_type varchar not null,
  title varchar not null,
  storage_path varchar,
  sensitivity_level varchar not null default 'standard',
  created_at timestamptz not null default now()
);

-- GENERATED DOCUMENTS
create table public.generated_documents (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  document_id uuid references public.documents(id),
  doc_type varchar not null,
  version_number int not null default 1,
  status varchar not null default 'draft',
  rendered_content text,
  storage_path varchar,
  generation_input_snapshot jsonb,
  created_at timestamptz not null default now()
);

-- GENERATED DOCUMENT CLAUSES
create table public.generated_document_clauses (
  id uuid primary key default uuid_generate_v4(),
  generated_document_id uuid not null references public.generated_documents(id) on delete cascade,
  clause_key varchar not null,
  clause_type varchar not null,
  rendered_body text not null,
  plain_english text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- DOCUMENT REVIEWS
create table public.document_reviews (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  generated_document_id uuid not null references public.generated_documents(id),
  reviewer_user_id uuid not null references public.users(id),
  decision varchar not null,
  comments text,
  created_at timestamptz not null default now()
);

-- DOCUMENT SIGNING PACKETS
create table public.document_signing_packets (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  provider_name varchar not null default 'docusign',
  provider_packet_ref varchar,
  status varchar not null default 'pending',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- DOCUMENT SIGNERS
create table public.document_signers (
  id uuid primary key default uuid_generate_v4(),
  packet_id uuid not null references public.document_signing_packets(id) on delete cascade,
  user_id uuid not null references public.users(id),
  signer_role varchar not null,
  signature_status varchar not null default 'pending',
  signed_at timestamptz,
  created_at timestamptz not null default now()
);

-- BILLING
create table public.trust_billing_profiles (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  stripe_customer_id varchar,
  stripe_subscription_id varchar,
  plan_tier varchar,
  accounting_active boolean not null default false,
  last_payment_at timestamptz,
  created_at timestamptz not null default now()
);

-- DISTRIBUTION REQUESTS
create table public.distribution_requests (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  asset_id uuid not null references public.assets(id),
  beneficiary_party_id uuid not null references public.trust_parties(id),
  amount numeric(19,4) not null,
  purpose text,
  current_stage varchar not null default 'submitted',
  final_status varchar not null default 'pending',
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- AI ASSISTANT
create table public.assistant_sessions (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  user_id uuid not null references public.users(id),
  created_at timestamptz not null default now()
);

create table public.assistant_messages (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references public.assistant_sessions(id) on delete cascade,
  role varchar not null,
  content text not null,
  retrieved_chunk_ids text[],
  created_at timestamptz not null default now()
);

-- TEMPLATE CLAUSES
create table public.template_clauses (
  id uuid primary key default uuid_generate_v4(),
  doc_type varchar not null,
  clause_key varchar not null,
  clause_type varchar not null,
  title varchar not null,
  body_template text not null,
  condition_expression varchar not null default 'true',
  jurisdiction varchar not null default 'CA',
  jurisdiction_overrides jsonb,
  sort_order int not null default 0,
  status varchar not null default 'active',
  created_at timestamptz not null default now()
);

-- LEDGER
create table public.ledger_accounts (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  name varchar not null,
  account_type varchar not null,
  normal_side varchar not null,
  created_at timestamptz not null default now()
);

create table public.ledger_transactions (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  description varchar not null,
  transaction_date date not null default current_date,
  entries jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- WORKFLOW TASKS
create table public.workflow_tasks (
  id uuid primary key default uuid_generate_v4(),
  trust_id uuid not null references public.trusts(id) on delete cascade,
  task_type varchar not null,
  title varchar not null,
  description text,
  status varchar not null default 'pending',
  assigned_to uuid references public.users(id),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- PARTNER CONNECTIONS
create table public.partner_connections (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  provider varchar not null,
  access_token_encrypted varchar,
  refresh_token_encrypted varchar,
  expires_at timestamptz,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================
alter table public.users enable row level security;
alter table public.kyc_records enable row level security;
alter table public.trusts enable row level security;
alter table public.trust_parties enable row level security;
alter table public.trust_profiles enable row level security;
alter table public.trust_intake_forms enable row level security;
alter table public.trust_intake_answers enable row level security;
alter table public.assets enable row level security;
alter table public.asset_valuations enable row level security;
alter table public.distribution_schedules enable row level security;
alter table public.documents enable row level security;
alter table public.generated_documents enable row level security;
alter table public.generated_document_clauses enable row level security;
alter table public.document_reviews enable row level security;
alter table public.document_signing_packets enable row level security;
alter table public.document_signers enable row level security;
alter table public.trust_billing_profiles enable row level security;
alter table public.distribution_requests enable row level security;
alter table public.assistant_sessions enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.template_clauses enable row level security;
alter table public.ledger_accounts enable row level security;
alter table public.ledger_transactions enable row level security;
alter table public.workflow_tasks enable row level security;
alter table public.partner_connections enable row level security;

-- ============================================================
-- CREATE ALL RLS POLICIES (all tables exist now)
-- ============================================================

-- Users policies
create policy "users_own_read" on public.users for select using (auth.uid() = id);
create policy "users_own_update" on public.users for update using (auth.uid() = id);
create policy "users_insert" on public.users for insert with check (auth.uid() = id);

-- KYC policies
create policy "kyc_own_read" on public.kyc_records for select using (auth.uid() = user_id);
create policy "kyc_own_insert" on public.kyc_records for insert with check (auth.uid() = user_id);
create policy "kyc_own_update" on public.kyc_records for update using (auth.uid() = user_id);

-- Trusts policies
create policy "trusts_grantor_read" on public.trusts for select
  using (id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "trusts_grantor_update" on public.trusts for update
  using (id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "trusts_insert" on public.trusts for insert with check (true);

-- Trust parties policies
create policy "trust_parties_member_read" on public.trust_parties for select
  using (trust_id in (select trust_id from public.trust_parties tp where tp.user_id = auth.uid()));
create policy "trust_parties_grantor_insert" on public.trust_parties for insert
  with check (trust_id in (select trust_id from public.trust_parties tp where tp.user_id = auth.uid() and tp.party_type in ('grantor', 'co_grantor'))
    or not exists (select 1 from public.trust_parties tp where tp.trust_id = trust_id));
create policy "trust_parties_grantor_update" on public.trust_parties for update
  using (trust_id in (select trust_id from public.trust_parties tp where tp.user_id = auth.uid() and tp.party_type in ('grantor', 'co_grantor')));

-- Trust profiles policies
create policy "trust_profiles_grantor_read" on public.trust_profiles for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "trust_profiles_grantor_insert" on public.trust_profiles for insert
  with check (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "trust_profiles_grantor_update" on public.trust_profiles for update
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Intake forms policies
create policy "intake_forms_grantor_read" on public.trust_intake_forms for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "intake_forms_grantor_insert" on public.trust_intake_forms for insert
  with check (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "intake_forms_grantor_update" on public.trust_intake_forms for update
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Intake answers policies
create policy "intake_answers_grantor_read" on public.trust_intake_answers for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "intake_answers_grantor_insert" on public.trust_intake_answers for insert
  with check (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "intake_answers_grantor_update" on public.trust_intake_answers for update
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Assets policies
create policy "assets_grantor_read" on public.assets for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));
create policy "assets_grantor_insert" on public.assets for insert
  with check (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));
create policy "assets_grantor_update" on public.assets for update
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Asset valuations policies
create policy "asset_valuations_read" on public.asset_valuations for select
  using (asset_id in (select id from public.assets where trust_id in (select trust_id from public.trust_parties where user_id = auth.uid())));

-- Distribution schedules policies
create policy "dist_schedules_read" on public.distribution_schedules for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));

-- Documents policies
create policy "documents_grantor_read" on public.documents for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid())
    and sensitivity_level != 'privileged');
create policy "documents_staff_read" on public.documents for select
  using (auth.uid() in (select id from public.users where is_internal_staff = true));

-- Generated documents policies
create policy "gen_docs_grantor_read" on public.generated_documents for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));
create policy "gen_docs_staff_read" on public.generated_documents for select
  using (auth.uid() in (select id from public.users where is_internal_staff = true));

-- Generated document clauses policies
create policy "gen_doc_clauses_read" on public.generated_document_clauses for select
  using (generated_document_id in (select id from public.generated_documents where trust_id in
    (select trust_id from public.trust_parties where user_id = auth.uid())));

-- Document reviews policies
create policy "doc_reviews_read" on public.document_reviews for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid())
    or auth.uid() in (select id from public.users where is_internal_staff = true));
create policy "doc_reviews_staff_insert" on public.document_reviews for insert
  with check (auth.uid() in (select id from public.users where is_internal_staff = true));

-- Signing packets policies
create policy "signing_packets_read" on public.document_signing_packets for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));

-- Signers policies
create policy "signers_read" on public.document_signers for select
  using (packet_id in (select id from public.document_signing_packets where trust_id in
    (select trust_id from public.trust_parties where user_id = auth.uid())));

-- Billing policies
create policy "billing_grantor_read" on public.trust_billing_profiles for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Distribution requests policies
create policy "dist_requests_read" on public.distribution_requests for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));
create policy "dist_requests_insert" on public.distribution_requests for insert
  with check (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid() and party_type in ('grantor', 'co_grantor')));

-- Assistant policies
create policy "assistant_sessions_own" on public.assistant_sessions for all
  using (user_id = auth.uid());
create policy "assistant_messages_own" on public.assistant_messages for all
  using (session_id in (select id from public.assistant_sessions where user_id = auth.uid()));

-- Template clauses policies
create policy "template_clauses_read" on public.template_clauses for select
  using (auth.uid() is not null);

-- Ledger policies
create policy "ledger_accounts_read" on public.ledger_accounts for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));
create policy "ledger_transactions_read" on public.ledger_transactions for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid()));

-- Workflow tasks policies
create policy "workflow_tasks_read" on public.workflow_tasks for select
  using (trust_id in (select trust_id from public.trust_parties where user_id = auth.uid())
    or auth.uid() in (select id from public.users where is_internal_staff = true));
create policy "workflow_tasks_staff_all" on public.workflow_tasks for all
  using (auth.uid() in (select id from public.users where is_internal_staff = true));

-- Partner connections policies
create policy "partner_connections_own" on public.partner_connections for all
  using (user_id = auth.uid());

-- ============================================================
-- STORAGE BUCKETS
-- ============================================================
insert into storage.buckets (id, name, public) values ('trusts', 'trusts', false);
insert into storage.buckets (id, name, public) values ('users', 'users', false);

-- Storage policies
create policy "trust_files_read" on storage.objects for select
  using (bucket_id = 'trusts' and auth.uid() is not null);
create policy "trust_files_insert" on storage.objects for insert
  with check (bucket_id = 'trusts' and auth.uid() is not null);
create policy "user_files_own" on storage.objects for all
  using (bucket_id = 'users' and (storage.foldername(name))[1] = auth.uid()::text);
