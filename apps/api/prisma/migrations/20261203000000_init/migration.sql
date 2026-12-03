-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateEnum
CREATE TYPE "VerticalCode" AS ENUM ('MARKETING', 'OPERATIONS', 'FINANCE');

-- CreateEnum
CREATE TYPE "ScopeType" AS ENUM ('COMPANY', 'ZONE', 'REGION', 'BRANCH');

-- CreateEnum
CREATE TYPE "DataScope" AS ENUM ('OWN', 'TEAM', 'BRANCH', 'REGION', 'ZONE', 'VERTICAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE', 'EXITED');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'HI');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('STAFF', 'VENDOR');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'LOCKED', 'DISABLED');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ANDROID', 'IOS', 'WINDOWS', 'WEB');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN', 'STAFF_2FA', 'REVERIFY');

-- CreateEnum
CREATE TYPE "ApprovalType" AS ENUM ('VENDOR_ONBOARD', 'BLACKLIST', 'BLACKLIST_LIFT', 'DEADLINE_EXTENSION', 'COSTLIER_SELECTION', 'REOPEN');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CoverageRole" AS ENUM ('SERVICE', 'RETURN_HUB');

-- CreateEnum
CREATE TYPE "SettingScope" AS ENUM ('GLOBAL', 'ZONE', 'BRANCH', 'VERTICAL');

-- CreateEnum
CREATE TYPE "ReasonType" AS ENUM ('CANCEL', 'FAIL', 'LOST', 'BLACKLIST', 'LATE_QUOTE', 'CLOSE', 'BACKOUT', 'PAUSE');

-- CreateEnum
CREATE TYPE "FileKind" AS ENUM ('ATTACHMENT', 'RFQ', 'EMAIL_ATTACHMENT', 'IMPORT', 'EXPORT', 'VENDOR_DOC', 'REPORT', 'HELP_VIDEO', 'WA_MEDIA');

-- CreateEnum
CREATE TYPE "VehicleCategory" AS ENUM ('CONTAINER', 'OPEN', 'TRAILER', 'TANKER');

-- CreateEnum
CREATE TYPE "VendorType" AS ENUM ('OWNER', 'BROKER', 'BROKER_OWNER');

-- CreateEnum
CREATE TYPE "VendorStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLACKLISTED');

-- CreateEnum
CREATE TYPE "AppStatus" AS ENUM ('NOT_INVITED', 'INVITED', 'INSTALLED', 'ACTIVE');

