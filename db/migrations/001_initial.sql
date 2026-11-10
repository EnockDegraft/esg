-- ESRM Phase 1 schema. MySQL 8, utf8mb4, InnoDB. Times are stored in UTC.

CREATE TABLE users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ad_username     VARCHAR(64)  NOT NULL,              -- sAMAccountName, lower case
  display_name    VARCHAR(200) NOT NULL,
  email           VARCHAR(254) NULL,
  department      VARCHAR(200) NULL,                  -- business unit / branch from AD
  roles           JSON         NOT NULL,              -- e.g. ["RM"], refreshed from AD groups at each sign-in
  active          BOOLEAN      NOT NULL DEFAULT TRUE,
  last_login_at   DATETIME(3)  NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_ad_username (ad_username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sessions (
  id              CHAR(64)     NOT NULL PRIMARY KEY,  -- SHA-256 of the cookie token; the token itself is never stored
  user_id         BIGINT UNSIGNED NOT NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at      DATETIME(3)  NOT NULL,              -- absolute limit
  ip              VARCHAR(45)  NULL,
  user_agent      VARCHAR(400) NULL,
  KEY ix_sessions_user (user_id),
  KEY ix_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE login_attempts (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username        VARCHAR(64)  NOT NULL,
  ip              VARCHAR(45)  NULL,
  succeeded       BOOLEAN      NOT NULL,
  reason          VARCHAR(40)  NULL,                  -- bad_credentials, no_role, locked, ldap_error
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_attempts_user_time (username, created_at),
  KEY ix_attempts_ip_time (ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE form_versions (
  version         INT UNSIGNED NOT NULL PRIMARY KEY,
  definition      JSON         NOT NULL,
  published_by    VARCHAR(64)  NOT NULL,
  effective_from  DATE         NOT NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE rule_sets (
  version         INT UNSIGNED NOT NULL PRIMARY KEY,
  form_version    INT UNSIGNED NOT NULL,
  rules           JSON         NOT NULL,
  published_by    VARCHAR(64)  NOT NULL,
  effective_from  DATE         NOT NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rule_sets_form FOREIGN KEY (form_version) REFERENCES form_versions (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One form for one credit request. Section 1 fields are real columns because reports filter on them.
CREATE TABLE applications (
  id                        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference_no              VARCHAR(20)  NOT NULL,            -- e.g. ESRM-2026-000123
  status                    ENUM('DRAFT','SUBMITTED','REFERRED') NOT NULL DEFAULT 'DRAFT',
  rm_user_id                BIGINT UNSIGNED NOT NULL,
  form_version              INT UNSIGNED NOT NULL,
  row_version               INT UNSIGNED NOT NULL DEFAULT 1,   -- optimistic locking for autosave

  -- Section 1
  date_of_request           DATE          NULL,
  customer_name             VARCHAR(200)  NULL,
  loan_reference            VARCHAR(60)   NULL,
  account_number            VARCHAR(30)   NULL,
  customer_since_year       SMALLINT UNSIGNED NULL,
  nature_of_business        VARCHAR(400)  NULL,
  sector                    VARCHAR(40)   NULL,              -- option code from the form definition
  sector_other              VARCHAR(200)  NULL,
  business_location         VARCHAR(400)  NULL,
  project_location          VARCHAR(400)  NULL,
  hse_officer               VARCHAR(300)  NULL,
  facility_type             VARCHAR(40)   NULL,
  current_facility_amount   DECIMAL(18,2) NULL,
  existing_exposure         DECIMAL(18,2) NULL,
  total_exposure            DECIMAL(18,2) GENERATED ALWAYS AS (current_facility_amount + existing_exposure) STORED,
  tenor                     VARCHAR(60)   NULL,
  purpose_of_facility       VARCHAR(400)  NULL,
  sdgs                      JSON          NULL,              -- up to 3 SDG codes
  originating_rm            VARCHAR(200)  NULL,
  originating_business_unit VARCHAR(200)  NULL,
  borrower_type             VARCHAR(20)   NULL,              -- EXISTING / NEW

  -- Section 2 and 6
  project_description       TEXT          NULL,
  rm_comments               TEXT          NULL,

  -- Section 8 attestation
  rm_attested               BOOLEAN       NOT NULL DEFAULT FALSE,
  rm_attested_at            DATETIME(3)   NULL,
  supervisor_name           VARCHAR(200)  NULL,
  supervisor_business_unit  VARCHAR(200)  NULL,

  -- Frozen on submit / referral
  rule_set_version          INT UNSIGNED  NULL,
  category                  ENUM('A','B','C') NULL,
  submitted_at              DATETIME(3)   NULL,

  created_at                DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  UNIQUE KEY uq_applications_reference (reference_no),
  KEY ix_applications_rm (rm_user_id, status),
  KEY ix_applications_status_submitted (status, submitted_at),
  KEY ix_applications_sector (sector),
  CONSTRAINT fk_applications_rm FOREIGN KEY (rm_user_id) REFERENCES users (id),
  CONSTRAINT fk_applications_form FOREIGN KEY (form_version) REFERENCES form_versions (version),
  CONSTRAINT fk_applications_rules FOREIGN KEY (rule_set_version) REFERENCES rule_sets (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Sequence for reference numbers, one row per year.
CREATE TABLE reference_counters (
  year            SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
  current_value   INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

-- Answers to sections 3-7, one row per question key.
CREATE TABLE answers (
  application_id  BIGINT UNSIGNED NOT NULL,
  question_key    VARCHAR(64)  NOT NULL,
  value_json      JSON         NULL,
  comment         TEXT         NULL,
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (application_id, question_key),
  CONSTRAINT fk_answers_application FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE attachments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  application_id  BIGINT UNSIGNED NOT NULL,
  doc_type        VARCHAR(40)  NOT NULL,              -- a document code (EPA, ESIA, ...) or EXCLUSION_SCREENING, OTHER
  original_name   VARCHAR(255) NOT NULL,
  stored_path     VARCHAR(500) NOT NULL,              -- relative to the file store root, outside the web root
  mime_type       VARCHAR(100) NOT NULL,
  size_bytes      INT UNSIGNED NOT NULL,
  sha256          CHAR(64)     NOT NULL,
  uploaded_by     BIGINT UNSIGNED NOT NULL,
  uploaded_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at      DATETIME(3)  NULL,
  KEY ix_attachments_application (application_id),
  CONSTRAINT fk_attachments_application FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE,
  CONSTRAINT fk_attachments_user FOREIGN KEY (uploaded_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One row per server evaluation. The row with is_official = TRUE is the frozen result of submit / referral.
CREATE TABLE category_results (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  application_id  BIGINT UNSIGNED NOT NULL,
  rule_set_version INT UNSIGNED NOT NULL,
  form_version    INT UNSIGNED NOT NULL,
  category        ENUM('A','B','C') NULL,
  blocked         BOOLEAN      NOT NULL,
  fired_rules     JSON         NOT NULL,
  missing         JSON         NOT NULL,
  is_official     BOOLEAN      NOT NULL DEFAULT FALSE,
  computed_by     BIGINT UNSIGNED NULL,
  computed_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_results_application (application_id, computed_at),
  CONSTRAINT fk_results_application FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE,
  CONSTRAINT fk_results_rules FOREIGN KEY (rule_set_version) REFERENCES rule_sets (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Written in the same transaction as submit; a background job sends with retries.
CREATE TABLE email_outbox (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  application_id  BIGINT UNSIGNED NOT NULL,
  kind            VARCHAR(30)  NOT NULL,              -- SUBMITTED, REFERRED
  recipients      JSON         NOT NULL,
  subject         VARCHAR(300) NOT NULL,
  body_html       MEDIUMTEXT   NOT NULL,
  pdf_path        VARCHAR(500) NULL,
  status          ENUM('PENDING','SENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',
  attempts        INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_error      TEXT         NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at         DATETIME(3)  NULL,
  KEY ix_outbox_due (status, next_attempt_at),
  CONSTRAINT fk_outbox_application FOREIGN KEY (application_id) REFERENCES applications (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Append-only. The app's database user should have INSERT and SELECT only on this table.
CREATE TABLE audit_log (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at              DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  user_id         BIGINT UNSIGNED NULL,
  username        VARCHAR(64)  NULL,
  action          VARCHAR(60)  NOT NULL,              -- e.g. auth.login, application.create, application.submit
  entity_type     VARCHAR(40)  NULL,
  entity_id       VARCHAR(40)  NULL,
  before_json     JSON         NULL,
  after_json      JSON         NULL,
  ip              VARCHAR(45)  NULL,
  KEY ix_audit_entity (entity_type, entity_id, at),
  KEY ix_audit_user (user_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
