-- Branches and departments a user can belong to. Fill it with the bank's list (one row per name).
-- IF NOT EXISTS: some environments already created this table by hand with the same columns.
CREATE TABLE IF NOT EXISTS branches (
  id    INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(200) NOT NULL,
  UNIQUE KEY uq_branches_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
