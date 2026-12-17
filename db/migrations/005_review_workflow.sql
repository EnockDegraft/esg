-- Review workflow, phase 1: RM -> supervisor -> ESG. See plans/review-workflow.md.

-- New statuses. SUBMITTED is kept for a moment so existing rows can be moved.
ALTER TABLE applications
  MODIFY status ENUM('DRAFT','SUBMITTED','WITH_SUPERVISOR','WITH_ESG','COMPLETED','REFERRED') NOT NULL DEFAULT 'DRAFT';

-- Everything submitted so far was already emailed to the ESG Unit, so it is now with the ESG Unit.
UPDATE applications SET status = 'WITH_ESG' WHERE status = 'SUBMITTED';

-- The supervisor the RM picked when submitting.
ALTER TABLE applications
  MODIFY status ENUM('DRAFT','WITH_SUPERVISOR','WITH_ESG','COMPLETED','REFERRED') NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN supervisor_user_id BIGINT UNSIGNED NULL AFTER rm_user_id,
  ADD CONSTRAINT fk_applications_supervisor FOREIGN KEY (supervisor_user_id) REFERENCES users (id),
  ADD KEY ix_applications_supervisor (supervisor_user_id, status);

-- The inbox: one row per message for one user.
CREATE TABLE notifications (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id         BIGINT UNSIGNED NOT NULL,
  application_id  BIGINT UNSIGNED NULL,
  message         VARCHAR(300) NOT NULL,
  read_at         DATETIME(3)  NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_notifications_user (user_id, read_at, id),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_notifications_application FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
