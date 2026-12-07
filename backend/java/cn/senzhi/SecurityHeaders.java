package cn.senzhi;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 基础响应头过滤器：禁止浏览器缓存接口与受保护 JSP 页面，确保退出登录后无法通过后退继续查看缓存数据。
 */
@Component
public class SecurityHeaders extends OncePerRequestFilter {
  @Override
  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    res.setHeader("X-Content-Type-Options", "nosniff");
    String path = req.getRequestURI();
    if (path.startsWith("/api") || path.startsWith("/practice") || path.startsWith("/auth")) {
      res.setHeader("Cache-Control", "no-store");
    }
    chain.doFilter(req, res);
  }
}
