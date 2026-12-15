-- SkillSwap Production Schema, Constraints, RLS & Atomic RPCs
-- Fixed-point accounting: 1 time credit = 4 quarter-credit units (integer)
-- 10 starter credits = 40 units. 30m=2, 60m=4, 90m=6 units.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Enums
DO $$ BEGIN
  CREATE TYPE public.booking_status AS ENUM (
    'BOOKED',
    'COMPLETED',
    'CANCELLED_BY_LEARNER',
    'CANCELLED_BY_MENTOR'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.ledger_type AS ENUM (
    'STARTER_GRANT',
    'BOOKING_HOLD',
    'EARLY_REFUND',
    'LATE_REFUND',
    'MENTOR_CANCEL_REFUND',
    'TEACHING_EARNED',
    'LATE_CANCEL_COMPENSATION'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 1. Profiles (publicly readable non-sensitive identity)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Wallets (private to user, mutated only via SECURITY DEFINER RPCs)
CREATE TABLE IF NOT EXISTS public.wallets (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  available_units integer NOT NULL DEFAULT 0 CHECK (available_units >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Skills
CREATE TABLE IF NOT EXISTS public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 80),
  category text NOT NULL CHECK (category IN ('Programming', 'Design', 'Languages', 'Academics', 'Music', 'Other')),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 1000),
  proficiency text NULL CHECK (proficiency IS NULL OR char_length(trim(proficiency)) <= 60),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Availability Slots
CREATE TABLE IF NOT EXISTS public.availability_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  skill_id uuid NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  mentor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  CHECK (EXTRACT(EPOCH FROM (end_at - start_at))::integer IN (1800, 3600, 5400))
);

ALTER TABLE public.availability_slots
  DROP CONSTRAINT IF EXISTS no_overlapping_enabled_slots_per_mentor;
ALTER TABLE public.availability_slots
  ADD CONSTRAINT no_overlapping_enabled_slots_per_mentor
  EXCLUDE USING gist (
    mentor_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (is_enabled = true);

-- 5. Bookings
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES public.availability_slots(id),
  skill_id uuid NOT NULL REFERENCES public.skills(id),
  skill_title_snapshot text NOT NULL,
  skill_category_snapshot text NOT NULL,
  learner_id uuid NOT NULL REFERENCES public.profiles(id),
  mentor_id uuid NOT NULL REFERENCES public.profiles(id),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  cost_units integer NOT NULL CHECK (cost_units > 0),
  escrow_units integer NOT NULL CHECK (escrow_units >= 0 AND escrow_units <= cost_units),
  status public.booking_status NOT NULL DEFAULT 'BOOKED',
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz NULL,
  CHECK (learner_id <> mentor_id),
  CHECK (end_at > start_at),
  CHECK (
    (status = 'BOOKED' AND escrow_units = cost_units AND settled_at IS NULL)
    OR (status <> 'BOOKED' AND escrow_units = 0 AND settled_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_slot_uidx
  ON public.bookings (slot_id)
  WHERE status = 'BOOKED';

-- 6. Participant Reservations (DB-level exclusion constraint across both roles)
CREATE TABLE IF NOT EXISTS public.participant_reservations (
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  during tstzrange NOT NULL,
  PRIMARY KEY (booking_id, user_id)
);

ALTER TABLE public.participant_reservations
  DROP CONSTRAINT IF EXISTS no_overlapping_active_reservations_per_user;
ALTER TABLE public.participant_reservations
  ADD CONSTRAINT no_overlapping_active_reservations_per_user
  EXCLUDE USING gist (
    user_id WITH =,
    during WITH &&
  );

-- 7. Credit Transactions (append-only ledger)
CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id uuid NULL REFERENCES public.bookings(id),
  type public.ledger_type NOT NULL,
  delta_units integer NOT NULL CHECK (delta_units <> 0),
  balance_after_units integer NOT NULL CHECK (balance_after_units >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS credit_transactions_starter_uidx
  ON public.credit_transactions (user_id)
  WHERE type = 'STARTER_GRANT';

CREATE UNIQUE INDEX IF NOT EXISTS credit_transactions_settlement_uidx
  ON public.credit_transactions (booking_id, user_id, type)
  WHERE booking_id IS NOT NULL;

-- 8. Mutation Requests (idempotency log)
CREATE TABLE IF NOT EXISTS public.mutation_requests (
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  operation text NOT NULL,
  payload_fingerprint text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, request_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS skills_active_category_idx ON public.skills (is_active, category);
CREATE INDEX IF NOT EXISTS slots_skill_start_idx ON public.availability_slots (skill_id, start_at);
CREATE INDEX IF NOT EXISTS bookings_learner_status_idx ON public.bookings (learner_id, status);
CREATE INDEX IF NOT EXISTS bookings_mentor_status_idx ON public.bookings (mentor_id, status);
CREATE INDEX IF NOT EXISTS credit_tx_user_created_idx ON public.credit_transactions (user_id, created_at DESC);

-- Prevent mentor_id mutation on skills
CREATE OR REPLACE FUNCTION public.prevent_skill_owner_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.mentor_id <> OLD.mentor_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS skills_mentor_immutable ON public.skills;
CREATE TRIGGER skills_mentor_immutable
  BEFORE UPDATE ON public.skills
  FOR EACH ROW EXECUTE FUNCTION public.prevent_skill_owner_change();

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mutation_requests ENABLE ROW LEVEL SECURITY;

-- Revoke direct mutations from client roles
REVOKE INSERT, UPDATE, DELETE ON public.wallets FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.bookings FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.credit_transactions FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.mutation_requests FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.participant_reservations FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.skills FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.availability_slots FROM anon;

-- RLS Policies
DROP POLICY IF EXISTS profiles_select_public ON public.profiles;
CREATE POLICY profiles_select_public ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS wallets_select_own ON public.wallets;
CREATE POLICY wallets_select_own ON public.wallets
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS skills_select_public_or_owner ON public.skills;
CREATE POLICY skills_select_public_or_owner ON public.skills
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR mentor_id = auth.uid());

DROP POLICY IF EXISTS skills_insert_owner ON public.skills;
CREATE POLICY skills_insert_owner ON public.skills
  FOR INSERT TO authenticated
  WITH CHECK (mentor_id = auth.uid());

DROP POLICY IF EXISTS skills_update_owner ON public.skills;
CREATE POLICY skills_update_owner ON public.skills
  FOR UPDATE TO authenticated
  USING (mentor_id = auth.uid())
  WITH CHECK (mentor_id = auth.uid());

DROP POLICY IF EXISTS slots_select_bookable_or_owner ON public.availability_slots;
CREATE POLICY slots_select_bookable_or_owner ON public.availability_slots
  FOR SELECT TO anon, authenticated
  USING (
    mentor_id = auth.uid()
    OR (
      is_enabled = true
      AND start_at > now()
      AND EXISTS (
        SELECT 1 FROM public.skills s
        WHERE s.id = availability_slots.skill_id AND s.is_active = true
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.slot_id = availability_slots.id AND b.status = 'BOOKED'
      )
    )
  );

DROP POLICY IF EXISTS bookings_select_participants ON public.bookings;
CREATE POLICY bookings_select_participants ON public.bookings
  FOR SELECT TO authenticated
  USING (learner_id = auth.uid() OR mentor_id = auth.uid());

DROP POLICY IF EXISTS credit_tx_select_own ON public.credit_transactions;
CREATE POLICY credit_tx_select_own ON public.credit_transactions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Helper: deterministic participant lock
CREATE OR REPLACE FUNCTION public.lock_participants(p_user_a uuid, p_user_b uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first uuid;
  v_second uuid;
BEGIN
  IF p_user_a IS NULL AND p_user_b IS NULL THEN
    RETURN;
  END IF;
  IF p_user_b IS NULL OR p_user_a = p_user_b THEN
    PERFORM 1 FROM public.profiles WHERE id = p_user_a FOR UPDATE;
    RETURN;
  END IF;
  IF p_user_a < p_user_b THEN
    v_first := p_user_a;
    v_second := p_user_b;
  ELSE
    v_first := p_user_b;
    v_second := p_user_a;
  END IF;
  PERFORM 1 FROM public.profiles WHERE id = v_first FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_second FOR UPDATE;
END;
$$;

REVOKE ALL ON FUNCTION public.lock_participants(uuid, uuid) FROM PUBLIC;

-- Idempotent onboarding function (used by auth trigger and RPC)
CREATE OR REPLACE FUNCTION public.internal_ensure_onboarding(
  p_user_id uuid,
  p_display_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name text;
  v_balance integer;
  v_granted boolean := false;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  v_name := trim(coalesce(p_display_name, ''));
  IF char_length(v_name) < 2 THEN
    v_name := 'Student Member';
  ELSIF char_length(v_name) > 80 THEN
    v_name := left(v_name, 80);
  END IF;

  INSERT INTO public.profiles (id, display_name)
  VALUES (p_user_id, v_name)
  ON CONFLICT (id) DO NOTHING;

  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  INSERT INTO public.wallets (user_id, available_units)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1 FROM public.credit_transactions
    WHERE user_id = p_user_id AND type = 'STARTER_GRANT'
  ) THEN
    UPDATE public.wallets
    SET available_units = available_units + 40,
        updated_at = now()
    WHERE user_id = p_user_id
    RETURNING available_units INTO v_balance;

    INSERT INTO public.credit_transactions (user_id, booking_id, type, delta_units, balance_after_units)
    VALUES (p_user_id, NULL, 'STARTER_GRANT', 40, v_balance);

    v_granted := true;
  ELSE
    SELECT available_units INTO v_balance FROM public.wallets WHERE user_id = p_user_id;
  END IF;

  RETURN jsonb_build_object('user_id', p_user_id, 'available_units', v_balance, 'granted_starter', v_granted);
END;
$$;

REVOKE ALL ON FUNCTION public.internal_ensure_onboarding(uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.ensure_onboarding(p_display_name text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_meta_name text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT coalesce(
    nullif(trim(p_display_name), ''),
    nullif(trim(raw_user_meta_data->>'display_name'), ''),
    nullif(trim(split_part(email, '@', 1)), ''),
    'Student Member'
  )
  INTO v_meta_name
  FROM auth.users
  WHERE id = v_actor;

  RETURN public.internal_ensure_onboarding(v_actor, v_meta_name);
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_onboarding(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_onboarding(text) TO authenticated;

-- Trigger on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''),
    nullif(trim(split_part(coalesce(NEW.email, ''), '@', 1)), ''),
    'Student Member'
  );
  PERFORM public.internal_ensure_onboarding(NEW.id, v_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Mentor slot RPCs (locked against concurrent booking races)
CREATE OR REPLACE FUNCTION public.create_availability_slot(
  p_skill_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz
)
RETURNS public.availability_slots
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_skill public.skills%ROWTYPE;
  v_duration_sec integer;
  v_slot public.availability_slots%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  PERFORM public.lock_participants(v_actor, NULL);

  SELECT * INTO v_skill FROM public.skills WHERE id = p_skill_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
  IF v_skill.mentor_id <> v_actor THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_start_at <= v_now THEN RAISE EXCEPTION 'PAST_SLOT'; END IF;
  IF p_end_at <= p_start_at THEN RAISE EXCEPTION 'INVALID_DURATION'; END IF;

  v_duration_sec := EXTRACT(EPOCH FROM (p_end_at - p_start_at))::integer;
  IF v_duration_sec NOT IN (1800, 3600, 5400) THEN
    RAISE EXCEPTION 'INVALID_DURATION';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.status = 'BOOKED'
      AND (b.mentor_id = v_actor OR b.learner_id = v_actor)
      AND b.start_at < p_end_at AND p_start_at < b.end_at
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.availability_slots s
    WHERE s.mentor_id = v_actor
      AND s.is_enabled = true
      AND s.start_at < p_end_at AND p_start_at < s.end_at
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END IF;

  INSERT INTO public.availability_slots (skill_id, mentor_id, start_at, end_at, is_enabled)
  VALUES (p_skill_id, v_actor, p_start_at, p_end_at, true)
  RETURNING * INTO v_slot;

  RETURN v_slot;
END;
$$;

REVOKE ALL ON FUNCTION public.create_availability_slot(uuid, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_availability_slot(uuid, timestamptz, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_availability_slot(
  p_slot_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz
)
RETURNS public.availability_slots
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_slot public.availability_slots%ROWTYPE;
  v_duration_sec integer;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  PERFORM public.lock_participants(v_actor, NULL);

  SELECT * INTO v_slot FROM public.availability_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SLOT_UNAVAILABLE'; END IF;
  IF v_slot.mentor_id <> v_actor THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.slot_id = p_slot_id AND b.status = 'BOOKED'
  ) THEN
    RAISE EXCEPTION 'INVALID_STATE';
  END IF;

  IF p_start_at <= v_now THEN RAISE EXCEPTION 'PAST_SLOT'; END IF;
  IF p_end_at <= p_start_at THEN RAISE EXCEPTION 'INVALID_DURATION'; END IF;
  v_duration_sec := EXTRACT(EPOCH FROM (p_end_at - p_start_at))::integer;
  IF v_duration_sec NOT IN (1800, 3600, 5400) THEN
    RAISE EXCEPTION 'INVALID_DURATION';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.status = 'BOOKED'
      AND (b.mentor_id = v_actor OR b.learner_id = v_actor)
      AND b.start_at < p_end_at AND p_start_at < b.end_at
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.availability_slots s
    WHERE s.id <> p_slot_id
      AND s.mentor_id = v_actor
      AND s.is_enabled = true
      AND s.start_at < p_end_at AND p_start_at < s.end_at
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END IF;

  UPDATE public.availability_slots
  SET start_at = p_start_at, end_at = p_end_at
  WHERE id = p_slot_id
  RETURNING * INTO v_slot;

  RETURN v_slot;
END;
$$;

REVOKE ALL ON FUNCTION public.update_availability_slot(uuid, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_availability_slot(uuid, timestamptz, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_availability_slot(p_slot_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_slot public.availability_slots%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  PERFORM public.lock_participants(v_actor, NULL);

  SELECT * INTO v_slot FROM public.availability_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SLOT_UNAVAILABLE'; END IF;
  IF v_slot.mentor_id <> v_actor THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.slot_id = p_slot_id AND b.status = 'BOOKED'
  ) THEN
    RAISE EXCEPTION 'INVALID_STATE';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings b WHERE b.slot_id = p_slot_id) THEN
    UPDATE public.availability_slots SET is_enabled = false WHERE id = p_slot_id;
  ELSE
    DELETE FROM public.availability_slots WHERE id = p_slot_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_availability_slot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_availability_slot(uuid) TO authenticated;

-- Atomic Book Slot RPC
CREATE OR REPLACE FUNCTION public.book_slot(
  p_slot_id uuid,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_fingerprint text := 'book_slot:' || p_slot_id::text;
  v_existing_req public.mutation_requests%ROWTYPE;
  v_slot public.availability_slots%ROWTYPE;
  v_skill public.skills%ROWTYPE;
  v_duration_min integer;
  v_cost_units integer;
  v_wallet_units integer;
  v_active_count integer;
  v_booking_id uuid;
  v_result jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;

  -- Lock actor early to serialize idempotency check
  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;

  IF FOUND THEN
    IF v_existing_req.operation <> 'book_slot' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  SELECT * INTO v_slot FROM public.availability_slots WHERE id = p_slot_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'SLOT_UNAVAILABLE'; END IF;

  IF v_slot.mentor_id = v_actor THEN RAISE EXCEPTION 'SELF_BOOKING'; END IF;

  -- Deterministic lock order on both participants
  PERFORM public.lock_participants(v_actor, v_slot.mentor_id);

  -- Re-check idempotency after lock
  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing_req.operation <> 'book_slot' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  -- Lock slot & reread authoritative state
  SELECT * INTO v_slot FROM public.availability_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND OR v_slot.is_enabled = false THEN RAISE EXCEPTION 'SLOT_UNAVAILABLE'; END IF;

  SELECT * INTO v_skill FROM public.skills WHERE id = v_slot.skill_id FOR SHARE;
  IF NOT FOUND OR v_skill.is_active = false OR v_skill.mentor_id <> v_slot.mentor_id THEN
    RAISE EXCEPTION 'SLOT_UNAVAILABLE';
  END IF;

  IF v_slot.start_at <= v_now THEN RAISE EXCEPTION 'PAST_SLOT'; END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE slot_id = p_slot_id AND status = 'BOOKED') THEN
    RAISE EXCEPTION 'SLOT_UNAVAILABLE';
  END IF;

  v_duration_min := round(EXTRACT(EPOCH FROM (v_slot.end_at - v_slot.start_at)) / 60.0)::integer;
  IF v_duration_min NOT IN (30, 60, 90) THEN
    RAISE EXCEPTION 'INVALID_DURATION';
  END IF;
  v_cost_units := v_duration_min / 15;

  SELECT available_units INTO v_wallet_units
  FROM public.wallets
  WHERE user_id = v_actor
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF v_wallet_units < v_cost_units THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;

  SELECT count(*) INTO v_active_count
  FROM public.bookings
  WHERE learner_id = v_actor AND status = 'BOOKED';
  IF v_active_count >= 3 THEN RAISE EXCEPTION 'BOOKING_LIMIT'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.status = 'BOOKED'
      AND (
        b.learner_id IN (v_actor, v_slot.mentor_id)
        OR b.mentor_id IN (v_actor, v_slot.mentor_id)
      )
      AND b.start_at < v_slot.end_at
      AND v_slot.start_at < b.end_at
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END IF;

  UPDATE public.wallets
  SET available_units = available_units - v_cost_units,
      updated_at = v_now
  WHERE user_id = v_actor
  RETURNING available_units INTO v_wallet_units;

  INSERT INTO public.bookings (
    slot_id, skill_id, skill_title_snapshot, skill_category_snapshot,
    learner_id, mentor_id, start_at, end_at,
    cost_units, escrow_units, status, created_at
  )
  VALUES (
    v_slot.id, v_skill.id, v_skill.title, v_skill.category,
    v_actor, v_slot.mentor_id, v_slot.start_at, v_slot.end_at,
    v_cost_units, v_cost_units, 'BOOKED', v_now
  )
  RETURNING id INTO v_booking_id;

  BEGIN
    INSERT INTO public.participant_reservations (booking_id, user_id, during)
    VALUES
      (v_booking_id, v_actor, tstzrange(v_slot.start_at, v_slot.end_at, '[)')),
      (v_booking_id, v_slot.mentor_id, tstzrange(v_slot.start_at, v_slot.end_at, '[)'));
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'TIME_CONFLICT';
  END;

  INSERT INTO public.credit_transactions (
    user_id, booking_id, type, delta_units, balance_after_units, created_at
  )
  VALUES (
    v_actor, v_booking_id, 'BOOKING_HOLD', -v_cost_units, v_wallet_units, v_now
  );

  v_result := jsonb_build_object(
    'bookingId', v_booking_id,
    'status', 'BOOKED',
    'availableUnits', v_wallet_units,
    'costUnits', v_cost_units
  );

  INSERT INTO public.mutation_requests (actor_id, request_id, operation, payload_fingerprint, result, created_at)
  VALUES (v_actor, p_request_id, 'book_slot', v_fingerprint, v_result, v_now);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.book_slot(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.book_slot(uuid, uuid) TO authenticated;

-- Atomic Cancel Booking RPC
CREATE OR REPLACE FUNCTION public.cancel_booking(
  p_booking_id uuid,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_fingerprint text := 'cancel_booking:' || p_booking_id::text;
  v_existing_req public.mutation_requests%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_is_mentor boolean;
  v_next_status public.booking_status;
  v_refund_units integer;
  v_comp_units integer;
  v_learner_bal integer;
  v_mentor_bal integer;
  v_actor_bal integer;
  v_result jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;

  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing_req.operation <> 'cancel_booking' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_STATE'; END IF;

  IF v_actor <> v_booking.learner_id AND v_actor <> v_booking.mentor_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  PERFORM public.lock_participants(v_booking.learner_id, v_booking.mentor_id);

  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing_req.operation <> 'cancel_booking' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF v_booking.status <> 'BOOKED' THEN RAISE EXCEPTION 'INVALID_STATE'; END IF;
  IF v_now >= v_booking.start_at THEN RAISE EXCEPTION 'CANCEL_TOO_LATE'; END IF;

  v_is_mentor := (v_actor = v_booking.mentor_id);

  IF v_is_mentor THEN
    v_next_status := 'CANCELLED_BY_MENTOR';
    v_refund_units := v_booking.escrow_units;
    v_comp_units := 0;
  ELSE
    v_next_status := 'CANCELLED_BY_LEARNER';
    IF (v_booking.start_at - v_now) >= interval '120 minutes' THEN
      v_refund_units := v_booking.escrow_units;
      v_comp_units := 0;
    ELSE
      v_refund_units := (v_booking.escrow_units * 50) / 100;
      v_comp_units := v_booking.escrow_units - v_refund_units;
    END IF;
  END IF;

  IF v_refund_units > 0 THEN
    UPDATE public.wallets
    SET available_units = available_units + v_refund_units,
        updated_at = v_now
    WHERE user_id = v_booking.learner_id
    RETURNING available_units INTO v_learner_bal;

    INSERT INTO public.credit_transactions (
      user_id, booking_id, type, delta_units, balance_after_units, created_at
    )
    VALUES (
      v_booking.learner_id,
      p_booking_id,
      CASE
        WHEN v_is_mentor THEN 'MENTOR_CANCEL_REFUND'::public.ledger_type
        WHEN v_comp_units = 0 THEN 'EARLY_REFUND'::public.ledger_type
        ELSE 'LATE_REFUND'::public.ledger_type
      END,
      v_refund_units,
      v_learner_bal,
      v_now
    );
  ELSE
    SELECT available_units INTO v_learner_bal FROM public.wallets WHERE user_id = v_booking.learner_id;
  END IF;

  IF v_comp_units > 0 THEN
    UPDATE public.wallets
    SET available_units = available_units + v_comp_units,
        updated_at = v_now
    WHERE user_id = v_booking.mentor_id
    RETURNING available_units INTO v_mentor_bal;

    INSERT INTO public.credit_transactions (
      user_id, booking_id, type, delta_units, balance_after_units, created_at
    )
    VALUES (
      v_booking.mentor_id,
      p_booking_id,
      'LATE_CANCEL_COMPENSATION'::public.ledger_type,
      v_comp_units,
      v_mentor_bal,
      v_now
    );
  ELSE
    SELECT available_units INTO v_mentor_bal FROM public.wallets WHERE user_id = v_booking.mentor_id;
  END IF;

  DELETE FROM public.participant_reservations WHERE booking_id = p_booking_id;

  UPDATE public.bookings
  SET status = v_next_status,
      escrow_units = 0,
      settled_at = v_now
  WHERE id = p_booking_id;

  v_actor_bal := CASE WHEN v_is_mentor THEN v_mentor_bal ELSE v_learner_bal END;

  v_result := jsonb_build_object(
    'bookingId', p_booking_id,
    'status', v_next_status,
    'refundUnits', v_refund_units,
    'mentorCompensationUnits', v_comp_units,
    'actorBalanceUnits', v_actor_bal
  );

  INSERT INTO public.mutation_requests (actor_id, request_id, operation, payload_fingerprint, result, created_at)
  VALUES (v_actor, p_request_id, 'cancel_booking', v_fingerprint, v_result, v_now);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_booking(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid, uuid) TO authenticated;

-- Atomic Complete Booking RPC
CREATE OR REPLACE FUNCTION public.complete_booking(
  p_booking_id uuid,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_fingerprint text := 'complete_booking:' || p_booking_id::text;
  v_existing_req public.mutation_requests%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_mentor_bal integer;
  v_earned integer;
  v_result jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;

  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing_req.operation <> 'complete_booking' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_STATE'; END IF;
  IF v_actor <> v_booking.mentor_id THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  PERFORM public.lock_participants(v_booking.learner_id, v_booking.mentor_id);

  SELECT * INTO v_existing_req
  FROM public.mutation_requests
  WHERE actor_id = v_actor AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing_req.operation <> 'complete_booking' OR v_existing_req.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_existing_req.result;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF v_booking.status <> 'BOOKED' THEN RAISE EXCEPTION 'INVALID_STATE'; END IF;
  IF v_now < v_booking.end_at THEN RAISE EXCEPTION 'NOT_ENDED'; END IF;

  v_earned := v_booking.escrow_units;

  UPDATE public.wallets
  SET available_units = available_units + v_earned,
      updated_at = v_now
  WHERE user_id = v_booking.mentor_id
  RETURNING available_units INTO v_mentor_bal;

  INSERT INTO public.credit_transactions (
    user_id, booking_id, type, delta_units, balance_after_units, created_at
  )
  VALUES (
    v_booking.mentor_id, p_booking_id, 'TEACHING_EARNED', v_earned, v_mentor_bal, v_now
  );

  DELETE FROM public.participant_reservations WHERE booking_id = p_booking_id;

  UPDATE public.bookings
  SET status = 'COMPLETED',
      escrow_units = 0,
      settled_at = v_now
  WHERE id = p_booking_id;

  v_result := jsonb_build_object(
    'bookingId', p_booking_id,
    'status', 'COMPLETED',
    'earnedUnits', v_earned,
    'mentorBalanceUnits', v_mentor_bal
  );

  INSERT INTO public.mutation_requests (actor_id, request_id, operation, payload_fingerprint, result, created_at)
  VALUES (v_actor, p_request_id, 'complete_booking', v_fingerprint, v_result, v_now);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_booking(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_booking(uuid, uuid) TO authenticated;
