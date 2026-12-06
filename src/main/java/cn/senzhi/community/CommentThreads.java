package cn.senzhi.community;

import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CommentThreads {
  private final NamedParameterJdbcTemplate sql;

  public CommentThreads(NamedParameterJdbcTemplate sql) {
    this.sql = sql;
  }

  private static final String FIELDS =
      """
      select c.comment_id id,c.floor_no,c.root_id,c.reply_to_id,i.created_at,
        case when i.deleted or not i.public_view then null else i.owner_id end author_id,
        case when i.deleted or not i.public_view then null else u.name end author,
        case when i.deleted or not i.public_view then null else cast(i.body as varchar) end body,
        case when t.deleted or not t.public_view then null else tu.name end reply_author
      """;
  private static final String FROM =
      " "
          + """
from community_comment c join item i on i.id=c.comment_id join app_user u on u.id=i.owner_id
left join item t on t.id=c.reply_to_id left join app_user tu on tu.id=t.owner_id
where c.post_id=:post
""";

  public Map<String, Object> page(long post, Long root, int page, int size) {
    var args = new HashMap<String, Object>();
    args.put("post", post);
    String filter;
    if (root == null)
      filter =
          """
          and c.root_id is null and ((not i.deleted and i.public_view) or exists
            (select 1 from community_comment c2 join item i2 on i2.id=c2.comment_id
             where c2.root_id=c.comment_id and not i2.deleted and i2.public_view))
          """;
    else {
      filter = " and c.root_id=:root and not i.deleted and i.public_view";
      args.put("root", root);
    }
    long total = sql.queryForObject("select count(*)" + FROM + filter, args, Long.class);
    page = CommunityFeed.clampPage(page, total, size);
    args.put("size", size);
    args.put("offset", (page - 1) * size);
    var rows =
        sql.queryForList(
            FIELDS
                + ",(select count(*) from community_comment cr join item ir on ir.id=cr.comment_id"
                + " where cr.root_id=c.comment_id and not ir.deleted and ir.public_view)"
                + " reply_count "
                + FROM
                + filter
                + " order by c.comment_id limit :size offset :offset",
            args);
    return Map.of("rows", rows, "total", total, "page", page, "size", size);
  }
}
