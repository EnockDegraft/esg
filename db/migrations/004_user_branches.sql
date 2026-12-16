-- Ties every user, and every application, to a row in `branches`.
-- A branch that still has users or applications cannot be deleted from `branches`.

ALTER TABLE users
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER department,
  ADD CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches (id);

-- users.department (free text) is no longer used by the app. It is kept so nothing is lost.
-- Users whose text does not match a branch name get no branch and pick one again at their next sign-in.
-- Check the result, then drop the column in a later migration.
UPDATE users u JOIN branches b ON b.name = u.department SET u.branch_id = b.id;

-- The branch an application belongs to is the RM's branch when the application was started.
ALTER TABLE applications
  ADD COLUMN branch_id INT UNSIGNED NULL,
  ADD CONSTRAINT fk_applications_branch FOREIGN KEY (branch_id) REFERENCES branches (id),
  ADD KEY ix_applications_branch (branch_id, status);

UPDATE applications a JOIN users u ON u.id = a.rm_user_id SET a.branch_id = u.branch_id;
