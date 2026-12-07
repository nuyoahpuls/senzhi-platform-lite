package cn.senzhi.ai;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai")
public class ModelStatusController {
  private final AiClient inference;

  public ModelStatusController(AiClient inference) {
    this.inference = inference;
  }

  @GetMapping("/models")
  public Map<String, Object> models() {
    return inference.status();
  }
}
