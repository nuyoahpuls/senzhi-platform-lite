package cn.senzhi;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 通知偏好设置与记录（仅保留邮件开关与记录，短信/外部网关已按课设范围精简移除） */
@RestController
@RequestMapping("/api/delivery")
public class Delivery {
  final Accounts users;
  final JdbcTemplate db;

  Delivery(Accounts users, JdbcTemplate db) {
    this.users = users;
    this.db = db;
  }

  @GetMapping
  Values preferences(HttpServletRequest req) {
    Actor a = users.current(req);
    a.requireLogin();
    var rows = db.queryForList("select email_on from delivery_pref where owner_id=?", a.id());
    var events =
        db.queryForList(
            "select o.channel,o.status,o.touched,n.title from notify_outbox o join item n on"
                + " n.id=o.notice_id where n.owner_id=? and o.channel='email' order by o.id desc"
                + " limit 30",
            a.id());
    return Values.of(
        "pref", rows.isEmpty() ? Map.of() : rows.get(0), "emailLive", false, "events", events);
  }

  @Transactional
  @PostMapping
  public Values save(@RequestBody Values v, HttpServletRequest req) {
    Actor a = users.current(req);
    a.requireLogin();
    Problem.check(!v.flag("email") || !a.email().isBlank(), "请先在个人资料中保存邮箱");
    db.update(
        "merge into delivery_pref(owner_id,email_on,sms_on,phone) key(owner_id)"
            + " values(?,?,false,'')",
        a.id(),
        v.flag("email"));
    return Values.of("ok", true);
  }

  static void enqueue(JdbcTemplate db, long notice, long owner) {
    db.update(
        "insert into notify_outbox(notice_id,channel,status) select ?,'email','已记录' from"
            + " delivery_pref where owner_id=? and email_on",
        notice,
        owner);
  }
}