-- CreateEnum
CREATE TYPE "FleetStatus" AS ENUM ('AVAILABLE', 'ON_TRIP', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "BlacklistEntityType" AS ENUM ('VENDOR', 'OWNER', 'VEHICLE', 'DRIVER');

-- CreateEnum
CREATE TYPE "BlacklistKind" AS ENUM ('BLACKLIST', 'SUSPENSION');

-- CreateEnum
CREATE TYPE "BlacklistStatus" AS ENUM ('REQUESTED', 'APPROVED_SCHEDULED', 'ACTIVE', 'REINSTATEMENT_REQUESTED', 'REINSTATED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "EnquiryType" AS ENUM ('SINGLE', 'MULTIPLE', 'RFQ', 'CONTRACT');

-- CreateEnum
CREATE TYPE "EnquiryDuration" AS ENUM ('IMMEDIATE', 'M3', 'M6', 'M12', 'CUSTOM');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('NORMAL', 'URGENT', 'CRITICAL');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'POSTED', 'QUOTING', 'PAUSED', 'UNDER_EVALUATION', 'RATE_SENT_TO_CLIENT', 'RATE_NOT_UPDATED', 'CONVERTED', 'CLOSED_WON', 'CLOSED_LOST', 'CLOSED_NO_RESPONSE', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EnquiryOutcome" AS ENUM ('WON', 'LOST', 'NO_RESPONSE');

-- CreateEnum
CREATE TYPE "IntakeChannel" AS ENUM ('MANUAL', 'EMAIL', 'WA_PASTE', 'WEBSITE');

-- CreateEnum
CREATE TYPE "PlacementStatus" AS ENUM ('DRAFT', 'POSTED', 'QUOTES_RECEIVED', 'VENDOR_SELECTED', 'PARTIALLY_PLACED', 'FULLY_PLACED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AllocationSource" AS ENUM ('OWN_FLEET', 'OWNER', 'BROKER', 'BROKER_OWNER');

-- CreateEnum
CREATE TYPE "AllocationStatus" AS ENUM ('PENDING', 'SELECTED', 'CONFIRMED', 'COMPLETED', 'BACKED_OUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleSource" AS ENUM ('OWN', 'OWNER', 'BROKER', 'BROKER_OWNER');

-- CreateEnum
CREATE TYPE "RecipientKind" AS ENUM ('VENDOR', 'BRANCH', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "ContactStatus" AS ENUM ('SENT', 'DELIVERED', 'SEEN', 'CALLED', 'QUOTED', 'DECLINED', 'NOT_REACHABLE');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('WHATSAPP', 'PUSH', 'DESKTOP', 'EMAIL', 'SMS', 'INAPP');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "QuoteSource" AS ENUM ('APP', 'FLOW', 'LINK', 'PHONE', 'WA_REPLY', 'EXCEL');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('SUBMITTED', 'WITHDRAWN', 'DECLINED', 'SELECTED', 'NOT_SELECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('NOW', 'FROM_DATE', 'NOT_AVAILABLE');

-- CreateEnum
CREATE TYPE "QuoteTokenPurpose" AS ENUM ('QUOTE_LINK', 'WA_FLOW');

-- CreateEnum
CREATE TYPE "TokenStatus" AS ENUM ('ISSUED', 'CONSUMED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('BRANCH_ACK', 'QUOTE_COLLECTION', 'RATE_TO_CLIENT', 'PLACEMENT_CONFIRM', 'EMAIL_REPLY', 'WA_REPLY', 'PROMISE_FOLLOWUP', 'APPROVAL', 'GENERAL');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EscalationReason" AS ENUM ('ACK_OVERDUE', 'QUOTE_OVERDUE', 'RATE_NOT_UPDATED', 'CONFIRM_OVERDUE', 'EMAIL_SLA', 'MANUAL', 'FAILED_PLACEMENT');

-- CreateEnum
CREATE TYPE "ScoreSubject" AS ENUM ('VENDOR', 'BRANCH', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "PeriodType" AS ENUM ('DAY', 'WEEK', 'MONTH');

-- CreateEnum
CREATE TYPE "TemplateCategory" AS ENUM ('UTILITY', 'MARKETING', 'AUTHENTICATION');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('NEW', 'ASSIGNED', 'REPLIED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "Direction" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "WaMessageType" AS ENUM ('TEXT', 'TEMPLATE', 'IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO', 'LOCATION', 'INTERACTIVE', 'FLOW_RESPONSE', 'REACTION');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('INFO', 'WARN', 'CRITICAL');

-- CreateEnum
CREATE TYPE "FollowUpKind" AS ENUM ('CALLBACK', 'PROMISED_RATE', 'CONTRACT_RENEWAL', 'OTHER');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('OPEN', 'DONE', 'MISSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmailProvider" AS ENUM ('ZOHO_API', 'IMAP_SMTP');

-- CreateEnum
CREATE TYPE "EmailThreadStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'REPLIED', 'CLOSED');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "AiCategory" AS ENUM ('ENQUIRY', 'RATE_REQUEST', 'VENDOR_RATE', 'CLIENT_FOLLOWUP', 'COMPLAINT', 'PAYMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "AiOutcome" AS ENUM ('PENDING', 'ACCEPTED', 'EDITED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "PromiseStatus" AS ENUM ('OPEN', 'DONE', 'MISSED');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('UPLOADED', 'VALIDATED', 'APPROVED', 'COMMITTED', 'FAILED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'DISPATCHED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "SyncMode" AS ENUM ('API', 'FILE');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('OK', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DEACTIVATE', 'READ_CONFIDENTIAL', 'EXPORT', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'APPROVE', 'REJECT');

-- CreateTable
CREATE TABLE "zones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(10) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "head_employee_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(10) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "zone_id" UUID NOT NULL,
    "manager_employee_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(12) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "region_id" UUID NOT NULL,
    "zone_id" UUID NOT NULL,
    "location_id" UUID,
    "address" TEXT,
    "phones" TEXT[],
    "manager_employee_id" UUID,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_working_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_at" VARCHAR(5) NOT NULL,
    "closes_at" VARCHAR(5) NOT NULL,
    "is_off" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "branch_working_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "zone_id" UUID,
    "branch_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_coverages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "role" "CoverageRole" NOT NULL DEFAULT 'SERVICE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "branch_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verticals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" "VerticalCode" NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "verticals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "levels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "rank" INTEGER NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vertical_levels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vertical_id" UUID NOT NULL,
    "level_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "display_name" VARCHAR(60),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "vertical_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(80) NOT NULL,
    "level_id" UUID NOT NULL,
    "vertical_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "designations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(20),
    "name" VARCHAR(100) NOT NULL,
    "mobile" VARCHAR(15) NOT NULL,
    "email" VARCHAR(120),
    "vertical_id" UUID NOT NULL,
    "designation_id" UUID NOT NULL,
    "scope_type" "ScopeType" NOT NULL,
    "scope_id" UUID,
    "home_branch_id" UUID,
    "manager_id" UUID,
    "backup_id" UUID,
    "delegate_id" UUID,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_on" DATE,
    "exited_on" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_branches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employee_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "employee_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delegations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employee_id" UUID NOT NULL,
    "delegate_id" UUID NOT NULL,
    "from_at" TIMESTAMPTZ(3) NOT NULL,
    "to_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "UserType" NOT NULL,
    "employee_id" UUID,
    "vendor_contact_id" UUID,
    "mobile" VARCHAR(15) NOT NULL,
    "email" VARCHAR(120),
    "password_hash" VARCHAR(200),
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "data_scope" "DataScope" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "description" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(80) NOT NULL,
    "module" VARCHAR(40) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "description" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "field_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "field_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_field_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role_id" UUID NOT NULL,
    "field_group_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "role_field_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "scope_type" "ScopeType",
    "scope_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(80) NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "app_flavor" VARCHAR(20),
    "app_version" VARCHAR(20),
    "name" VARCHAR(80),
    "fcm_token" VARCHAR(300),
    "first_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "device_id" UUID,
    "family_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "ip" VARCHAR(45),
    "user_agent" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "mobile" VARCHAR(15) NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "channel" "Channel" NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "consumed_at" TIMESTAMPTZ(3),
    "ip" VARCHAR(45),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "ApprovalType" NOT NULL,
    "vertical_id" UUID,
    "approver_role_id" UUID NOT NULL,
    "threshold" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "approval_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "ApprovalType" NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "approver_id" UUID,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "decision_note" TEXT,
    "decided_at" TIMESTAMPTZ(3),
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "district" VARCHAR(100),
    "state" VARCHAR(60) NOT NULL,
    "pin" VARCHAR(6),
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "aliases" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pincodes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pin" VARCHAR(6) NOT NULL,
    "office_name" VARCHAR(120) NOT NULL,
    "district" VARCHAR(100) NOT NULL,
    "state" VARCHAR(60) NOT NULL,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "dataset_version" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "pincodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "origin_id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "return_route_id" UUID,
    "distance_km" DECIMAL(8,1),
    "distance_source" VARCHAR(20),
    "distance_fetched_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "route_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "route_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "category" "VehicleCategory" NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "length_ft" DECIMAL(5,1),
    "body" VARCHAR(40),
    "axle" VARCHAR(20),
    "capacity_t" DECIMAL(6,2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "vehicle_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(20),
    "gstin" VARCHAR(15),
    "city_id" UUID,
    "account_owner_id" UUID,
    "outstanding_paise" BIGINT,
    "outstanding_synced_at" TIMESTAMPTZ(3),
    "default_language" "Language" NOT NULL DEFAULT 'EN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "mobile" VARCHAR(15),
    "email" VARCHAR(120),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "client_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reason_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "ReasonType" NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "label_hi" VARCHAR(120),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "reason_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" VARCHAR(80) NOT NULL,
    "scope" "SettingScope" NOT NULL DEFAULT 'GLOBAL',
    "scope_id" UUID,
    "value" JSONB NOT NULL,
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feature_flags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" VARCHAR(60) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "rollout" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_objects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "FileKind" NOT NULL,
    "storage_key" VARCHAR(300) NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(40),
    "entity_id" UUID,
    "expires_on" DATE,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "file_objects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "VendorType" NOT NULL,
    "firm" VARCHAR(150) NOT NULL,
    "code" VARCHAR(20),
    "gstin" VARCHAR(15),
    "pan" VARCHAR(10),
    "base_location_id" UUID,
    "onboarding_branch_id" UUID,
    "status" "VendorStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "app_status" "AppStatus" NOT NULL DEFAULT 'NOT_INVITED',
    "language" "Language" NOT NULL DEFAULT 'HI',
    "score" DECIMAL(5,2),
    "last_activity_at" TIMESTAMPTZ(3),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vendor_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "mobile" VARCHAR(15) NOT NULL,
    "whatsapp" VARCHAR(15),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "wa_opt_in_at" TIMESTAMPTZ(3),
    "wa_opt_out_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "vendor_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "owner_broker_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "broker_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "since" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "owner_broker_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vendor_id" UUID NOT NULL,
    "route_id" UUID,
    "origin_region_id" UUID,
    "dest_region_id" UUID,
    "vehicle_type_ids" UUID[],
    "approved_branch_id" UUID,
    "is_preferred" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "vendor_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reg_no" VARCHAR(15) NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "owner_vendor_id" UUID,
    "arranged_by_vendor_id" UUID,
    "is_own_fleet" BOOLEAN NOT NULL DEFAULT false,
    "home_branch_id" UUID,
    "current_location_id" UUID,
    "status" "FleetStatus" NOT NULL DEFAULT 'AVAILABLE',
    "rc_expiry" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "mobile" VARCHAR(15) NOT NULL,
    "licence_no" VARCHAR(30),
    "licence_expiry" DATE,
    "vendor_id" UUID,
    "is_own_fleet" BOOLEAN NOT NULL DEFAULT false,
    "home_branch_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "own_fleet_status_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "status" "FleetStatus" NOT NULL,
    "location_id" UUID,
    "driver_id" UUID,
    "from_at" TIMESTAMPTZ(3) NOT NULL,
    "to_at" TIMESTAMPTZ(3),
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "own_fleet_status_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blacklist_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entity_type" "BlacklistEntityType" NOT NULL,
    "entity_id" UUID NOT NULL,
    "kind" "BlacklistKind" NOT NULL DEFAULT 'BLACKLIST',
    "status" "BlacklistStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason_id" UUID NOT NULL,
    "remarks" TEXT,
    "evidence_file_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "effective_from" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMPTZ(3),
    "review_on" DATE,
    "lifted_at" TIMESTAMPTZ(3),
    "lifted_by" UUID,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "blacklist_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" VARCHAR(20) NOT NULL,
    "type" "EnquiryType" NOT NULL,
    "duration" "EnquiryDuration" NOT NULL DEFAULT 'IMMEDIATE',
    "priority" "Priority" NOT NULL DEFAULT 'NORMAL',
    "client_id" UUID NOT NULL,
    "client_contact_id" UUID,
    "branch_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'DRAFT',
    "intake_channel" "IntakeChannel" NOT NULL DEFAULT 'MANUAL',
    "source_email_thread_id" UUID,
    "scheduled_for" TIMESTAMPTZ(3),
    "posted_at" TIMESTAMPTZ(3),
    "quote_deadline_at" TIMESTAMPTZ(3),
    "rate_due_at" TIMESTAMPTZ(3),
    "rate_sent_at" TIMESTAMPTZ(3),
    "rate_sent_by_id" UUID,
    "client_rate_paise" BIGINT,
    "outcome" "EnquiryOutcome",
    "reason_id" UUID,
    "contract_months" INTEGER,
    "contract_monthly_qty" INTEGER,
    "contract_start_on" DATE,
    "remarks" TEXT,
    "internal_remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "paused_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiry_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "enquiry_id" UUID NOT NULL,
    "line_no" INTEGER NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "qty" INTEGER NOT NULL,
    "material" VARCHAR(100),
    "weight_t" DECIMAL(8,2),
    "loading_at" TIMESTAMPTZ(3),
    "special_needs" TEXT,
    "stops" JSONB,
    "target_rate_paise" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "enquiry_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" VARCHAR(20) NOT NULL,
    "enquiry_id" UUID,
    "client_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "qty_required" INTEGER NOT NULL,
    "qty_confirmed" INTEGER NOT NULL DEFAULT 0,
    "priority" "Priority" NOT NULL DEFAULT 'NORMAL',
    "status" "PlacementStatus" NOT NULL DEFAULT 'DRAFT',
    "loading_at" TIMESTAMPTZ(3) NOT NULL,
    "loading_point" TEXT,
    "unloading_point" TEXT,
    "posted_at" TIMESTAMPTZ(3),
    "quote_deadline_at" TIMESTAMPTZ(3),
    "deadline_at" TIMESTAMPTZ(3) NOT NULL,
    "client_rate_paise" BIGINT,
    "reason_id" UUID,
    "remarks" TEXT,
    "internal_remarks" TEXT,
    "source_email_thread_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "placement_id" UUID NOT NULL,
    "line_no" INTEGER NOT NULL,
    "source" "AllocationSource" NOT NULL,
    "vendor_id" UUID,
    "vehicle_id" UUID,
    "driver_id" UUID,
    "quote_id" UUID,
    "rate_paise" BIGINT,
    "is_internal_rate" BOOLEAN NOT NULL DEFAULT false,
    "status" "AllocationStatus" NOT NULL DEFAULT 'PENDING',
    "vehicle_reg_no" VARCHAR(15),
    "driver_name" VARCHAR(100),
    "driver_mobile" VARCHAR(15),
    "reporting_at" TIMESTAMPTZ(3),
    "confirmed_at" TIMESTAMPTZ(3),
    "confirmed_by_id" UUID,
    "backed_out_at" TIMESTAMPTZ(3),
    "back_out_reason_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "placement_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirement_recipients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "enquiry_id" UUID,
    "placement_id" UUID,
    "kind" "RecipientKind" NOT NULL,
    "vendor_id" UUID,
    "branch_id" UUID,
    "employee_id" UUID,
    "channel" "Channel",
    "rank" INTEGER,
    "match_trace" JSONB,
    "contact_status" "ContactStatus" NOT NULL DEFAULT 'SENT',
    "delivery_status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "provider_msg_id" VARCHAR(100),
    "sent_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "read_at" TIMESTAMPTZ(3),
    "opened_at" TIMESTAMPTZ(3),
    "responded_at" TIMESTAMPTZ(3),
    "added_manually" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "requirement_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "enquiry_id" UUID,
    "placement_id" UUID,
    "enquiry_line_id" UUID,
    "vendor_id" UUID NOT NULL,
    "vehicle_type_id" UUID,
    "rate_paise" BIGINT NOT NULL,
    "rate2_paise" BIGINT,
    "qty_available" INTEGER NOT NULL DEFAULT 1,
    "availability" "Availability" NOT NULL DEFAULT 'NOW',
    "available_at" TIMESTAMPTZ(3),
    "valid_till" TIMESTAMPTZ(3),
    "remarks" TEXT,
    "source" "QuoteSource" NOT NULL,
    "entered_by_id" UUID,
    "is_assisted" BOOLEAN NOT NULL DEFAULT false,
    "status" "QuoteStatus" NOT NULL DEFAULT 'SUBMITTED',
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "revision_no" INTEGER NOT NULL DEFAULT 1,
    "benchmark" JSONB,
    "anomaly_flag" BOOLEAN NOT NULL DEFAULT false,
    "client_request_id" VARCHAR(64),
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_id" UUID NOT NULL,
    "revision_no" INTEGER NOT NULL,
    "rate_paise" BIGINT NOT NULL,
    "rate2_paise" BIGINT,
    "qty_available" INTEGER NOT NULL,
    "availability" "Availability" NOT NULL,
    "available_at" TIMESTAMPTZ(3),
    "remarks" TEXT,
    "source" "QuoteSource" NOT NULL,
    "changed_by_id" UUID,
    "reason" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "quote_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_hash" VARCHAR(64) NOT NULL,
    "purpose" "QuoteTokenPurpose" NOT NULL,
    "enquiry_id" UUID,
    "placement_id" UUID,
    "vendor_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "quote_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "placement_id" UUID NOT NULL,
    "allocation_id" UUID,
    "token" VARCHAR(24) NOT NULL,
    "status" "TokenStatus" NOT NULL DEFAULT 'ISSUED',
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "consumed_at" TIMESTAMPTZ(3),
    "legacy_ref" VARCHAR(80),
    "revoked_reason" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "placement_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "TaskType" NOT NULL,
    "enquiry_id" UUID,
    "placement_id" UUID,
    "email_thread_id" UUID,
    "assignee_id" UUID NOT NULL,
    "backup_id" UUID,
    "branch_id" UUID NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'NORMAL',
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
    "ack_due_at" TIMESTAMPTZ(3),
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "acknowledged_at" TIMESTAMPTZ(3),
    "acknowledged_by_id" UUID,
    "completed_at" TIMESTAMPTZ(3),
    "escalation_level" INTEGER NOT NULL DEFAULT 0,
    "overdue" BOOLEAN NOT NULL DEFAULT false,
    "paused_at" TIMESTAMPTZ(3),
    "paused_total_sec" INTEGER NOT NULL DEFAULT 0,
    "pause_reason_id" UUID,
    "policy" JSONB NOT NULL,
    "timer_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_escalations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "level" INTEGER NOT NULL,
    "reason" "EscalationReason" NOT NULL,
    "target_employee_id" UUID NOT NULL,
    "notified_ids" UUID[],
    "skipped_levels" JSONB,
    "job_id" VARCHAR(80) NOT NULL,
    "fired_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_at" TIMESTAMPTZ(3),
    "acknowledged_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "task_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "event" VARCHAR(30) NOT NULL,
    "actor_id" UUID,
    "data" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "placed_at" TIMESTAMPTZ(3) NOT NULL,
    "placement_id" UUID NOT NULL,
    "allocation_id" UUID,
    "route_id" UUID NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "vendor_id" UUID,
    "branch_id" UUID NOT NULL,
    "client_id" UUID,
    "rate_paise" BIGINT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "source_vehicle" "VehicleSource" NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "rate_history_pkey" PRIMARY KEY ("id","placed_at")
);

-- CreateTable
CREATE TABLE "agg_daily_branches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "branch_id" UUID NOT NULL,
    "enquiries_received" INTEGER NOT NULL DEFAULT 0,
    "enquiries_good_rate" INTEGER NOT NULL DEFAULT 0,
    "enquiries_rate_sent" INTEGER NOT NULL DEFAULT 0,
    "enquiries_rate_not_updated" INTEGER NOT NULL DEFAULT 0,
    "enquiries_converted" INTEGER NOT NULL DEFAULT 0,
    "placements_requested" INTEGER NOT NULL DEFAULT 0,
    "placements_placed" INTEGER NOT NULL DEFAULT 0,
    "placements_failed" INTEGER NOT NULL DEFAULT 0,
    "vehicles_own_fleet" INTEGER NOT NULL DEFAULT 0,
    "vehicles_owner" INTEGER NOT NULL DEFAULT 0,
    "vehicles_broker" INTEGER NOT NULL DEFAULT 0,
    "vehicles_broker_owner" INTEGER NOT NULL DEFAULT 0,
    "tasks_created" INTEGER NOT NULL DEFAULT 0,
    "tasks_breached" INTEGER NOT NULL DEFAULT 0,
    "escalations" INTEGER NOT NULL DEFAULT 0,
    "avg_ack_sec" INTEGER,
    "avg_first_quote_sec" INTEGER,
    "emails_received" INTEGER NOT NULL DEFAULT 0,
    "emails_replied" INTEGER NOT NULL DEFAULT 0,
    "avg_email_reply_sec" INTEGER,
    "message_cost_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "agg_daily_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agg_daily_vendor_routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "vendor_id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "requirements_sent" INTEGER NOT NULL DEFAULT 0,
    "responded" INTEGER NOT NULL DEFAULT 0,
    "quotes" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "trips" INTEGER NOT NULL DEFAULT 0,
    "backed_out" INTEGER NOT NULL DEFAULT 0,
    "min_rate_paise" BIGINT,
    "sum_rate_paise" BIGINT NOT NULL DEFAULT 0,
    "avg_response_sec" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "agg_daily_vendor_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agg_daily_employees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "employee_id" UUID NOT NULL,
    "branch_id" UUID,
    "tasks_handled" INTEGER NOT NULL DEFAULT 0,
    "avg_ack_sec" INTEGER,
    "sla_breaches" INTEGER NOT NULL DEFAULT 0,
    "escalations_received" INTEGER NOT NULL DEFAULT 0,
    "rates_sent_on_time" INTEGER NOT NULL DEFAULT 0,
    "enquiries_converted" INTEGER NOT NULL DEFAULT 0,
    "emails_answered" INTEGER NOT NULL DEFAULT 0,
    "avg_email_reply_sec" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "agg_daily_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agg_daily_funnels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "branch_id" UUID,
    "employee_id" UUID,
    "received" INTEGER NOT NULL DEFAULT 0,
    "good_rate" INTEGER NOT NULL DEFAULT 0,
    "rate_sent" INTEGER NOT NULL DEFAULT 0,
    "rate_not_updated" INTEGER NOT NULL DEFAULT 0,
    "converted" INTEGER NOT NULL DEFAULT 0,
    "placements_requested" INTEGER NOT NULL DEFAULT 0,
    "placed" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "lost_by_reason" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "agg_daily_funnels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scorecards" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "subject_type" "ScoreSubject" NOT NULL,
    "subject_id" UUID NOT NULL,
    "period_type" "PeriodType" NOT NULL,
    "period_start" DATE NOT NULL,
    "score" DECIMAL(5,2) NOT NULL,
    "rank" INTEGER,
    "sample_size" INTEGER NOT NULL DEFAULT 0,
    "metrics" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "scorecards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(60) NOT NULL,
    "language" "Language" NOT NULL,
    "channel" "Channel" NOT NULL DEFAULT 'WHATSAPP',
    "category" "TemplateCategory" NOT NULL,
    "body" TEXT NOT NULL,
    "variables" TEXT[],
    "wa_template_name" VARCHAR(100),
    "provider_template_id" VARCHAR(60),
    "provider_status" "TemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "rejection_reason" VARCHAR(300),
    "buttons" JSONB,
    "flow_id" VARCHAR(60),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "channel" "Channel" NOT NULL,
    "template_id" UUID,
    "recipient_vendor_contact_id" UUID,
    "recipient_employee_id" UUID,
    "recipient_address" VARCHAR(150) NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "entity_type" VARCHAR(40),
    "entity_id" UUID,
    "payload" JSONB,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "provider_msg_id" VARCHAR(120),
    "status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error_code" VARCHAR(40),
    "error" VARCHAR(500),
    "billable" BOOLEAN NOT NULL DEFAULT false,
    "cost_category" VARCHAR(20),
    "cost_paise" BIGINT,
    "fallback_of_id" UUID,
    "queued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "read_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "phone_number_id" VARCHAR(30) NOT NULL,
    "contact_phone" VARCHAR(15) NOT NULL,
    "vendor_id" UUID,
    "vendor_contact_id" UUID,
    "assigned_to_id" UUID,
    "branch_id" UUID,
    "status" "ConversationStatus" NOT NULL DEFAULT 'NEW',
    "last_inbound_at" TIMESTAMPTZ(3),
    "last_outbound_at" TIMESTAMPTZ(3),
    "last_message_at" TIMESTAMPTZ(3),
    "unread_count" INTEGER NOT NULL DEFAULT 0,
    "linked_enquiry_id" UUID,
    "linked_placement_id" UUID,
    "first_response_due_at" TIMESTAMPTZ(3),
    "first_responded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "wa_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "direction" "Direction" NOT NULL,
    "type" "WaMessageType" NOT NULL,
    "body" TEXT,
    "media_file_id" UUID,
    "provider_msg_id" VARCHAR(120),
    "reply_to_provider_msg_id" VARCHAR(120),
    "status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "message_id" UUID,
    "sent_by_id" UUID,
    "ai_extract" JSONB,
    "timestamp" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "wa_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_replies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "language" "Language" NOT NULL,
    "channel" "Channel" NOT NULL DEFAULT 'WHATSAPP',
    "title" VARCHAR(80) NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "quick_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" VARCHAR(20) NOT NULL,
    "event_id" VARCHAR(150) NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(15) NOT NULL DEFAULT 'RECEIVED',
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "title_key" VARCHAR(80) NOT NULL,
    "params" JSONB,
    "severity" "Severity" NOT NULL DEFAULT 'INFO',
    "entity_type" VARCHAR(40),
    "entity_id" UUID,
    "requires_ack" BOOLEAN NOT NULL DEFAULT false,
    "acknowledged_at" TIMESTAMPTZ(3),
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "event_type" VARCHAR(40) NOT NULL,
    "channel" "Channel" NOT NULL,
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(150) NOT NULL,
    "title_hi" VARCHAR(150),
    "body" TEXT NOT NULL,
    "body_hi" TEXT,
    "audience" JSONB NOT NULL,
    "publish_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "require_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_reads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "announcement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "read_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "announcement_reads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "help_videos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "screen_key" VARCHAR(60) NOT NULL,
    "language" "Language" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "file_id" UUID,
    "url" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "help_videos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_feedbacks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "placement_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "alert_raised" BOOLEAN NOT NULL DEFAULT false,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "client_feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "client_id" UUID,
    "enquiry_id" UUID,
    "kind" "FollowUpKind" NOT NULL,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'OPEN',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "note" TEXT,
    "source" VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "address" VARCHAR(150) NOT NULL,
    "display_name" VARCHAR(100),
    "provider" "EmailProvider" NOT NULL DEFAULT 'ZOHO_API',
    "zoho_account_id" VARCHAR(40),
    "data_centre" VARCHAR(10) NOT NULL DEFAULT 'in',
    "access_token_enc" TEXT,
    "refresh_token_enc" TEXT,
    "token_expires_at" TIMESTAMPTZ(3),
    "imap_host" VARCHAR(100),
    "smtp_host" VARCHAR(100),
    "password_enc" TEXT,
    "owner_employee_id" UUID,
    "branch_id" UUID,
    "vertical_id" UUID,
    "is_shared" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "ai_consent" BOOLEAN NOT NULL DEFAULT false,
    "auto_ack" BOOLEAN NOT NULL DEFAULT false,
    "default_sla_minutes" INTEGER NOT NULL DEFAULT 240,
    "sync_cursor" JSONB,
    "last_sync_at" TIMESTAMPTZ(3),
    "last_sync_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_threads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "thread_key" VARCHAR(64) NOT NULL,
    "subject" VARCHAR(300) NOT NULL,
    "client_id" UUID,
    "vendor_id" UUID,
    "enquiry_id" UUID,
    "placement_id" UUID,
    "assigned_to_id" UUID,
    "status" "EmailThreadStatus" NOT NULL DEFAULT 'NEW',
    "urgency" "Urgency" NOT NULL DEFAULT 'NORMAL',
    "ai_category" "AiCategory",
    "summary" TEXT,
    "labels" TEXT[],
    "ai_extract" JSONB,
    "sla_due_at" TIMESTAMPTZ(3),
    "first_responded_at" TIMESTAMPTZ(3),
    "overdue" BOOLEAN NOT NULL DEFAULT false,
    "last_message_at" TIMESTAMPTZ(3),
    "message_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "thread_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "provider_msg_id" VARCHAR(120) NOT NULL,
    "message_id_header" VARCHAR(300) NOT NULL,
    "in_reply_to" VARCHAR(300),
    "references" TEXT[],
    "direction" "Direction" NOT NULL,
    "from_addr" VARCHAR(150) NOT NULL,
    "to_addrs" TEXT[],
    "cc_addrs" TEXT[],
    "bcc_addrs" TEXT[],
    "subject" VARCHAR(300) NOT NULL,
    "body_text" TEXT NOT NULL,
    "body_html" TEXT,
    "folder" VARCHAR(30),
    "is_draft" BOOLEAN NOT NULL DEFAULT false,
    "sent_by_id" UUID,
    "ai_request_id" UUID,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "message_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "content_id" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_promises" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "thread_id" UUID,
    "message_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "text" VARCHAR(500) NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "PromiseStatus" NOT NULL DEFAULT 'OPEN',
    "task_id" UUID,
    "ai_request_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_promises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "feature" VARCHAR(40) NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "model" VARCHAR(60) NOT NULL,
    "user_id" UUID,
    "entity_type" VARCHAR(40),
    "entity_id" UUID,
    "tokens_in" INTEGER NOT NULL DEFAULT 0,
    "tokens_out" INTEGER NOT NULL DEFAULT 0,
    "cost_paise" BIGINT NOT NULL DEFAULT 0,
    "latency_ms" INTEGER NOT NULL DEFAULT 0,
    "masked_prompt_hash" VARCHAR(64) NOT NULL,
    "schema_valid" BOOLEAN NOT NULL DEFAULT true,
    "retries" INTEGER NOT NULL DEFAULT 0,
    "used_fallback" BOOLEAN NOT NULL DEFAULT false,
    "outcome" "AiOutcome" NOT NULL DEFAULT 'PENDING',
    "error_code" VARCHAR(40),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "ai_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage_dailies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "feature" VARCHAR(40) NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "tokens_in" BIGINT NOT NULL DEFAULT 0,
    "tokens_out" BIGINT NOT NULL DEFAULT 0,
    "cost_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "ai_usage_dailies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_role" VARCHAR(40),
    "action" "AuditAction" NOT NULL,
    "entity" VARCHAR(40) NOT NULL,
    "entity_id" UUID,
    "branch_id" UUID,
    "before" JSONB,
    "after" JSONB,
    "reason" VARCHAR(300),
    "ip" VARCHAR(45),
    "device" VARCHAR(120),
    "request_id" VARCHAR(40),

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id","at")
);

-- CreateTable
CREATE TABLE "outboxes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "topic" VARCHAR(60) NOT NULL,
    "aggregate_type" VARCHAR(40) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispatched_at" TIMESTAMPTZ(3),
    "error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "outboxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scope" VARCHAR(60) NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "method" VARCHAR(8) NOT NULL,
    "path" VARCHAR(200) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "response_status" INTEGER,
    "response_body" JSONB,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" VARCHAR(30) NOT NULL,
    "file_id" UUID NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "error_rows" INTEGER NOT NULL DEFAULT 0,
    "error_file_id" UUID,
    "uploaded_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "committed_at" TIMESTAMPTZ(3),
    "summary" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_sync_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "direction" "SyncDirection" NOT NULL,
    "mode" "SyncMode" NOT NULL,
    "entity" VARCHAR(40) NOT NULL,
    "status" "SyncStatus" NOT NULL,
    "records_total" INTEGER NOT NULL DEFAULT 0,
    "records_ok" INTEGER NOT NULL DEFAULT 0,
    "records_failed" INTEGER NOT NULL DEFAULT 0,
    "cursor" VARCHAR(100),
    "file_name" VARCHAR(200),
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "legacy_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_schedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report" VARCHAR(40) NOT NULL,
    "format" VARCHAR(8) NOT NULL DEFAULT 'xlsx',
    "filters" JSONB,
    "cron" VARCHAR(60) NOT NULL,
    "channel" "Channel" NOT NULL DEFAULT 'EMAIL',
    "recipients" JSONB NOT NULL,
    "owner_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_run_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "report_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "zones_code_key" ON "zones"("code");

-- CreateIndex
CREATE INDEX "zones_head_employee_id_idx" ON "zones"("head_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "regions_code_key" ON "regions"("code");

-- CreateIndex
CREATE INDEX "regions_zone_id_idx" ON "regions"("zone_id");

-- CreateIndex
CREATE INDEX "regions_manager_employee_id_idx" ON "regions"("manager_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");

-- CreateIndex
CREATE INDEX "branches_region_id_idx" ON "branches"("region_id");

-- CreateIndex
CREATE INDEX "branches_zone_id_idx" ON "branches"("zone_id");

-- CreateIndex
CREATE INDEX "branches_location_id_idx" ON "branches"("location_id");

-- CreateIndex
CREATE INDEX "branches_manager_employee_id_idx" ON "branches"("manager_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "branch_working_hours_branch_id_weekday_key" ON "branch_working_hours"("branch_id", "weekday");

-- CreateIndex
CREATE INDEX "holidays_date_idx" ON "holidays"("date");

-- CreateIndex
CREATE INDEX "holidays_zone_id_idx" ON "holidays"("zone_id");

-- CreateIndex
CREATE INDEX "holidays_branch_id_idx" ON "holidays"("branch_id");

-- CreateIndex
CREATE INDEX "branch_coverages_location_id_idx" ON "branch_coverages"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "branch_coverages_branch_id_location_id_role_key" ON "branch_coverages"("branch_id", "location_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "verticals_code_key" ON "verticals"("code");

-- CreateIndex
CREATE UNIQUE INDEX "levels_rank_key" ON "levels"("rank");

-- CreateIndex
CREATE INDEX "vertical_levels_level_id_idx" ON "vertical_levels"("level_id");

-- CreateIndex
CREATE UNIQUE INDEX "vertical_levels_vertical_id_level_id_key" ON "vertical_levels"("vertical_id", "level_id");

-- CreateIndex
CREATE INDEX "designations_level_id_idx" ON "designations"("level_id");

-- CreateIndex
CREATE INDEX "designations_vertical_id_idx" ON "designations"("vertical_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_code_key" ON "employees"("code");

-- CreateIndex
CREATE UNIQUE INDEX "employees_mobile_key" ON "employees"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "employees_email_key" ON "employees"("email");

-- CreateIndex
CREATE INDEX "employees_scope_type_scope_id_idx" ON "employees"("scope_type", "scope_id");

-- CreateIndex
CREATE INDEX "employees_manager_id_idx" ON "employees"("manager_id");

-- CreateIndex
CREATE INDEX "employees_vertical_id_idx" ON "employees"("vertical_id");

-- CreateIndex
CREATE INDEX "employees_designation_id_idx" ON "employees"("designation_id");

-- CreateIndex
CREATE INDEX "employees_home_branch_id_idx" ON "employees"("home_branch_id");

-- CreateIndex
CREATE INDEX "employees_backup_id_idx" ON "employees"("backup_id");

-- CreateIndex
CREATE INDEX "employees_delegate_id_idx" ON "employees"("delegate_id");

-- CreateIndex
CREATE INDEX "employee_branches_branch_id_idx" ON "employee_branches"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_branches_employee_id_branch_id_key" ON "employee_branches"("employee_id", "branch_id");

-- CreateIndex
CREATE INDEX "delegations_employee_id_from_at_to_at_idx" ON "delegations"("employee_id", "from_at", "to_at");

-- CreateIndex
CREATE INDEX "delegations_delegate_id_idx" ON "delegations"("delegate_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_employee_id_key" ON "users"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_vendor_contact_id_key" ON "users"("vendor_contact_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_type_mobile_key" ON "users"("type", "mobile");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "field_groups_code_key" ON "field_groups"("code");

-- CreateIndex
CREATE INDEX "role_field_groups_field_group_id_idx" ON "role_field_groups"("field_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_field_groups_role_id_field_group_id_key" ON "role_field_groups"("role_id", "field_group_id");

-- CreateIndex
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_user_id_device_id_key" ON "devices"("user_id", "device_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_device_id_idx" ON "refresh_tokens"("device_id");

-- CreateIndex
CREATE INDEX "otp_challenges_mobile_purpose_created_at_idx" ON "otp_challenges"("mobile", "purpose", "created_at" DESC);

-- CreateIndex
CREATE INDEX "otp_challenges_user_id_idx" ON "otp_challenges"("user_id");

-- CreateIndex
CREATE INDEX "approval_rules_vertical_id_idx" ON "approval_rules"("vertical_id");

-- CreateIndex
CREATE INDEX "approval_rules_approver_role_id_idx" ON "approval_rules"("approver_role_id");

-- CreateIndex
CREATE INDEX "approval_requests_entity_type_entity_id_idx" ON "approval_requests"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "approval_requests_status_approver_id_idx" ON "approval_requests"("status", "approver_id");

-- CreateIndex
CREATE INDEX "approval_requests_requested_by_id_idx" ON "approval_requests"("requested_by_id");

-- CreateIndex
CREATE INDEX "approval_requests_approver_id_idx" ON "approval_requests"("approver_id");

-- CreateIndex
CREATE INDEX "locations_pin_idx" ON "locations"("pin");

-- CreateIndex
CREATE UNIQUE INDEX "locations_name_state_key" ON "locations"("name", "state");

-- CreateIndex
CREATE INDEX "pincodes_pin_idx" ON "pincodes"("pin");

-- CreateIndex
CREATE UNIQUE INDEX "pincodes_pin_office_name_key" ON "pincodes"("pin", "office_name");

-- CreateIndex
CREATE INDEX "routes_destination_id_idx" ON "routes"("destination_id");

-- CreateIndex
CREATE INDEX "routes_return_route_id_idx" ON "routes"("return_route_id");

-- CreateIndex
CREATE UNIQUE INDEX "routes_origin_id_destination_id_key" ON "routes"("origin_id", "destination_id");

-- CreateIndex
CREATE INDEX "route_stops_location_id_idx" ON "route_stops"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_stops_route_id_seq_key" ON "route_stops"("route_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_types_category_name_key" ON "vehicle_types"("category", "name");

-- CreateIndex
CREATE UNIQUE INDEX "clients_code_key" ON "clients"("code");

-- CreateIndex
CREATE UNIQUE INDEX "clients_gstin_key" ON "clients"("gstin");

-- CreateIndex
CREATE INDEX "clients_city_id_idx" ON "clients"("city_id");

-- CreateIndex
CREATE INDEX "clients_account_owner_id_idx" ON "clients"("account_owner_id");

-- CreateIndex
CREATE INDEX "client_contacts_client_id_idx" ON "client_contacts"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "reason_codes_type_code_key" ON "reason_codes"("type", "code");

-- CreateIndex
CREATE UNIQUE INDEX "settings_key_scope_scope_id_key" ON "settings"("key", "scope", "scope_id");

-- CreateIndex
CREATE UNIQUE INDEX "feature_flags_key_key" ON "feature_flags"("key");

-- CreateIndex
CREATE UNIQUE INDEX "file_objects_storage_key_key" ON "file_objects"("storage_key");

-- CreateIndex
CREATE INDEX "file_objects_entity_type_entity_id_idx" ON "file_objects"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_code_key" ON "vendors"("code");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_gstin_key" ON "vendors"("gstin");

-- CreateIndex
CREATE INDEX "vendors_type_status_idx" ON "vendors"("type", "status");

-- CreateIndex
CREATE INDEX "vendors_base_location_id_idx" ON "vendors"("base_location_id");

-- CreateIndex
CREATE INDEX "vendors_onboarding_branch_id_idx" ON "vendors"("onboarding_branch_id");

-- CreateIndex
CREATE INDEX "vendors_approved_by_id_idx" ON "vendors"("approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_contacts_mobile_key" ON "vendor_contacts"("mobile");

-- CreateIndex
CREATE INDEX "vendor_contacts_vendor_id_idx" ON "vendor_contacts"("vendor_id");

-- CreateIndex
CREATE INDEX "owner_broker_links_broker_id_idx" ON "owner_broker_links"("broker_id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_broker_links_owner_id_broker_id_key" ON "owner_broker_links"("owner_id", "broker_id");

-- CreateIndex
CREATE INDEX "vendor_routes_vendor_id_idx" ON "vendor_routes"("vendor_id");

-- CreateIndex
CREATE INDEX "vendor_routes_route_id_idx" ON "vendor_routes"("route_id");

-- CreateIndex
CREATE INDEX "vendor_routes_origin_region_id_idx" ON "vendor_routes"("origin_region_id");

-- CreateIndex
CREATE INDEX "vendor_routes_dest_region_id_idx" ON "vendor_routes"("dest_region_id");

-- CreateIndex
CREATE INDEX "vendor_routes_approved_branch_id_idx" ON "vendor_routes"("approved_branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_reg_no_key" ON "vehicles"("reg_no");

-- CreateIndex
CREATE INDEX "vehicles_vehicle_type_id_idx" ON "vehicles"("vehicle_type_id");

-- CreateIndex
CREATE INDEX "vehicles_owner_vendor_id_idx" ON "vehicles"("owner_vendor_id");

-- CreateIndex
CREATE INDEX "vehicles_arranged_by_vendor_id_idx" ON "vehicles"("arranged_by_vendor_id");

-- CreateIndex
CREATE INDEX "vehicles_home_branch_id_idx" ON "vehicles"("home_branch_id");

-- CreateIndex
CREATE INDEX "vehicles_current_location_id_idx" ON "vehicles"("current_location_id");

-- CreateIndex
CREATE INDEX "drivers_mobile_idx" ON "drivers"("mobile");

-- CreateIndex
CREATE INDEX "drivers_vendor_id_idx" ON "drivers"("vendor_id");

-- CreateIndex
CREATE INDEX "drivers_home_branch_id_idx" ON "drivers"("home_branch_id");

-- CreateIndex
CREATE INDEX "own_fleet_status_logs_vehicle_id_from_at_idx" ON "own_fleet_status_logs"("vehicle_id", "from_at" DESC);

-- CreateIndex
CREATE INDEX "own_fleet_status_logs_location_id_idx" ON "own_fleet_status_logs"("location_id");

-- CreateIndex
CREATE INDEX "own_fleet_status_logs_driver_id_idx" ON "own_fleet_status_logs"("driver_id");

-- CreateIndex
CREATE INDEX "blacklist_entries_entity_type_entity_id_active_idx" ON "blacklist_entries"("entity_type", "entity_id", "active");

-- CreateIndex
CREATE INDEX "blacklist_entries_reason_id_idx" ON "blacklist_entries"("reason_id");

-- CreateIndex
CREATE INDEX "blacklist_entries_evidence_file_id_idx" ON "blacklist_entries"("evidence_file_id");

-- CreateIndex
CREATE INDEX "blacklist_entries_requested_by_id_idx" ON "blacklist_entries"("requested_by_id");

-- CreateIndex
CREATE INDEX "blacklist_entries_approved_by_id_idx" ON "blacklist_entries"("approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "enquiries_number_key" ON "enquiries"("number");

-- CreateIndex
CREATE INDEX "enquiries_status_branch_id_idx" ON "enquiries"("status", "branch_id");

-- CreateIndex
CREATE INDEX "enquiries_owner_id_status_idx" ON "enquiries"("owner_id", "status");

-- CreateIndex
CREATE INDEX "enquiries_client_id_created_at_idx" ON "enquiries"("client_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "enquiries_client_contact_id_idx" ON "enquiries"("client_contact_id");

-- CreateIndex
CREATE INDEX "enquiries_branch_id_idx" ON "enquiries"("branch_id");

-- CreateIndex
CREATE INDEX "enquiries_source_email_thread_id_idx" ON "enquiries"("source_email_thread_id");

-- CreateIndex
CREATE INDEX "enquiries_rate_sent_by_id_idx" ON "enquiries"("rate_sent_by_id");

-- CreateIndex
CREATE INDEX "enquiries_reason_id_idx" ON "enquiries"("reason_id");

-- CreateIndex
CREATE INDEX "enquiry_lines_route_id_idx" ON "enquiry_lines"("route_id");

-- CreateIndex
CREATE INDEX "enquiry_lines_vehicle_type_id_idx" ON "enquiry_lines"("vehicle_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "enquiry_lines_enquiry_id_line_no_key" ON "enquiry_lines"("enquiry_id", "line_no");

-- CreateIndex
CREATE UNIQUE INDEX "placements_number_key" ON "placements"("number");

-- CreateIndex
CREATE INDEX "placements_status_branch_id_idx" ON "placements"("status", "branch_id");

-- CreateIndex
CREATE INDEX "placements_owner_id_status_idx" ON "placements"("owner_id", "status");

-- CreateIndex
CREATE INDEX "placements_route_id_vehicle_type_id_created_at_idx" ON "placements"("route_id", "vehicle_type_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "placements_enquiry_id_idx" ON "placements"("enquiry_id");

-- CreateIndex
CREATE INDEX "placements_client_id_idx" ON "placements"("client_id");

-- CreateIndex
CREATE INDEX "placements_branch_id_idx" ON "placements"("branch_id");

-- CreateIndex
CREATE INDEX "placements_vehicle_type_id_idx" ON "placements"("vehicle_type_id");

-- CreateIndex
CREATE INDEX "placements_reason_id_idx" ON "placements"("reason_id");

-- CreateIndex
CREATE INDEX "placements_source_email_thread_id_idx" ON "placements"("source_email_thread_id");

-- CreateIndex
CREATE INDEX "placement_allocations_vendor_id_status_idx" ON "placement_allocations"("vendor_id", "status");

-- CreateIndex
CREATE INDEX "placement_allocations_vehicle_id_idx" ON "placement_allocations"("vehicle_id");

-- CreateIndex
CREATE INDEX "placement_allocations_driver_id_idx" ON "placement_allocations"("driver_id");

-- CreateIndex
CREATE INDEX "placement_allocations_quote_id_idx" ON "placement_allocations"("quote_id");

-- CreateIndex
CREATE INDEX "placement_allocations_confirmed_by_id_idx" ON "placement_allocations"("confirmed_by_id");

-- CreateIndex
CREATE INDEX "placement_allocations_back_out_reason_id_idx" ON "placement_allocations"("back_out_reason_id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_allocations_placement_id_line_no_key" ON "placement_allocations"("placement_id", "line_no");

-- CreateIndex
CREATE INDEX "requirement_recipients_vendor_id_created_at_idx" ON "requirement_recipients"("vendor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "requirement_recipients_branch_id_idx" ON "requirement_recipients"("branch_id");

-- CreateIndex
CREATE INDEX "requirement_recipients_employee_id_idx" ON "requirement_recipients"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "requirement_recipients_placement_id_vendor_id_key" ON "requirement_recipients"("placement_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "requirement_recipients_enquiry_id_vendor_id_key" ON "requirement_recipients"("enquiry_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_client_request_id_key" ON "quotes"("client_request_id");

-- CreateIndex
CREATE INDEX "quotes_placement_id_status_idx" ON "quotes"("placement_id", "status");

-- CreateIndex
CREATE INDEX "quotes_enquiry_id_status_idx" ON "quotes"("enquiry_id", "status");

-- CreateIndex
CREATE INDEX "quotes_vendor_id_received_at_idx" ON "quotes"("vendor_id", "received_at" DESC);

-- CreateIndex
CREATE INDEX "quotes_enquiry_line_id_idx" ON "quotes"("enquiry_line_id");

-- CreateIndex
CREATE INDEX "quotes_vehicle_type_id_idx" ON "quotes"("vehicle_type_id");

-- CreateIndex
CREATE INDEX "quotes_entered_by_id_idx" ON "quotes"("entered_by_id");

-- CreateIndex
CREATE INDEX "quote_revisions_changed_by_id_idx" ON "quote_revisions"("changed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "quote_revisions_quote_id_revision_no_key" ON "quote_revisions"("quote_id", "revision_no");

-- CreateIndex
CREATE UNIQUE INDEX "quote_tokens_token_hash_key" ON "quote_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "quote_tokens_vendor_id_idx" ON "quote_tokens"("vendor_id");

-- CreateIndex
CREATE INDEX "quote_tokens_enquiry_id_idx" ON "quote_tokens"("enquiry_id");

-- CreateIndex
CREATE INDEX "quote_tokens_placement_id_idx" ON "quote_tokens"("placement_id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_tokens_allocation_id_key" ON "placement_tokens"("allocation_id");

-- CreateIndex
CREATE UNIQUE INDEX "placement_tokens_token_key" ON "placement_tokens"("token");

-- CreateIndex
CREATE INDEX "placement_tokens_placement_id_idx" ON "placement_tokens"("placement_id");

-- CreateIndex
CREATE INDEX "tasks_assignee_id_status_due_at_idx" ON "tasks"("assignee_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "tasks_status_due_at_idx" ON "tasks"("status", "due_at");

-- CreateIndex
CREATE INDEX "tasks_branch_id_status_idx" ON "tasks"("branch_id", "status");

-- CreateIndex
CREATE INDEX "tasks_enquiry_id_idx" ON "tasks"("enquiry_id");

-- CreateIndex
CREATE INDEX "tasks_placement_id_idx" ON "tasks"("placement_id");

-- CreateIndex
CREATE INDEX "tasks_email_thread_id_idx" ON "tasks"("email_thread_id");

-- CreateIndex
CREATE INDEX "tasks_backup_id_idx" ON "tasks"("backup_id");

-- CreateIndex
CREATE INDEX "tasks_acknowledged_by_id_idx" ON "tasks"("acknowledged_by_id");

-- CreateIndex
CREATE INDEX "tasks_pause_reason_id_idx" ON "tasks"("pause_reason_id");

-- CreateIndex
CREATE INDEX "task_escalations_target_employee_id_idx" ON "task_escalations"("target_employee_id");

-- CreateIndex
CREATE INDEX "task_escalations_acknowledged_by_id_idx" ON "task_escalations"("acknowledged_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_escalations_task_id_level_key" ON "task_escalations"("task_id", "level");

-- CreateIndex
CREATE INDEX "task_events_task_id_created_at_idx" ON "task_events"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "rate_history_route_id_vehicle_type_id_placed_at_idx" ON "rate_history"("route_id", "vehicle_type_id", "placed_at" DESC);

-- CreateIndex
CREATE INDEX "rate_history_vendor_id_placed_at_idx" ON "rate_history"("vendor_id", "placed_at" DESC);

-- CreateIndex
CREATE INDEX "rate_history_placement_id_idx" ON "rate_history"("placement_id");

-- CreateIndex
CREATE INDEX "rate_history_allocation_id_idx" ON "rate_history"("allocation_id");

-- CreateIndex
CREATE INDEX "rate_history_vehicle_type_id_idx" ON "rate_history"("vehicle_type_id");

-- CreateIndex
CREATE INDEX "rate_history_branch_id_idx" ON "rate_history"("branch_id");

-- CreateIndex
CREATE INDEX "rate_history_client_id_idx" ON "rate_history"("client_id");

-- CreateIndex
CREATE INDEX "agg_daily_branches_branch_id_idx" ON "agg_daily_branches"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "agg_daily_branches_date_branch_id_key" ON "agg_daily_branches"("date", "branch_id");

-- CreateIndex
CREATE INDEX "agg_daily_vendor_routes_route_id_vehicle_type_id_date_idx" ON "agg_daily_vendor_routes"("route_id", "vehicle_type_id", "date");

-- CreateIndex
CREATE INDEX "agg_daily_vendor_routes_vendor_id_idx" ON "agg_daily_vendor_routes"("vendor_id");

-- CreateIndex
CREATE INDEX "agg_daily_vendor_routes_vehicle_type_id_idx" ON "agg_daily_vendor_routes"("vehicle_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "agg_daily_vendor_routes_date_vendor_id_route_id_vehicle_typ_key" ON "agg_daily_vendor_routes"("date", "vendor_id", "route_id", "vehicle_type_id");

-- CreateIndex
CREATE INDEX "agg_daily_employees_employee_id_idx" ON "agg_daily_employees"("employee_id");

-- CreateIndex
CREATE INDEX "agg_daily_employees_branch_id_idx" ON "agg_daily_employees"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "agg_daily_employees_date_employee_id_key" ON "agg_daily_employees"("date", "employee_id");

-- CreateIndex
CREATE INDEX "agg_daily_funnels_date_branch_id_idx" ON "agg_daily_funnels"("date", "branch_id");

-- CreateIndex
CREATE INDEX "agg_daily_funnels_branch_id_idx" ON "agg_daily_funnels"("branch_id");

-- CreateIndex
CREATE INDEX "agg_daily_funnels_employee_id_idx" ON "agg_daily_funnels"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "scorecards_subject_type_subject_id_period_type_period_start_key" ON "scorecards"("subject_type", "subject_id", "period_type", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_code_language_key" ON "message_templates"("code", "language");

-- CreateIndex
CREATE UNIQUE INDEX "messages_idempotency_key_key" ON "messages"("idempotency_key");

-- CreateIndex
CREATE INDEX "messages_status_created_at_idx" ON "messages"("status", "created_at");

-- CreateIndex
CREATE INDEX "messages_entity_type_entity_id_idx" ON "messages"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "messages_created_at_idx" ON "messages"("created_at");

-- CreateIndex
CREATE INDEX "messages_provider_msg_id_idx" ON "messages"("provider_msg_id");

-- CreateIndex
CREATE INDEX "messages_template_id_idx" ON "messages"("template_id");

-- CreateIndex
CREATE INDEX "messages_recipient_vendor_contact_id_idx" ON "messages"("recipient_vendor_contact_id");

-- CreateIndex
CREATE INDEX "messages_recipient_employee_id_idx" ON "messages"("recipient_employee_id");

-- CreateIndex
CREATE INDEX "messages_fallback_of_id_idx" ON "messages"("fallback_of_id");

-- CreateIndex
CREATE INDEX "wa_conversations_status_assigned_to_id_idx" ON "wa_conversations"("status", "assigned_to_id");

-- CreateIndex
CREATE INDEX "wa_conversations_last_message_at_idx" ON "wa_conversations"("last_message_at" DESC);

-- CreateIndex
CREATE INDEX "wa_conversations_vendor_id_idx" ON "wa_conversations"("vendor_id");

-- CreateIndex
CREATE INDEX "wa_conversations_vendor_contact_id_idx" ON "wa_conversations"("vendor_contact_id");

-- CreateIndex
CREATE INDEX "wa_conversations_assigned_to_id_idx" ON "wa_conversations"("assigned_to_id");

-- CreateIndex
CREATE INDEX "wa_conversations_branch_id_idx" ON "wa_conversations"("branch_id");

-- CreateIndex
CREATE INDEX "wa_conversations_linked_enquiry_id_idx" ON "wa_conversations"("linked_enquiry_id");

-- CreateIndex
CREATE INDEX "wa_conversations_linked_placement_id_idx" ON "wa_conversations"("linked_placement_id");

-- CreateIndex
CREATE UNIQUE INDEX "wa_conversations_phone_number_id_contact_phone_key" ON "wa_conversations"("phone_number_id", "contact_phone");

-- CreateIndex
CREATE UNIQUE INDEX "wa_messages_provider_msg_id_key" ON "wa_messages"("provider_msg_id");

-- CreateIndex
CREATE INDEX "wa_messages_conversation_id_timestamp_idx" ON "wa_messages"("conversation_id", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "wa_messages_media_file_id_idx" ON "wa_messages"("media_file_id");

-- CreateIndex
CREATE INDEX "wa_messages_message_id_idx" ON "wa_messages"("message_id");

-- CreateIndex
CREATE INDEX "wa_messages_sent_by_id_idx" ON "wa_messages"("sent_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "quick_replies_code_language_channel_key" ON "quick_replies"("code", "language", "channel");

-- CreateIndex
CREATE INDEX "webhook_events_status_received_at_idx" ON "webhook_events"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_event_id_key" ON "webhook_events"("provider", "event_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_user_id_event_type_channel_key" ON "notification_preferences"("user_id", "event_type", "channel");

-- CreateIndex
CREATE INDEX "announcement_reads_user_id_idx" ON "announcement_reads"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_reads_announcement_id_user_id_key" ON "announcement_reads"("announcement_id", "user_id");

-- CreateIndex
CREATE INDEX "help_videos_file_id_idx" ON "help_videos"("file_id");

-- CreateIndex
CREATE UNIQUE INDEX "help_videos_screen_key_language_key" ON "help_videos"("screen_key", "language");

-- CreateIndex
CREATE INDEX "client_feedbacks_placement_id_idx" ON "client_feedbacks"("placement_id");

-- CreateIndex
CREATE INDEX "client_feedbacks_client_id_idx" ON "client_feedbacks"("client_id");

-- CreateIndex
CREATE INDEX "follow_ups_owner_id_status_due_at_idx" ON "follow_ups"("owner_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "follow_ups_client_id_idx" ON "follow_ups"("client_id");

-- CreateIndex
CREATE INDEX "follow_ups_enquiry_id_idx" ON "follow_ups"("enquiry_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_accounts_address_key" ON "email_accounts"("address");

-- CreateIndex
CREATE INDEX "email_accounts_owner_employee_id_idx" ON "email_accounts"("owner_employee_id");

-- CreateIndex
CREATE INDEX "email_accounts_branch_id_idx" ON "email_accounts"("branch_id");

-- CreateIndex
CREATE INDEX "email_accounts_vertical_id_idx" ON "email_accounts"("vertical_id");

-- CreateIndex
CREATE INDEX "email_threads_assigned_to_id_status_sla_due_at_idx" ON "email_threads"("assigned_to_id", "status", "sla_due_at");

-- CreateIndex
CREATE INDEX "email_threads_last_message_at_idx" ON "email_threads"("last_message_at" DESC);

-- CreateIndex
CREATE INDEX "email_threads_client_id_idx" ON "email_threads"("client_id");

-- CreateIndex
CREATE INDEX "email_threads_vendor_id_idx" ON "email_threads"("vendor_id");

-- CreateIndex
CREATE INDEX "email_threads_enquiry_id_idx" ON "email_threads"("enquiry_id");

-- CreateIndex
CREATE INDEX "email_threads_placement_id_idx" ON "email_threads"("placement_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_threads_account_id_thread_key_key" ON "email_threads"("account_id", "thread_key");

-- CreateIndex
CREATE INDEX "email_messages_thread_id_occurred_at_idx" ON "email_messages"("thread_id", "occurred_at");

-- CreateIndex
CREATE INDEX "email_messages_message_id_header_idx" ON "email_messages"("message_id_header");

-- CreateIndex
CREATE INDEX "email_messages_sent_by_id_idx" ON "email_messages"("sent_by_id");

-- CreateIndex
CREATE INDEX "email_messages_ai_request_id_idx" ON "email_messages"("ai_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_messages_account_id_provider_msg_id_key" ON "email_messages"("account_id", "provider_msg_id");

-- CreateIndex
CREATE INDEX "email_attachments_message_id_idx" ON "email_attachments"("message_id");

-- CreateIndex
CREATE INDEX "email_attachments_file_id_idx" ON "email_attachments"("file_id");

-- CreateIndex
CREATE INDEX "email_promises_thread_id_idx" ON "email_promises"("thread_id");

-- CreateIndex
CREATE INDEX "email_promises_message_id_idx" ON "email_promises"("message_id");

-- CreateIndex
CREATE INDEX "email_promises_employee_id_idx" ON "email_promises"("employee_id");

-- CreateIndex
CREATE INDEX "email_promises_task_id_idx" ON "email_promises"("task_id");

-- CreateIndex
CREATE INDEX "email_promises_ai_request_id_idx" ON "email_promises"("ai_request_id");

-- CreateIndex
CREATE INDEX "ai_requests_feature_created_at_idx" ON "ai_requests"("feature", "created_at");

-- CreateIndex
CREATE INDEX "ai_requests_provider_created_at_idx" ON "ai_requests"("provider", "created_at");

-- CreateIndex
CREATE INDEX "ai_requests_user_id_idx" ON "ai_requests"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_usage_dailies_date_feature_provider_key" ON "ai_usage_dailies"("date", "feature", "provider");

-- CreateIndex
CREATE INDEX "audit_log_entity_entity_id_at_idx" ON "audit_log"("entity", "entity_id", "at" DESC);

-- CreateIndex
CREATE INDEX "audit_log_actor_id_at_idx" ON "audit_log"("actor_id", "at" DESC);

-- CreateIndex
CREATE INDEX "outboxes_status_available_at_idx" ON "outboxes"("status", "available_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_scope_key_key" ON "idempotency_keys"("scope", "key");

-- CreateIndex
CREATE INDEX "import_batches_type_status_idx" ON "import_batches"("type", "status");

-- CreateIndex
CREATE INDEX "import_batches_file_id_idx" ON "import_batches"("file_id");

-- CreateIndex
CREATE INDEX "import_batches_error_file_id_idx" ON "import_batches"("error_file_id");

-- CreateIndex
CREATE INDEX "import_batches_uploaded_by_id_idx" ON "import_batches"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "import_batches_approved_by_id_idx" ON "import_batches"("approved_by_id");

-- CreateIndex
CREATE INDEX "legacy_sync_logs_entity_started_at_idx" ON "legacy_sync_logs"("entity", "started_at" DESC);

-- CreateIndex
CREATE INDEX "report_schedules_owner_id_idx" ON "report_schedules"("owner_id");

-- AddForeignKey
ALTER TABLE "zones" ADD CONSTRAINT "zones_head_employee_id_fkey" FOREIGN KEY ("head_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regions" ADD CONSTRAINT "regions_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regions" ADD CONSTRAINT "regions_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_working_hours" ADD CONSTRAINT "branch_working_hours_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_coverages" ADD CONSTRAINT "branch_coverages_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_coverages" ADD CONSTRAINT "branch_coverages_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vertical_levels" ADD CONSTRAINT "vertical_levels_vertical_id_fkey" FOREIGN KEY ("vertical_id") REFERENCES "verticals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vertical_levels" ADD CONSTRAINT "vertical_levels_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designations" ADD CONSTRAINT "designations_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designations" ADD CONSTRAINT "designations_vertical_id_fkey" FOREIGN KEY ("vertical_id") REFERENCES "verticals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_vertical_id_fkey" FOREIGN KEY ("vertical_id") REFERENCES "verticals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_designation_id_fkey" FOREIGN KEY ("designation_id") REFERENCES "designations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_home_branch_id_fkey" FOREIGN KEY ("home_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_backup_id_fkey" FOREIGN KEY ("backup_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_delegate_id_fkey" FOREIGN KEY ("delegate_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branches" ADD CONSTRAINT "employee_branches_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branches" ADD CONSTRAINT "employee_branches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_delegate_id_fkey" FOREIGN KEY ("delegate_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_vendor_contact_id_fkey" FOREIGN KEY ("vendor_contact_id") REFERENCES "vendor_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_field_groups" ADD CONSTRAINT "role_field_groups_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_field_groups" ADD CONSTRAINT "role_field_groups_field_group_id_fkey" FOREIGN KEY ("field_group_id") REFERENCES "field_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_vertical_id_fkey" FOREIGN KEY ("vertical_id") REFERENCES "verticals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_rules" ADD CONSTRAINT "approval_rules_approver_role_id_fkey" FOREIGN KEY ("approver_role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_origin_id_fkey" FOREIGN KEY ("origin_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_return_route_id_fkey" FOREIGN KEY ("return_route_id") REFERENCES "routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_account_owner_id_fkey" FOREIGN KEY ("account_owner_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_contacts" ADD CONSTRAINT "client_contacts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_base_location_id_fkey" FOREIGN KEY ("base_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_onboarding_branch_id_fkey" FOREIGN KEY ("onboarding_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_contacts" ADD CONSTRAINT "vendor_contacts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_broker_links" ADD CONSTRAINT "owner_broker_links_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_broker_links" ADD CONSTRAINT "owner_broker_links_broker_id_fkey" FOREIGN KEY ("broker_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_routes" ADD CONSTRAINT "vendor_routes_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_routes" ADD CONSTRAINT "vendor_routes_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_routes" ADD CONSTRAINT "vendor_routes_origin_region_id_fkey" FOREIGN KEY ("origin_region_id") REFERENCES "regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_routes" ADD CONSTRAINT "vendor_routes_dest_region_id_fkey" FOREIGN KEY ("dest_region_id") REFERENCES "regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_routes" ADD CONSTRAINT "vendor_routes_approved_branch_id_fkey" FOREIGN KEY ("approved_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_vendor_id_fkey" FOREIGN KEY ("owner_vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_arranged_by_vendor_id_fkey" FOREIGN KEY ("arranged_by_vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_home_branch_id_fkey" FOREIGN KEY ("home_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_current_location_id_fkey" FOREIGN KEY ("current_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_home_branch_id_fkey" FOREIGN KEY ("home_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "own_fleet_status_logs" ADD CONSTRAINT "own_fleet_status_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "own_fleet_status_logs" ADD CONSTRAINT "own_fleet_status_logs_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "own_fleet_status_logs" ADD CONSTRAINT "own_fleet_status_logs_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blacklist_entries" ADD CONSTRAINT "blacklist_entries_reason_id_fkey" FOREIGN KEY ("reason_id") REFERENCES "reason_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blacklist_entries" ADD CONSTRAINT "blacklist_entries_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blacklist_entries" ADD CONSTRAINT "blacklist_entries_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blacklist_entries" ADD CONSTRAINT "blacklist_entries_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_client_contact_id_fkey" FOREIGN KEY ("client_contact_id") REFERENCES "client_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_source_email_thread_id_fkey" FOREIGN KEY ("source_email_thread_id") REFERENCES "email_threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_rate_sent_by_id_fkey" FOREIGN KEY ("rate_sent_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_reason_id_fkey" FOREIGN KEY ("reason_id") REFERENCES "reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_lines" ADD CONSTRAINT "enquiry_lines_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_lines" ADD CONSTRAINT "enquiry_lines_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_lines" ADD CONSTRAINT "enquiry_lines_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_reason_id_fkey" FOREIGN KEY ("reason_id") REFERENCES "reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_source_email_thread_id_fkey" FOREIGN KEY ("source_email_thread_id") REFERENCES "email_threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_allocations" ADD CONSTRAINT "placement_allocations_back_out_reason_id_fkey" FOREIGN KEY ("back_out_reason_id") REFERENCES "reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_recipients" ADD CONSTRAINT "requirement_recipients_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_recipients" ADD CONSTRAINT "requirement_recipients_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_recipients" ADD CONSTRAINT "requirement_recipients_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_recipients" ADD CONSTRAINT "requirement_recipients_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_recipients" ADD CONSTRAINT "requirement_recipients_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_enquiry_line_id_fkey" FOREIGN KEY ("enquiry_line_id") REFERENCES "enquiry_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_revisions" ADD CONSTRAINT "quote_revisions_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_revisions" ADD CONSTRAINT "quote_revisions_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_tokens" ADD CONSTRAINT "quote_tokens_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_tokens" ADD CONSTRAINT "quote_tokens_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_tokens" ADD CONSTRAINT "quote_tokens_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_tokens" ADD CONSTRAINT "placement_tokens_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement_tokens" ADD CONSTRAINT "placement_tokens_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "placement_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_email_thread_id_fkey" FOREIGN KEY ("email_thread_id") REFERENCES "email_threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_backup_id_fkey" FOREIGN KEY ("backup_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_pause_reason_id_fkey" FOREIGN KEY ("pause_reason_id") REFERENCES "reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_escalations" ADD CONSTRAINT "task_escalations_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_escalations" ADD CONSTRAINT "task_escalations_target_employee_id_fkey" FOREIGN KEY ("target_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_escalations" ADD CONSTRAINT "task_escalations_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_events" ADD CONSTRAINT "task_events_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "placement_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_branches" ADD CONSTRAINT "agg_daily_branches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_vendor_routes" ADD CONSTRAINT "agg_daily_vendor_routes_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_vendor_routes" ADD CONSTRAINT "agg_daily_vendor_routes_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_vendor_routes" ADD CONSTRAINT "agg_daily_vendor_routes_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_employees" ADD CONSTRAINT "agg_daily_employees_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_employees" ADD CONSTRAINT "agg_daily_employees_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_funnels" ADD CONSTRAINT "agg_daily_funnels_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agg_daily_funnels" ADD CONSTRAINT "agg_daily_funnels_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "message_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_vendor_contact_id_fkey" FOREIGN KEY ("recipient_vendor_contact_id") REFERENCES "vendor_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_employee_id_fkey" FOREIGN KEY ("recipient_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_fallback_of_id_fkey" FOREIGN KEY ("fallback_of_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_vendor_contact_id_fkey" FOREIGN KEY ("vendor_contact_id") REFERENCES "vendor_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_linked_enquiry_id_fkey" FOREIGN KEY ("linked_enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversations" ADD CONSTRAINT "wa_conversations_linked_placement_id_fkey" FOREIGN KEY ("linked_placement_id") REFERENCES "placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "wa_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_media_file_id_fkey" FOREIGN KEY ("media_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_sent_by_id_fkey" FOREIGN KEY ("sent_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_videos" ADD CONSTRAINT "help_videos_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_feedbacks" ADD CONSTRAINT "client_feedbacks_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_feedbacks" ADD CONSTRAINT "client_feedbacks_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_owner_employee_id_fkey" FOREIGN KEY ("owner_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_vertical_id_fkey" FOREIGN KEY ("vertical_id") REFERENCES "verticals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "email_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "email_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "email_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_sent_by_id_fkey" FOREIGN KEY ("sent_by_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_ai_request_id_fkey" FOREIGN KEY ("ai_request_id") REFERENCES "ai_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_attachments" ADD CONSTRAINT "email_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "email_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_attachments" ADD CONSTRAINT "email_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_promises" ADD CONSTRAINT "email_promises_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "email_threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_promises" ADD CONSTRAINT "email_promises_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "email_messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_promises" ADD CONSTRAINT "email_promises_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_promises" ADD CONSTRAINT "email_promises_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_promises" ADD CONSTRAINT "email_promises_ai_request_id_fkey" FOREIGN KEY ("ai_request_id") REFERENCES "ai_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_error_file_id_fkey" FOREIGN KEY ("error_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

