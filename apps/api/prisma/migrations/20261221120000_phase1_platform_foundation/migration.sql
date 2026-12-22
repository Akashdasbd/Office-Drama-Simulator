-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "OrganizationRole" AS ENUM ('SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED', 'LEFT');

-- CreateEnum
CREATE TYPE "VotingRoundStatus" AS ENUM ('DRAFT', 'NOMINATIONS_OPEN', 'NOMINATIONS_CLOSED', 'VOTING_OPEN', 'VOTING_CLOSED', 'FINALIZED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NominationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "PointTransactionType" AS ENUM ('AWARD_WIN');

-- CreateEnum
CREATE TYPE "OutboxEventStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD_LETTER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "email_verified_at" TIMESTAMPTZ(3),
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_reason" TEXT,
    "replaced_by_session_id" UUID,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3),

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_verification_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_memberships" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'EMPLOYEE',
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "department_id" UUID,
    "joined_at" TIMESTAMPTZ(3),
    "invited_at" TIMESTAMPTZ(3),
    "left_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "awards" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT,
    "category" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_rounds" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "award_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "VotingRoundStatus" NOT NULL DEFAULT 'DRAFT',
    "nominations_start_at" TIMESTAMPTZ(3),
    "nominations_end_at" TIMESTAMPTZ(3),
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "finalized_at" TIMESTAMPTZ(3),
    "finalized_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "voting_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nominations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "nominee_membership_id" UUID NOT NULL,
    "nominator_membership_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "NominationStatus" NOT NULL DEFAULT 'PENDING',
    "moderated_by_id" UUID,
    "moderated_at" TIMESTAMPTZ(3),
    "moderation_note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "nominations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "votes" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "nomination_id" UUID NOT NULL,
    "voter_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_results" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "award_id" UUID NOT NULL,
    "winner_membership_id" UUID NOT NULL,
    "vote_count" INTEGER NOT NULL,
    "is_tie" BOOLEAN NOT NULL DEFAULT false,
    "rank" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "finalized_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalized_by_id" UUID,

    CONSTRAINT "voting_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "point_transactions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "round_id" UUID,
    "award_id" UUID,
    "type" "PointTransactionType" NOT NULL DEFAULT 'AWARD_WIN',
    "points" INTEGER NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "actor_user_id" UUID,
    "actor_membership_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "request_id" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "locked_by" TEXT,
    "last_error" TEXT,
    "processed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_token_hash_key" ON "refresh_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_sessions_user_id_revoked_at_idx" ON "refresh_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "refresh_sessions_expires_at_idx" ON "refresh_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "refresh_sessions_family_id_idx" ON "refresh_sessions"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_verification_tokens_token_hash_key" ON "email_verification_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "email_verification_tokens_user_id_idx" ON "email_verification_tokens"("user_id");

-- CreateIndex
CREATE INDEX "email_verification_tokens_expires_at_idx" ON "email_verification_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "organizations_created_at_idx" ON "organizations"("created_at");

-- CreateIndex
CREATE INDEX "organization_memberships_organization_id_status_idx" ON "organization_memberships"("organization_id", "status");

-- CreateIndex
CREATE INDEX "organization_memberships_user_id_status_idx" ON "organization_memberships"("user_id", "status");

