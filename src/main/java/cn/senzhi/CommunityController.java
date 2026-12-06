package cn.senzhi;

import cn.senzhi.community.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/community")
public class CommunityController {
  private final Store store;
  private final Accounts accounts;
  private final Workflows workflows;
  private final CommunityFeed feed;
  private final CommentThreads threads;

  public CommunityController(
      Store store,
      Accounts accounts,
      Workflows workflows,
      CommunityFeed feed,
      CommentThreads threads) {
    this.store = store;
    this.accounts = accounts;
    this.workflows = workflows;
    this.feed = feed;
    this.threads = threads;
  }

  @GetMapping("/posts")
  Object feed(@RequestParam Map<String, String> params, HttpServletRequest req) {
    var q = new Values(params);
    Actor a = accounts.current(req);
    String scope = q.str("scope");
    Problem.check(Set.of("", "public", "mine", "saved").contains(scope), "未知的社区栏目");
    if (Set.of("mine", "saved").contains(scope)) a.requireLogin();
    return feed.page(
        a.id(),
        scope,
        q.text("q", 120),
        q.text("category", 30),
        q.str("sort"),
        q.integer("page", 1, 1, 1000000),
        q.integer("size", 6, 1, 30));
  }

  @GetMapping("/posts/{id}")
  @Transactional(readOnly = true)
  Object post(@PathVariable long id, HttpServletRequest req) {
    Actor a = accounts.current(req);
    Item item = store.visible(a, id, "post");
    var post = feed.post(a.id(), id);
    Long observation = item.getDetails().id("observationId");
    if (observation != null
        && store.mapper().count(a, Values.of("id", observation, "kind", "observation")) > 0)
      post.put("observationId", observation);
    post.put(
        "canEdit",
        a.signedIn()
            && (item.ownerId == a.id() || a.is("SUPER"))
            && Set.of("草稿", "退回修改", "已发布").contains(item.state));
    post.put("canRemove", store.removable(a, item));
    if ((a.id() == item.ownerId || a.admin()) && "退回修改".equals(item.state)) {
      var reasons =
          store
              .db()
              .queryForList(
                  "select note from audit_log where object_type='post' and object_id=? and"
                      + " next_state='退回修改' order by id desc limit 1",
                  String.class,
                  id);
      if (!reasons.isEmpty()) post.put("reviewNote", reasons.get(0));
    }
    return post;
  }

  @GetMapping("/posts/{id}/comments")
  Object comments(
      @PathVariable long id, @RequestParam Map<String, String> params, HttpServletRequest req) {
    Actor a = accounts.current(req);
    Item p = store.visible(a, id, "post");
    store.expect(p, "已发布");
    Problem.check(p.publicView, "帖子未公开");
    var q = new Values(params);
    return threads.page(
        id, q.id("root"), q.integer("page", 1, 1, 1000000), q.integer("size", 6, 1, 40));
  }

  @PostMapping("/posts/{id}/comments")
  Object addComment(@PathVariable long id, @RequestBody Values body, HttpServletRequest req) {
    body.put("parentId", id);
    return workflows.create(accounts.current(req), "comment", body);
  }

  @PostMapping("/posts/{id}/reactions/{kind}")
  @Transactional
  Object react(
      @PathVariable long id,
      @PathVariable String kind,
      @RequestBody Values change,
      HttpServletRequest req) {
    Actor a = accounts.current(req);
    a.requireLogin();
    Problem.check(Set.of("like", "bookmark").contains(kind), "未知操作");
    Problem.check(change.get("active") instanceof Boolean, "请指定是否选中");
    Item p = store.locked(id);
    if (!"post".equals(p.kind) || !p.publicView || !"已发布".equals(p.state)) throw Problem.missing();
    var existing =
        store
            .db()
            .queryForList(
                "select record_id from user_reaction where user_id=? and target_id=? and"
                    + " reaction_type=?",
                Long.class,
                a.id(),
                id,
                kind);
    if (change.flag("active")) {
      Problem.check(p.publicView && "已发布".equals(p.state), "帖子未公开");
      if (existing.isEmpty()) workflows.create(a, kind, Values.of("parentId", id));
    } else if (!existing.isEmpty()) {
      if (kind.equals("like")) workflows.act(a, id, "unlike", new Values());
      else store.remove(a, kind, existing.get(0));
    }
    return Map.of(
        "active",
        change.flag("active"),
        "count",
        store
            .db()
            .queryForObject(
                "select count(*) from user_reaction where target_id=? and reaction_type=?",
                Integer.class,
                id,
                kind));
  }
}
