CREATE TABLE IF NOT EXISTS bird_recording (
  source_code VARCHAR(64) PRIMARY KEY,
  species_id BIGINT NOT NULL REFERENCES directory_entry(id),
  sample_id BIGINT UNIQUE NOT NULL REFERENCES item(id),
  asset_id BIGINT UNIQUE NOT NULL REFERENCES asset(id),
  sha256 CHAR(64) UNIQUE NOT NULL,
  matched_latin VARCHAR(280) NOT NULL,
  taxonomy_url VARCHAR(800) NOT NULL,
  license_name VARCHAR(80) NOT NULL,
  license_url VARCHAR(800) NOT NULL,
  behavior VARCHAR(350) NOT NULL,
  country VARCHAR(200) NOT NULL,
  recorded_on VARCHAR(100) NOT NULL,
  feature VARCHAR(1250) NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_bird_recording_species ON bird_recording(species_id);
ALTER TABLE bird_recording ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE bird_recording ADD COLUMN IF NOT EXISTS restore_public BOOLEAN NOT NULL DEFAULT FALSE;
