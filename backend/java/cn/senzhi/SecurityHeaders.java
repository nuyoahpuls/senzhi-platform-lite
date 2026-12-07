package cn.senzhi;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.net.URI;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class SecurityHeaders extends OncePerRequestFilter {
  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    String path = req.getRequestURI();
    if (path.startsWith("/api") || path.startsWith("/practice")) {
      res.setHeader("Cache-Control", "no-store");
    } else if (!path.startsWith("/ui/") && (path.equals("/") || path.endsWith(".html")
        || path.endsWith(".js") || path.endsWith(".css"))) {
      res.setHeader("Cache-Control", "no-store");
    }
    if (!"GET".equals(req.getMethod()) && !"HEAD".equals(req.getMethod())) {
      String origin = req.getHeader("Origin");
      boolean valid = true;
      if (origin != null) {
        try {
          URI u = URI.create(origin);
          valid =
              req.getScheme().equals(u.getScheme())
                  && req.getHeader("Host").equalsIgnoreCase(u.getRawAuthority());
        } catch (Exception e) {
          valid = false;
        }
      }
      if (!valid
          || ("cross-site".equals(req.getHeader("Sec-Fetch-Site")))
          || (req.getRequestURI().startsWith("/api/") && !"1".equals(req.getHeader("X-Senzhi")))) {
        res.sendError(403, "Origin");
        return;
      }
    }
    chain.doFilter(req, res);
  }
}
