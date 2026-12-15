CREATE TABLE reusable_reference_numbers (
  year          SMALLINT UNSIGNED NOT NULL,
  sequence_no   INT UNSIGNED NOT NULL,
  PRIMARY KEY (year, sequence_no)
) ENGINE=InnoDB;
