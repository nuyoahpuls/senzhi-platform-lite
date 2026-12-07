package cn.senzhi;

import jakarta.servlet.http.*;
import java.lang.annotation.*;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.*;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@interface Tracked {}

@Service
public class Audit {
  final JdbcTemplate db;
  // The advice opens a scope per business call. Nested calls restore the enclosing identity.
  private final ThreadLocal<String> execution = new ThreadLocal<>();

  String begin(Actor actor) {
    String previous = execution.get();
    execution.set(actor.role());
    return previous;
  }

  void end(String previous) {
    if (previous == null) execution.remove();
    else execution.set(previous);
  }

  void actingAs(Actor actor, String capacity) {
    if (actor.is("SUPER") && execution.get() != null) execution.set(capacity);
  }

  Audit(JdbcTemplate db) {
    this.db = db;
  }

  void event(Actor a, String action, String kind, Long id, String from, String to, String note) {
    db.update(
        "insert into"
            + " audit_log(actor_id,login_role,acting_role,action_name,object_type,object_id,prev_state,next_state,note)"
            + " values(?,?,?,?,?,?,?,?,?)",
        a.signedIn() ? a.id() : null,
        a.role(),
        a.is("SUPER") && execution.get() != null ? execution.get() : a.role(),
        action,
        kind,
        id,
        from,
        to,
        note == null ? "" : note.substring(0, Math.min(1000, note.length())));
  }
}

@Aspect
@Service
class AuditAspect {
  private final Audit audit;

  AuditAspect(Audit audit) {
    this.audit = audit;
  }

  @Around("@annotation(cn.senzhi.Tracked)")
  public Object around(ProceedingJoinPoint point) throws Throwable {
    Actor a = Actor.guest();
    for (Object arg : point.getArgs()) if (arg instanceof Actor actor) a = actor;
    String previous = audit.begin(a);
    try {
      Object result = point.proceed();
      audit.event(
          a,
          point.getSignature().getName(),
          result instanceof Item record ? record.kind : "接口",
          result instanceof Item i ? i.id : null,
          null,
          result instanceof Item saved && point.getSignature().getName().equals("create") ? saved.state : "成功",
          "");
      return result;
    } catch (Problem e) {
      audit.event(a, point.getSignature().getName(), "接口", null, null, "拒绝", e.getMessage());
      throw e;
    } finally {
      audit.end(previous);
    }
  }
}
