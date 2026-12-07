CREATE TABLE IF NOT EXISTS community_post (
  post_id BIGINT PRIMARY KEY REFERENCES item(id),
  next_floor INTEGER DEFAULT 1 NOT NULL CHECK (next_floor > 0),
  teaching_example BOOLEAN DEFAULT FALSE NOT NULL
);
ALTER TABLE community_post ADD COLUMN IF NOT EXISTS published_at TIMESTAMP;

CREATE TABLE IF NOT EXISTS post_media (
  post_id BIGINT NOT NULL REFERENCES community_post(post_id),
  asset_id BIGINT NOT NULL REFERENCES asset(id),
  position_no INTEGER NOT NULL CHECK (position_no > 0),
  PRIMARY KEY(post_id,asset_id),
  UNIQUE(post_id,position_no)
);

CREATE TABLE IF NOT EXISTS community_comment (
  comment_id BIGINT PRIMARY KEY REFERENCES item(id),
  post_id BIGINT NOT NULL REFERENCES community_post(post_id),
  floor_no INTEGER CHECK(floor_no>0),
  root_id BIGINT,
  reply_to_id BIGINT,
  UNIQUE(post_id,comment_id),
  UNIQUE(post_id,floor_no),
  FOREIGN KEY(post_id,root_id) REFERENCES community_comment(post_id,comment_id),
  FOREIGN KEY(post_id,reply_to_id) REFERENCES community_comment(post_id,comment_id),
  CHECK((floor_no IS NOT NULL AND root_id IS NULL AND reply_to_id IS NULL)
    OR (floor_no IS NULL AND root_id IS NOT NULL AND reply_to_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS ix_comment_thread ON community_comment(post_id,root_id,comment_id);

CREATE TABLE IF NOT EXISTS user_reaction (
  record_id BIGINT PRIMARY KEY REFERENCES item(id),
  user_id BIGINT NOT NULL REFERENCES app_user(id),
  target_id BIGINT NOT NULL REFERENCES item(id),
  reaction_type VARCHAR(16) NOT NULL CHECK(reaction_type IN ('like','favorite','bookmark')),
  UNIQUE(user_id,target_id,reaction_type)
);
CREATE INDEX IF NOT EXISTS ix_reaction_counts ON user_reaction(target_id,reaction_type);
