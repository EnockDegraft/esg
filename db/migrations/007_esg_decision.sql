-- Review workflow, phase 3: the ESG decision. See plans/review-workflow.md.

-- The category the ESG Unit settled on. The rules engine's category stays in `category` as the recommendation.
ALTER TABLE applications
  ADD COLUMN approved_category ENUM('A','B','C') NULL AFTER category;

-- What ESG decided or said, on the same history rows as the supervisor's steps.
ALTER TABLE application_reviews
  ADD COLUMN approved_category     ENUM('A','B','C') NULL,
  ADD COLUMN recommended_category  ENUM('A','B','C') NULL,
  ADD COLUMN category_change_reason TEXT NULL,
  ADD COLUMN response              TEXT NULL,
  ADD COLUMN next_step             TEXT NULL,
  ADD COLUMN sent_back_to          ENUM('RM','SUPERVISOR','BOTH') NULL;
