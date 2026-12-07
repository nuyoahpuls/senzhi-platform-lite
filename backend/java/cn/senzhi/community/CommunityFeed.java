package cn.senzhi.community;

import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** Public cards and the member's own reading lists. Moderation uses its own API. */
@Repository
public class CommunityFeed {
  private final NamedParameterJdbcTemplate sql;
  private static final String PUBLISHED = "p.public_view and p.state='已发布'";
  private static final String FROM =
      " "
          + """
          from community_post cp join item p on p.id=cp.post_id join app_user u on u.id=p.owner_id
          """;
  private static final String COLUMNS =
      """
      select p.id, p.title, cast(p.body as varchar) body, p.category, p.state,
             p.version, p.created_at, p.updated_at, p.owner_id, u.name author,
             cp.teaching_example, cp.published_at,
             (select count(*) from user_reaction x
              where x.target_id = p.id and x.reaction_type = 'like') likes,
             (select count(*) from user_reaction x
              where x.target_id = p.id and x.reaction_type = 'bookmark') bookmarks,
             (select count(*)
              from community_comment c
              join item i on i.id = c.comment_id
              where c.post_id = p.id and not i.deleted and i.public_view) comments,
             exists(select 1 from user_reaction x
                    where x.target_id = p.id and x.user_id = :viewer and x.reaction_type = 'like') liked,
             exists(select 1 from user_reaction x
                    where x.target_id = p.id and x.user_id = :viewer and x.reaction_type = 'bookmark') saved
      """;

  public CommunityFeed(NamedParameterJdbcTemplate sql) {
    this.sql = sql;
  }

  public Map<String, Object> page(
      long viewer, String scope, String query, String category, String sort, int page, int size) {
    var args = new HashMap<String, Object>();
    args.put("viewer", viewer);
    String where =
        " where not p.deleted and " + (scope.equals("mine") ? "p.owner_id=:viewer" : PUBLISHED);
    if (scope.equals("saved"))
      where +=
          " and exists(select 1 from user_reaction b where b.target_id=p.id and b.user_id=:viewer"
              + " and b.reaction_type='bookmark')";
    if (!query.isEmpty()) {
      where +=
          " and (locate(lower(:query),lower(p.title))>0 or locate(lower(:query),lower(p.body))>0 or"
              + " locate(lower(:query),lower(u.name))>0)";
      args.put("query", query);
    }
    var topics =
        sql.queryForList(
            "select p.category,count(*) amount"
                + FROM
                + where
                + " group by p.category order by p.category",
            args);
    if (!category.isEmpty()) {
      where += " and p.category=:category";
      args.put("category", category);
    }
    long total = sql.queryForObject("select count(*)" + FROM + where, args, Long.class);
    page = clampPage(page, total, size);
    args.put("size", size);
    args.put("offset", (page - 1) * size);
    String order = sort.equals("popular") ? "likes desc,comments desc," : "";
    var rows =
        sql.queryForList(
            COLUMNS
                + FROM
                + where
                + " order by "
                + order
                + "coalesce(cp.published_at,p.created_at) desc,p.id desc limit :size offset"
                + " :offset",
            args);
    loadMedia(rows);
    return Map.of("rows", rows, "total", total, "page", page, "size", size, "topics", topics);
  }

  public Map<String, Object> post(long viewer, long id) {
    var rows =
        sql.queryForList(
            COLUMNS + FROM + " where p.id=:id and not p.deleted",
            Map.of("viewer", viewer, "id", id));
    if (rows.isEmpty())
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.NOT_FOUND);
    loadMedia(rows);
    return rows.get(0);
  }

  private void loadMedia(List<Map<String, Object>> rows) {
    if (rows.isEmpty()) return;
    var gallery = new LinkedHashMap<Long, List<Map<String, Object>>>();
    for (var row : rows) {
      var media = new ArrayList<Map<String, Object>>();
      gallery.put(((Number) row.get("id")).longValue(), media);
      row.put("media", media);
    }
    var files =
        sql.queryForList(
            """
select m.post_id,a.id,a.filename,a.mime,a.credit,a.source_url from post_media m join asset a on a.id=m.asset_id
where m.post_id in (:ids) order by m.post_id,m.position_no
""",
            Map.of("ids", gallery.keySet()));
    for (var file : files) gallery.get(((Number) file.remove("post_id")).longValue()).add(file);
  }

  static int clampPage(int p, long total, int size) {
    return Math.min(p, Math.max(1, (int) ((total + size - 1) / size)));
  }
}