-- CreateIndex
CREATE INDEX "organization_memberships_organization_id_department_id_idx" ON "organization_memberships"("organization_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_memberships_organization_id_user_id_key" ON "organization_memberships"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_memberships_organization_id_id_key" ON "organization_memberships"("organization_id", "id");

-- CreateIndex
CREATE INDEX "departments_organization_id_idx" ON "departments"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_organization_id_name_key" ON "departments"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_organization_id_id_key" ON "departments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "awards_organization_id_is_active_idx" ON "awards"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "awards_organization_id_name_key" ON "awards"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "awards_organization_id_id_key" ON "awards"("organization_id", "id");

-- CreateIndex
CREATE INDEX "voting_rounds_organization_id_status_idx" ON "voting_rounds"("organization_id", "status");

-- CreateIndex
CREATE INDEX "voting_rounds_award_id_idx" ON "voting_rounds"("award_id");

-- CreateIndex
CREATE INDEX "voting_rounds_organization_id_ends_at_idx" ON "voting_rounds"("organization_id", "ends_at");

-- CreateIndex
CREATE INDEX "voting_rounds_status_ends_at_idx" ON "voting_rounds"("status", "ends_at");

-- CreateIndex
CREATE UNIQUE INDEX "voting_rounds_organization_id_id_key" ON "voting_rounds"("organization_id", "id");

-- CreateIndex
CREATE INDEX "nominations_round_id_status_idx" ON "nominations"("round_id", "status");

-- CreateIndex
CREATE INDEX "nominations_organization_id_status_idx" ON "nominations"("organization_id", "status");

-- CreateIndex
CREATE INDEX "nominations_nominee_membership_id_idx" ON "nominations"("nominee_membership_id");

-- CreateIndex
CREATE INDEX "nominations_nominator_membership_id_idx" ON "nominations"("nominator_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "nominations_round_id_nominee_membership_id_key" ON "nominations"("round_id", "nominee_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "nominations_organization_id_id_key" ON "nominations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "votes_round_id_nomination_id_idx" ON "votes"("round_id", "nomination_id");

-- CreateIndex
CREATE INDEX "votes_organization_id_created_at_idx" ON "votes"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "votes_round_id_voter_membership_id_key" ON "votes"("round_id", "voter_membership_id");

-- CreateIndex
CREATE INDEX "voting_results_organization_id_finalized_at_idx" ON "voting_results"("organization_id", "finalized_at");

-- CreateIndex
CREATE INDEX "voting_results_round_id_idx" ON "voting_results"("round_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_results_round_id_winner_membership_id_key" ON "voting_results"("round_id", "winner_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "point_transactions_idempotency_key_key" ON "point_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "point_transactions_organization_id_membership_id_idx" ON "point_transactions"("organization_id", "membership_id");

-- CreateIndex
CREATE INDEX "point_transactions_organization_id_created_at_idx" ON "point_transactions"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "notifications_organization_id_user_id_idx" ON "notifications"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "outbox_events_status_available_at_idx" ON "outbox_events"("status", "available_at");

-- CreateIndex
CREATE INDEX "outbox_events_organization_id_created_at_idx" ON "outbox_events"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "outbox_events_event_type_idx" ON "outbox_events"("event_type");

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "departments"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "awards" ADD CONSTRAINT "awards_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_rounds" ADD CONSTRAINT "voting_rounds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_rounds" ADD CONSTRAINT "voting_rounds_organization_id_award_id_fkey" FOREIGN KEY ("organization_id", "award_id") REFERENCES "awards"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_rounds" ADD CONSTRAINT "voting_rounds_finalized_by_id_fkey" FOREIGN KEY ("finalized_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_organization_id_round_id_fkey" FOREIGN KEY ("organization_id", "round_id") REFERENCES "voting_rounds"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_organization_id_nominee_membership_id_fkey" FOREIGN KEY ("organization_id", "nominee_membership_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_organization_id_nominator_membership_id_fkey" FOREIGN KEY ("organization_id", "nominator_membership_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_organization_id_moderated_by_id_fkey" FOREIGN KEY ("organization_id", "moderated_by_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_organization_id_round_id_fkey" FOREIGN KEY ("organization_id", "round_id") REFERENCES "voting_rounds"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_organization_id_nomination_id_fkey" FOREIGN KEY ("organization_id", "nomination_id") REFERENCES "nominations"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_organization_id_voter_membership_id_fkey" FOREIGN KEY ("organization_id", "voter_membership_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_organization_id_round_id_fkey" FOREIGN KEY ("organization_id", "round_id") REFERENCES "voting_rounds"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_organization_id_award_id_fkey" FOREIGN KEY ("organization_id", "award_id") REFERENCES "awards"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_organization_id_winner_membership_id_fkey" FOREIGN KEY ("organization_id", "winner_membership_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_finalized_by_id_fkey" FOREIGN KEY ("finalized_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_organization_id_membership_id_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "organization_memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_organization_id_round_id_fkey" FOREIGN KEY ("organization_id", "round_id") REFERENCES "voting_rounds"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_organization_id_award_id_fkey" FOREIGN KEY ("organization_id", "award_id") REFERENCES "awards"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain checks not expressible in Prisma schema
ALTER TABLE "awards"
  ADD CONSTRAINT "awards_points_non_negative_check" CHECK ("points" >= 0);

ALTER TABLE "voting_rounds"
  ADD CONSTRAINT "voting_rounds_time_order_check" CHECK (
    "ends_at" > "starts_at"
    AND ("nominations_start_at" IS NULL OR "nominations_end_at" IS NULL OR "nominations_end_at" > "nominations_start_at")
  );

ALTER TABLE "nominations"
  ADD CONSTRAINT "nominations_no_self_nomination_check" CHECK ("nominee_membership_id" <> "nominator_membership_id");

ALTER TABLE "nominations"
  ADD CONSTRAINT "nominations_approved_moderation_check" CHECK (
    "status" <> 'APPROVED' OR ("moderated_by_id" IS NOT NULL AND "moderated_at" IS NOT NULL)
  );

CREATE OR REPLACE FUNCTION "validate_nomination_invariants"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  nominee_record RECORD;
  nominator_record RECORD;
  round_record RECORD;
BEGIN
  SELECT m.organization_id, m.status INTO nominee_record
    FROM "organization_memberships" m
    WHERE m.id = NEW.nominee_membership_id;

  IF NOT FOUND OR nominee_record.status <> 'ACTIVE' OR nominee_record.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'Nominee must be an active member of the same organization'
      USING ERRCODE = '23514';
  END IF;

  SELECT m.organization_id, m.status INTO nominator_record
    FROM "organization_memberships" m
    WHERE m.id = NEW.nominator_membership_id;

  IF NOT FOUND OR nominator_record.status <> 'ACTIVE' OR nominator_record.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'Nominator must be an active member of the same organization'
      USING ERRCODE = '23514';
  END IF;

  SELECT r.organization_id INTO round_record
    FROM "voting_rounds" r
    WHERE r.id = NEW.round_id;

  IF NOT FOUND OR round_record.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'Nomination round must belong to the same organization'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "nominations_validate_invariants"
BEFORE INSERT OR UPDATE ON "nominations"
FOR EACH ROW
EXECUTE FUNCTION "validate_nomination_invariants"();

CREATE OR REPLACE FUNCTION "validate_vote_invariants"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  nomination_record RECORD;
  round_record RECORD;
  voter_record RECORD;
BEGIN
  SELECT n.organization_id, n.round_id, n.nominee_membership_id, n.status
    INTO nomination_record
    FROM "nominations" n
    WHERE n.id = NEW.nomination_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nomination % does not exist', NEW.nomination_id
      USING ERRCODE = '23503';
  END IF;

  IF nomination_record.organization_id <> NEW.organization_id
     OR nomination_record.round_id <> NEW.round_id THEN
    RAISE EXCEPTION 'Vote nomination must belong to the same organization and round'
      USING ERRCODE = '23514';
  END IF;

  IF nomination_record.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'Votes may only be cast for approved nominations'
      USING ERRCODE = '23514';
  END IF;

  IF nomination_record.nominee_membership_id = NEW.voter_membership_id THEN
    RAISE EXCEPTION 'A voter cannot vote for their own nomination'
      USING ERRCODE = '23514';
  END IF;

  SELECT m.organization_id, m.status INTO voter_record
    FROM "organization_memberships" m
    WHERE m.id = NEW.voter_membership_id;

  IF NOT FOUND OR voter_record.status <> 'ACTIVE' OR voter_record.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'Voter must be an active member of the same organization'
      USING ERRCODE = '23514';
  END IF;

  SELECT r.status, r.starts_at, r.ends_at
    INTO round_record
    FROM "voting_rounds" r
    WHERE r.id = NEW.round_id;

  IF NOT FOUND OR round_record.status <> 'VOTING_OPEN'
     OR CURRENT_TIMESTAMP < round_record.starts_at
     OR CURRENT_TIMESTAMP > round_record.ends_at THEN
    RAISE EXCEPTION 'Voting is not open for this round'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "votes_validate_invariants"
BEFORE INSERT ON "votes"
FOR EACH ROW
EXECUTE FUNCTION "validate_vote_invariants"();

CREATE OR REPLACE FUNCTION "validate_point_transaction_invariants"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  award_record RECORD;
BEGIN
  IF NEW.type = 'AWARD_WIN' AND NEW.points < 0 THEN
    RAISE EXCEPTION 'Award-win point transactions cannot be negative'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.award_id IS NOT NULL THEN
    SELECT a.organization_id INTO award_record
      FROM "awards" a
      WHERE a.id = NEW.award_id;

    IF NOT FOUND OR award_record.organization_id <> NEW.organization_id THEN
      RAISE EXCEPTION 'Point transaction award must belong to the same organization'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "point_transactions_validate_invariants"
BEFORE INSERT ON "point_transactions"
FOR EACH ROW
EXECUTE FUNCTION "validate_point_transaction_invariants"();
