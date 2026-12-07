package cn.senzhi;

import jakarta.servlet.http.*;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriUtils;

/**
 * 账号页面控制器（Spring MVC + JSP）：
 * 处理登录、注册、找回密码页面的 GET 展示与传统 HTML 表单 POST 提交，无需前端 JS 组装请求。
 */
@Controller
public class AuthPageController {
  private final Accounts accounts;
  private final JdbcTemplate db;

  public AuthPageController(Accounts accounts, JdbcTemplate db) {
    this.accounts = accounts;
    this.db = db;
  }

  /** 读取一条公开带图物种，用于渲染页面左侧的物种配图卡片。 */
  private void populateFeaturedSpecies(Model model) {
    var rows = db.queryForList(
        """
        select i.id, i.title, i.asset_id, cast(i.attrs as varchar) attrs, f.credit
        from item i join asset f on f.id=i.asset_id
        where i.kind='species' and i.public_view and not i.deleted
          and exists(select 1 from local_media lm where lm.asset_id=f.id)
        order by i.updated_at desc, i.id limit 1
        """);
    if (rows.isEmpty()) return;
    var row = rows.get(0);
    model.addAttribute("featuredId", row.get("id"));
    model.addAttribute("featuredTitle", row.get("title"));
    model.addAttribute("featuredAssetId", row.get("asset_id"));
    model.addAttribute("featuredLatin", Values.parse(Objects.toString(row.get("attrs"), "{}")).str("latin"));
    model.addAttribute("featuredCredit", Objects.toString(row.get("credit"), ""));
  }

  @GetMapping({"/auth/login", "/login.html"})
  public String loginPage(
      @RequestParam(defaultValue = "") String next,
      @RequestParam(defaultValue = "") String reset,
      Model model) {
    model.addAttribute("mode", "login");
    model.addAttribute("next", next);
    if ("1".equals(reset)) model.addAttribute("notice", "新密码已保存，请使用新密码登录");
    populateFeaturedSpecies(model);
    return "auth";
  }

  @GetMapping({"/auth/register", "/register.html"})
  public String registerPage(@RequestParam(defaultValue = "") String next, Model model) {
    model.addAttribute("mode", "register");
    model.addAttribute("next", next);
    populateFeaturedSpecies(model);
    return "auth";
  }

  @GetMapping({"/auth/reset", "/reset.html"})
  public String resetPage(@RequestParam(defaultValue = "") String next, Model model) {
    model.addAttribute("mode", "reset");
    model.addAttribute("next", next);
    populateFeaturedSpecies(model);
    return "auth";
  }

  /** 处理登录表单 POST 提交：校验账号密码、建立 HttpSession 并重定向到工作台或原页面。 */
  @PostMapping("/auth/login")
  public String doLogin(
      @RequestParam(defaultValue = "") String login,
      @RequestParam(defaultValue = "") String password,
      @RequestParam(defaultValue = "") String next,
      HttpServletRequest req,
      HttpServletResponse res,
      Model model)
      throws IOException {
    try {
      Problem.check(!login.isBlank(), "请填写账号");
      Problem.check(password.length() >= 8, "密码至少 8 位");
      Actor actor = accounts.login(Values.of("login", login.strip(), "password", password), req);
      if (next.startsWith("/practice/")) {
        res.sendRedirect(next);
        return null;
      }
      String route =
          (!next.isBlank()
                  && !Set.of("login", "register", "reset").contains(next)
                  && !next.startsWith("/"))
              ? next
              : (actor.is("SUPER") ? "overview" : "workspace");
      res.sendRedirect("/#" + UriUtils.encodeFragment(route, StandardCharsets.UTF_8));
      return null;
    } catch (Problem e) {
      model.addAttribute("mode", "login");
      model.addAttribute("error", e.getMessage());
      model.addAttribute("formLogin", login);
      model.addAttribute("next", next);
      populateFeaturedSpecies(model);
      return "auth";
    }
  }

  /** 处理注册表单 POST 提交：创建普通用户账号并展示一次性恢复码。 */
  @PostMapping("/auth/register")
  public String doRegister(
      @RequestParam(defaultValue = "") String login,
      @RequestParam(defaultValue = "") String name,
      @RequestParam(defaultValue = "") String email,
      @RequestParam(defaultValue = "") String password,
      @RequestParam(defaultValue = "") String next,
      Model model) {
    try {
      Problem.check(!login.isBlank(), "请填写账号");
      Problem.check(!name.isBlank(), "请填写姓名");
      Problem.check(password.length() >= 8, "密码至少 8 位");
      Values out =
          accounts.register(
              Values.of(
                  "login", login.strip(),
                  "name", name.strip(),
                  "email", email.strip(),
                  "password", password));
      model.addAttribute("mode", "register");
      model.addAttribute("recoveryCode", out.str("recovery"));
      model.addAttribute("next", next);
      populateFeaturedSpecies(model);
      return "auth";
    } catch (Problem e) {
      model.addAttribute("mode", "register");
      model.addAttribute("error", e.getMessage());
      model.addAttribute("formLogin", login);
      model.addAttribute("formName", name);
      model.addAttribute("formEmail", email);
      model.addAttribute("next", next);
      populateFeaturedSpecies(model);
      return "auth";
    }
  }

  /** 处理重置密码表单 POST 提交：校验恢复码并更新密码。 */
  @PostMapping("/auth/reset")
  public String doReset(
      @RequestParam(defaultValue = "") String login,
      @RequestParam(defaultValue = "") String recovery,
      @RequestParam(defaultValue = "") String password,
      @RequestParam(defaultValue = "") String next,
      HttpServletResponse res,
      Model model)
      throws IOException {
    try {
      Problem.check(!login.isBlank(), "请填写账号");
      Problem.check(!recovery.isBlank(), "请填写恢复码");
      Problem.check(password.length() >= 8, "新密码至少 8 位");
      accounts.reset(
          Values.of("login", login.strip(), "recovery", recovery.strip(), "password", password));
      res.sendRedirect(
          "/auth/login?reset=1"
              + (next.isBlank() ? "" : "&next=" + URLEncoder.encode(next, StandardCharsets.UTF_8)));
      return null;
    } catch (Problem e) {
      model.addAttribute("mode", "reset");
      model.addAttribute("error", e.getMessage());
      model.addAttribute("formLogin", login);
      model.addAttribute("formRecovery", recovery);
      model.addAttribute("next", next);
      populateFeaturedSpecies(model);
      return "auth";
    }
  }
}
