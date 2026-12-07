package cn.senzhi;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.*;
import java.util.*;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Service;

/** Content-based nearest-neighbour classifier fitted to this application's labelled collection. */
@Service
public class SpecimenModel {
  private final MediaService media;
  private final Store st;

  record Example(long species, String name, double[] feature) {}

  private final Map<String, List<Example>> library = new HashMap<>();

  SpecimenModel(Store st, MediaService media) {
    this.st = st;
    this.media = media;
  }

  private double[] image(InputStream in) throws IOException {
    BufferedImage im = ImageIO.read(in);
    if (im == null) throw new IOException("不能解码照片");
    double[] bins = new double[4 * 4 * 12];
    float[] hsv = new float[3];
    for (int y = 0; y < 64; y++)
      for (int x = 0; x < 64; x++) {
        int rgb = im.getRGB(x * im.getWidth() / 64, y * im.getHeight() / 64);
        Color.RGBtoHSB((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, hsv);
        int bin =
            hsv[1] < .20 ? 8 + Math.min(3, (int) (hsv[2] * 4)) : Math.min(7, (int) (hsv[0] * 8));
        bins[((y / 16) * 4 + x / 16) * 12 + bin]++;
      }
    return bins;
  }

  private double[] features(Actor a, long id, boolean sound) {
    var response = media.open(a, id);
    try (var in = Objects.requireNonNull(response.getBody()).getInputStream()) {
      if (sound) return BirdAudioFeatures.read(in, String.valueOf(response.getHeaders().getContentType()));
      double[] vector = image(in);
      double sum = 0;
      for (double x : vector) sum += x * x;
      if (sum == 0) throw new IOException("没有可分析的信号");
      for (int i = 0; i < vector.length; i++) vector[i] /= Math.sqrt(sum);
      return vector;
    } catch (Exception e) {
      throw Problem.bad(sound ? "无法提取声音特征，请检查录音格式、时长及是否有声" : "影像无法用于特征提取");
    }
  }

  private synchronized List<Example> training(String group, boolean sound) {
    if (sound) {
      var recordings = BirdRecordings.training(st);
      if (!recordings.isEmpty()) return recordings;
    }
    String key = group + (sound ? "WAV" : "RGB");
    if (library.containsKey(key)) return library.get(key);
    var rows =
        st.db()
            .queryForList(
                """
select p.asset_id,s.id,s.title from item p join item s on s.id=p.species_id
join asset f on f.id=p.asset_id where p.kind='sample' and p.public_view
and not p.deleted and not s.deleted and s.category=? and f.storage like 'guide/%'
and f.mime like ? and (?=false or f.storage like 'guide/sound-%') order by p.id limit 180
""",
                group, sound ? "audio/wav" : "image/%", sound);
    List<Example> data = new ArrayList<>();
    for (var r : rows) {
      try {
        data.add(
            new Example(
                ((Number) r.get("id")).longValue(),
                r.get("title").toString(),
                features(Actor.guest(), ((Number) r.get("asset_id")).longValue(), sound)));
      } catch (Problem ignored) {
      }
    }
    if (data.isEmpty()) throw Problem.conflict("本类别没有可用的标注训练样本");
    library.put(key, List.copyOf(data));
    return data;
  }

  private double score(double[] a, double[] b) {
    double s = 0;
    for (int i = 0; i < a.length; i++) s += a[i] * b[i];
    return Math.min(1, s);
  }

  Values predict(Actor a, long file, String category) {
    boolean sound = category.equals("声音辨识");
    double[] input = features(a, file, sound);
    List<Example> train = training(category.equals("植物识别") ? "植物" : "动物", sound);
    Map<Long, Values> candidates = new HashMap<>();
    for (Example e : train) {
      double sim = score(input, e.feature);
      if (!sound) sim = Math.round(sim * 10000) / 10000.;
      if (!candidates.containsKey(e.species) || candidates.get(e.species).number("score") < sim)
        candidates.put(e.species, Values.of("id", e.species, "name", e.name, "score", sim));
    }
    var ranked =
        candidates.values().stream()
            .sorted(
                Comparator.comparingDouble((Values v) -> v.number("score"))
                    .reversed()
                    .thenComparingLong(v -> v.requireId("id")))
            .limit(3)
            .toList();
    for (Values candidate : ranked) {
      candidate.put("score", Math.round(candidate.number("score") * 10000) / 10000.);
      candidate.put(
          "latin", st.raw(candidate.requireId("id"), "species").getDetails().str("latin"));
    }
    return Values.of(
        "mode",
        "馆藏样本匹配模型",
        "source",
        sound ? "PCM 频带特征与标注声音的余弦相似度" : "分块颜色直方图与标注照片的余弦相似度",
        "trainingCount",
        train.size(),
        "classes",
        candidates.size(),
        "candidates",
        ranked);
  }

  Values matchIndividual(Actor a, long file) {
    double[] input = features(a, file, false);
    double best = -1;
    Item chosen = null;
    for (Item r : st.mapper().list(a, Values.of("kind", "individual", "mine", true), 1000, 0)) {
      if (r.assetId == null || !media.available(r.assetId)) continue;
      double v = score(input, features(a, r.assetId, false));
      if (v > best) {
        best = v;
        chosen = r;
      }
    }
    if (chosen == null) throw Problem.bad("请先在个体样本库登记照片");
    return Values.of(
        "mode",
        "馆藏样本匹配模型",
        "source",
        "在本人登记照片中按视觉特征检索，须人工核对",
        "individual",
        chosen.title,
        "individualId",
        chosen.id,
        "similarity",
        Math.round(best * 10000) / 10000.,
        "speciesId",
        chosen.speciesId);
  }
}
