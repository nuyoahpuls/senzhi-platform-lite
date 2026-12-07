package cn.senzhi.ai;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai")
public class ModelStatusController {
  private final OllamaClient inference;

  public ModelStatusController(OllamaClient inference) {
    this.inference = inference;
  }

  @GetMapping("/models")
  public Map<String, Object> models() {
    return inference.status();
  }
}
