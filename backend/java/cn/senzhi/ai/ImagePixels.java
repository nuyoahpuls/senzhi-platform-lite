package cn.senzhi.ai;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.*;
import java.util.Base64;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.core.io.Resource;

/**
 * Decode an authorized image, bound the visual token budget, and send pixels without names or EXIF.
 */
public final class ImagePixels {
  private static final int MAX_EDGE = 1008;

  private ImagePixels() {}

  public static String encode(Resource resource) throws IOException {
    try (InputStream in = resource.getInputStream();
        ImageInputStream input = ImageIO.createImageInputStream(in)) {
      var readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) throw new IOException("image decoder unavailable");
      ImageReader reader = readers.next();
      try {
        reader.setInput(input, true, true);
        int width = reader.getWidth(0), height = reader.getHeight(0);
        if ((long) width * height > 48_000_000L) throw new IOException("oversized image");
        var params = reader.getDefaultReadParam();
        int sample = Math.max(1, Math.max(width, height) / MAX_EDGE);
        params.setSourceSubsampling(sample, sample, 0, 0);
        BufferedImage source = reader.read(0, params);
        double scale =
            Math.min(1.0, (double) MAX_EDGE / Math.max(source.getWidth(), source.getHeight()));
        int w = Math.max(1, (int) Math.round(source.getWidth() * scale)),
            h = Math.max(1, (int) Math.round(source.getHeight() * scale));
        var image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D canvas = image.createGraphics();
        try {
          canvas.setColor(Color.WHITE);
          canvas.fillRect(0, 0, w, h);
          canvas.setRenderingHint(
              RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
          canvas.drawImage(source, 0, 0, w, h, null);
        } finally {
          canvas.dispose();
          source.flush();
        }
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", bytes);
        image.flush();
        return Base64.getEncoder().encodeToString(bytes.toByteArray());
      } finally {
        reader.dispose();
      }
    }
  }
}
