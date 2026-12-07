package cn.senzhi;

import java.util.*;

/** Writes ordered post media and comment threads in the caller's business transaction. */
final class CommunityPublishing {
  private CommunityPublishing() {}

  static void saveMedia(Store st, Actor actor, Item post, Collection<Long> ids) {
    var ordered = new LinkedHashSet<Long>();
    if (post.assetId != null) ordered.add(post.assetId);
    ordered.addAll(ids);
    Problem.check(ordered.size() <= 9, "每篇分享最多附九个文件");
    st.db()
        .update(
            "insert into community_post(post_id) select ? where not exists(select 1 from"
                + " community_post where post_id=?)",
            post.id,
            post.id);
    st.db().update("delete from post_media where post_id=?", post.id);
    st.db().update("delete from attachment where item_id=?", post.id);
    st.attach(actor, post, new ArrayList<>(ordered));
    int position = 0;
    for (long id : ordered)
      st.db()
          .update(
              "insert into post_media(post_id,asset_id,position_no) values(?,?,?)",
              post.id,
              id,
              ++position);
  }

  static void publishRevision(Store st, Item revision, Item original) {
    st.db().update("delete from post_media where post_id=?", original.id);
    st.db()
        .update(
            "insert into post_media(post_id,asset_id,position_no) select ?,asset_id,position_no"
                + " from post_media where post_id=?",
            original.id,
            revision.id);
    st.db().update("delete from attachment where item_id=?", original.id);
    st.db()
        .update(
            "insert into attachment(item_id,asset_id) select ?,asset_id from post_media where"
                + " post_id=?",
            original.id,
            original.id);
  }

  static void comment(Store st, Item row, Long replyTo) {
    // The enclosing operation locks the post, serializing floor allocation and moderation.
    if (replyTo == null) {
      int floor =
          st.db()
              .queryForObject(
                  "select next_floor from community_post where post_id=?",
                  Integer.class,
                  row.parentId);
      st.db()
          .update(
              "insert into community_comment(comment_id,post_id,floor_no) values(?,?,?)",
              row.id,
              row.parentId,
              floor);
      st.db()
          .update(
              "update community_post set next_floor=next_floor+1 where post_id=?", row.parentId);
      return;
    }
    var roots =
        st.db()
            .queryForList(
                """
select coalesce(c.root_id,c.comment_id) from community_comment c
join item i on i.id=c.comment_id join item root on root.id=coalesce(c.root_id,c.comment_id)
where c.comment_id=? and c.post_id=? and not i.deleted and i.public_view and not root.deleted and root.public_view
""",
                Long.class,
                replyTo,
                row.parentId);
    Problem.check(roots.size() == 1, "所回复的评论已移除或不属于本帖");
    st.db()
        .update(
            "insert into community_comment(comment_id,post_id,root_id,reply_to_id) values(?,?,?,?)",
            row.id,
            row.parentId,
            roots.get(0),
            replyTo);
  }

  static void recordReaction(Store st, Item row) {
    st.db()
        .update(
            "insert into user_reaction(record_id,user_id,target_id,reaction_type) values(?,?,?,?)",
            row.id,
            row.ownerId,
            row.parentId,
            row.kind);
  }
}
