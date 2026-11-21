-- GhorLagbe PostgreSQL schema
-- Safe to run repeatedly: objects use IF NOT EXISTS and role seeds use ON CONFLICT.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- Identity and access
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS roles (
    role_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(30) NOT NULL UNIQUE,
    description text
);

CREATE TABLE IF NOT EXISTS users (
    user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(120) NOT NULL,
    email varchar(255) NOT NULL UNIQUE,
    phone varchar(30),
    password_hash text,
    role_id uuid REFERENCES roles(role_id) ON DELETE SET NULL,
    date_of_birth date,
    national_id varchar(80),
    address text,
    profile_photo text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);

-- ---------------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS buildings (
    building_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(160) NOT NULL,
    address text NOT NULL,
    city varchar(100) NOT NULL,
    total_floors integer NOT NULL DEFAULT 1,
    description text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT buildings_total_floors_positive CHECK (total_floors > 0)
);

CREATE TABLE IF NOT EXISTS apartments (
    apartment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    building_id uuid NOT NULL REFERENCES buildings(building_id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(user_id) ON DELETE SET NULL,
    unit_number varchar(30) NOT NULL,
    floor integer NOT NULL DEFAULT 1,
    type varchar(50),
    size numeric(10, 2),
    status varchar(20) NOT NULL DEFAULT 'available',
    rent_amount numeric(12, 2) NOT NULL DEFAULT 0,
    tag varchar(20) NOT NULL DEFAULT 'Family',
    description text,
    CONSTRAINT apartments_unique_unit UNIQUE (building_id, unit_number),
    CONSTRAINT apartments_floor_positive CHECK (floor > 0),
    CONSTRAINT apartments_size_non_negative CHECK (size IS NULL OR size >= 0),
    CONSTRAINT apartments_rent_non_negative CHECK (rent_amount >= 0),
    CONSTRAINT apartments_status_valid CHECK (status IN ('available', 'occupied')),
    CONSTRAINT apartments_tag_valid CHECK (tag IN ('Bachelor', 'Family'))
);

ALTER TABLE apartments
    ADD COLUMN IF NOT EXISTS tag varchar(20) NOT NULL DEFAULT 'Family';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'apartments_tag_valid'
    ) THEN
        ALTER TABLE apartments
            ADD CONSTRAINT apartments_tag_valid CHECK (tag IN ('Bachelor', 'Family'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS apartment_images (
    image_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    apartment_id uuid NOT NULL REFERENCES apartments(apartment_id) ON DELETE CASCADE,
    image_url text NOT NULL,
    caption varchar(160),
    sort_order integer NOT NULL DEFAULT 0,
    CONSTRAINT apartment_images_sort_positive CHECK (sort_order >= 0)
);

CREATE TABLE IF NOT EXISTS manager_assignments (
    assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    building_id uuid NOT NULL REFERENCES buildings(building_id) ON DELETE CASCADE,
    apartment_id uuid REFERENCES apartments(apartment_id) ON DELETE CASCADE,
    assigned_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Agreements
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rental_agreements (
    agreement_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    apartment_id uuid NOT NULL REFERENCES apartments(apartment_id) ON DELETE RESTRICT,
    tenant_id uuid NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    start_date date NOT NULL,
    end_date date,
    rent_amount numeric(12, 2) NOT NULL,
    payment_day integer NOT NULL DEFAULT 5,
    status varchar(20) NOT NULL DEFAULT 'active',
    notes text,
    CONSTRAINT rental_agreements_dates_valid CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT rental_agreements_rent_positive CHECK (rent_amount > 0),
    CONSTRAINT rental_agreements_payment_day_valid CHECK (payment_day BETWEEN 1 AND 31),
    CONSTRAINT rental_agreements_status_valid CHECK (status IN ('draft', 'active', 'ended', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS owner_agreements (
    agreement_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    apartment_id uuid NOT NULL REFERENCES apartments(apartment_id) ON DELETE RESTRICT,
    start_date date NOT NULL,
    end_date date,
    rent_share_percent numeric(5, 2) NOT NULL DEFAULT 0,
    terms text,
    status varchar(20) NOT NULL DEFAULT 'active',
    CONSTRAINT owner_agreements_dates_valid CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT owner_agreements_share_valid CHECK (rent_share_percent BETWEEN 0 AND 100),
    CONSTRAINT owner_agreements_status_valid CHECK (status IN ('draft', 'active', 'ended', 'cancelled'))
);

-- ---------------------------------------------------------------------------
-- Financial records
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS payments (
    payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    apartment_id uuid NOT NULL REFERENCES apartments(apartment_id) ON DELETE RESTRICT,
    payment_month date NOT NULL,
    amount numeric(12, 2) NOT NULL,
    payment_date date,
    method varchar(30),
    reference_no varchar(120),
    status varchar(20) NOT NULL DEFAULT 'pending',
    note text,
    CONSTRAINT payments_amount_positive CHECK (amount > 0),
    CONSTRAINT payments_status_valid CHECK (status IN ('pending', 'paid', 'failed', 'refunded'))
);

CREATE TABLE IF NOT EXISTS payouts (
    payout_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    apartment_id uuid NOT NULL REFERENCES apartments(apartment_id) ON DELETE RESTRICT,
    payout_month date NOT NULL,
    amount numeric(12, 2) NOT NULL,
    payout_date date,
    method varchar(30),
    reference_no varchar(120),
    status varchar(20) NOT NULL DEFAULT 'pending',
    note text,
    CONSTRAINT payouts_amount_positive CHECK (amount > 0),
    CONSTRAINT payouts_status_valid CHECK (status IN ('pending', 'paid', 'failed', 'cancelled'))
);

-- ---------------------------------------------------------------------------
-- Seed data and query indexes
-- ---------------------------------------------------------------------------

INSERT INTO roles (name, description)
VALUES
    ('Admin', 'Platform administrator'),
    ('Manager', 'Property manager'),
    ('Owner', 'Property owner'),
    ('Tenant', 'Apartment tenant')
ON CONFLICT (name) DO NOTHING;

CREATE INDEX IF NOT EXISTS users_role_id_idx
    ON users (role_id);

CREATE INDEX IF NOT EXISTS apartments_building_status_idx
    ON apartments (building_id, status);

CREATE INDEX IF NOT EXISTS apartment_images_apartment_idx
    ON apartment_images (apartment_id, sort_order);

CREATE INDEX IF NOT EXISTS manager_assignments_building_idx
    ON manager_assignments (building_id);

CREATE INDEX IF NOT EXISTS rental_agreements_apartment_status_idx
    ON rental_agreements (apartment_id, status);

CREATE INDEX IF NOT EXISTS owner_agreements_apartment_status_idx
    ON owner_agreements (apartment_id, status);

CREATE INDEX IF NOT EXISTS payments_date_status_idx
    ON payments (payment_date DESC, status);

CREATE INDEX IF NOT EXISTS payments_apartment_month_idx
    ON payments (apartment_id, payment_month);

CREATE INDEX IF NOT EXISTS payouts_date_status_idx
    ON payouts (payout_date DESC, status);

CREATE INDEX IF NOT EXISTS payouts_apartment_month_idx
    ON payouts (apartment_id, payout_month);
