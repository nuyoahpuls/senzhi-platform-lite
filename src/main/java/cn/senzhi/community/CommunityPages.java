package cn.senzhi.community;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;

/** Stable browser URLs for opening the forum and sharing a discussion. */
@Controller
public class CommunityPages {
  @GetMapping("/community")
  public String home() {
    return "forward:/index.html";
  }

  @GetMapping("/community/posts/{id}")
  public String permalink(@PathVariable long id) {
    return "redirect:/community#thread/" + id;
  }
}
