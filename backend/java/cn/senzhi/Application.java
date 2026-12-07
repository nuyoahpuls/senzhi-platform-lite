package cn.senzhi;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.ServletComponentScan;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;

/**
 * 平台启动入口：通过 @ServletComponentScan 同时启用原生 Servlet/JSP（如 ObservationServlet）
 * 与 Spring MVC + MyBatis 业务层。
 */
@SpringBootApplication
@ServletComponentScan
public class Application extends SpringBootServletInitializer {
  public static void main(String[] args) {
    var ctx = SpringApplication.run(Application.class, args);
    if (java.util.Arrays.asList(args).contains("--init-only")) ctx.close();
  }

  @Override
  protected SpringApplicationBuilder configure(SpringApplicationBuilder builder) {
    return builder.sources(Application.class);
  }
}
