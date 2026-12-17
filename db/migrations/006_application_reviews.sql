-- Review workflow, phase 2: what each reviewer did and said. See plans/review-workflow.md.
-- One row per supervisor sign-off or send-back. Phase 3 adds the ESG decision fields.
CREATE TABLE application_reviews (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  application_id  BIGINT UNSIGNED NOT NULL,
  stage           ENUM('SUPERVISOR','ESG') NOT NULL,
  action          ENUM('SIGNED','SENT_BACK','COMPLETED') NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  user_name       VARCHAR(200) NOT NULL,   -- the name as it was when they acted, so history never changes
  comment         TEXT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_reviews_application (application_id, id),
  CONSTRAINT fk_reviews_application FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
