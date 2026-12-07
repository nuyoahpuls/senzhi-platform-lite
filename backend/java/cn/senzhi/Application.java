package cn.senzhi;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.ServletComponentScan;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;

@SpringBootApplication
@ServletComponentScan
public class Application extends SpringBootServletInitializer {
  public static void main(String[] args) {
    var ctx = new SpringApplicationBuilder(Application.class).initializers(new DemoDatabase()).run(args);
    if (java.util.Arrays.asList(args).contains("--init-only")) ctx.close();
  }

  @Override
  protected SpringApplicationBuilder configure(SpringApplicationBuilder builder) {
    return builder.sources(Application.class).initializers(new DemoDatabase());
  }
}
