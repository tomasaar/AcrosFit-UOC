-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('client', 'trainer', 'nutritionist', 'admin');

-- CreateEnum
CREATE TYPE "accompaniment_status" AS ENUM ('pending', 'active', 'paused', 'completed');

-- CreateEnum
CREATE TYPE "plan_status" AS ENUM ('draft', 'proposed', 'active', 'superseded', 'rejected');

-- CreateEnum
CREATE TYPE "change_status" AS ENUM ('pending', 'accepted', 'rejected');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "user_role" NOT NULL DEFAULT 'client',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "language" VARCHAR(10),
    "modality" VARCHAR(40),
    "objectives" TEXT,
    "preferences" JSONB NOT NULL DEFAULT '{}',
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "client_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professional_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "specialty" VARCHAR(120),
    "language" VARCHAR(10),
    "max_clients" INTEGER NOT NULL DEFAULT 10,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "professional_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accompaniments" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "trainer_id" UUID,
    "nutritionist_id" UUID,
    "status" "accompaniment_status" NOT NULL DEFAULT 'pending',
    "started_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accompaniments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "accompaniment_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "activity_component" TEXT,
    "nutrition_component" TEXT,
    "rationale" TEXT,
    "status" "plan_status" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_ins" (
    "id" UUID NOT NULL,
    "accompaniment_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "progress" TEXT,
    "barriers" TEXT,
    "free_comment" TEXT,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_changes" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "proposed_by" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "reason" TEXT,
    "status" "change_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "client_profiles_user_id_key" ON "client_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "professional_profiles_user_id_key" ON "professional_profiles"("user_id");

-- CreateIndex
CREATE INDEX "accompaniments_client_id_status_idx" ON "accompaniments"("client_id", "status");

-- CreateIndex
CREATE INDEX "accompaniments_trainer_id_status_idx" ON "accompaniments"("trainer_id", "status");

-- CreateIndex
CREATE INDEX "accompaniments_nutritionist_id_status_idx" ON "accompaniments"("nutritionist_id", "status");

-- CreateIndex
CREATE INDEX "plans_accompaniment_id_status_idx" ON "plans"("accompaniment_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "plans_accompaniment_id_version_key" ON "plans"("accompaniment_id", "version");

-- CreateIndex
CREATE INDEX "check_ins_accompaniment_id_submitted_at_idx" ON "check_ins"("accompaniment_id", "submitted_at");

-- CreateIndex
CREATE INDEX "plan_changes_plan_id_status_idx" ON "plan_changes"("plan_id", "status");

-- AddForeignKey
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_profiles" ADD CONSTRAINT "professional_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accompaniments" ADD CONSTRAINT "accompaniments_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accompaniments" ADD CONSTRAINT "accompaniments_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accompaniments" ADD CONSTRAINT "accompaniments_nutritionist_id_fkey" FOREIGN KEY ("nutritionist_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plans" ADD CONSTRAINT "plans_accompaniment_id_fkey" FOREIGN KEY ("accompaniment_id") REFERENCES "accompaniments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_accompaniment_id_fkey" FOREIGN KEY ("accompaniment_id") REFERENCES "accompaniments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_proposed_by_fkey" FOREIGN KEY ("proposed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prevent direct access through Supabase's generated REST/Data APIs.
-- The NestJS connection uses the database owner; authorization is enforced in the API.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "client_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "professional_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accompaniments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "check_ins" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "plan_changes" ENABLE ROW LEVEL SECURITY;
