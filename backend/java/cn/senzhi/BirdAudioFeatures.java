package cn.senzhi;

import java.io.*;
import java.nio.file.*;
import java.util.concurrent.TimeUnit;
import javax.sound.sampled.*;

/** Shared by offline reference indexing and recognition of a user's recording. */
public final class BirdAudioFeatures {
  private static final int RATE = 16000;
  private static final int MAX_PCM = RATE * 2 * 20;
  private static final double[] WINDOW = new double[256];
  private static final double[] COEFFICIENTS = new double[24];

  static {
    for (int i = 0; i < WINDOW.length; i++)
      WINDOW[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (WINDOW.length - 1));
    for (int band = 0; band < COEFFICIENTS.length; band++)
      COEFFICIENTS[band] = 2 * Math.cos(2 * Math.PI * (2 + band * 4) / WINDOW.length);
  }

  private BirdAudioFeatures() {}

  static double[] read(InputStream source, String format) throws IOException {
    Path input = Files.createTempFile("senzhi-bird-", ".audio");
    try {
      Files.copy(source, input, StandardCopyOption.REPLACE_EXISTING);
      return read(input, format);
    } finally {
      Files.deleteIfExists(input);
    }
  }

  public static double[] read(Path input, String format) throws IOException {
    String demuxer =
        switch (format) {
          case "audio/wav", "audio/x-wav", "wav" -> "wav";
          case "audio/mpeg", "mp3" -> "mp3";
          case "audio/mp4", "m4a" -> "mov";
          case "audio/ogg", "ogg" -> "ogg";
          case "audio/flac", "flac" -> "flac";
          case "audio/aac", "aac" -> "aac";
          default -> throw new IOException("不支持的录音编码");
        };
    Path bundled = Path.of(".runtime/bird-audio/bin", System.getProperty("os.name").startsWith("Windows") ? "ffmpeg.exe" : "ffmpeg");
    String decoder =
        System.getenv()
            .getOrDefault(
                "SENZHI_FFMPEG",
                Files.isExecutable(bundled) ? bundled.toAbsolutePath().toString() : "ffmpeg");
    Path pcm = Files.createTempFile("senzhi-bird-", ".pcm");
    try {
      Process process;
      try {
        process =
            new ProcessBuilder(
                    decoder,
                    "-nostdin",
                    "-v",
                    "error",
                    "-protocol_whitelist",
                    "file,pipe",
                    "-threads",
                    "1",
                    "-f",
                    demuxer,
                    "-i",
                    input.toAbsolutePath().toString(),
                    "-map",
                    "0:a:0",
                    "-t",
                    "20",
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "-f",
                    "s16le",
                    "pipe:1")
                .redirectOutput(pcm.toFile())
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start();
      } catch (IOException e) {
        if (demuxer.equals("wav")) return nativeWave(input);
        throw new IOException("声音解码器不可用", e);
      }
      try {
        if (!process.waitFor(30, TimeUnit.SECONDS) || process.exitValue() != 0)
          throw new IOException("录音未能成功解码");
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new IOException("声音处理已中断", e);
      } finally {
        if (process.isAlive()) process.destroyForcibly();
      }
      try (InputStream stream = Files.newInputStream(pcm)) {
        return spectrum(stream.readNBytes(MAX_PCM));
      }
    } finally {
      Files.deleteIfExists(pcm);
    }
  }

  private static double[] nativeWave(Path path) throws IOException {
    try (var original = AudioSystem.getAudioInputStream(path.toFile());
        var pcm =
            AudioSystem.getAudioInputStream(new AudioFormat(RATE, 16, 1, true, false), original)) {
      return spectrum(pcm.readNBytes(MAX_PCM));
    } catch (UnsupportedAudioFileException | IllegalArgumentException e) {
      throw new IOException("WAV 音轨无法解码", e);
    }
  }

  private static double[] spectrum(byte[] bytes) throws IOException {
    if (bytes.length < 512) throw new IOException("录音太短");
    double[] result = new double[COEFFICIENTS.length];
    double[] frame = new double[WINDOW.length];
    for (int off = 0; off + 512 <= bytes.length; off += 2048) {
      for (int i = 0; i < frame.length; i++) {
        int pos = off + 2 * i;
        frame[i] = (short) ((bytes[pos] & 255) | (bytes[pos + 1] << 8)) * WINDOW[i];
      }
      for (int band = 0; band < result.length; band++) {
        double coef = COEFFICIENTS[band], s1 = 0, s2 = 0;
        for (double sample : frame) {
          double next = sample + coef * s1 - s2;
          s2 = s1;
          s1 = next;
        }
        result[band] += Math.log1p(Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coef * s1 * s2)));
      }
    }
    double norm = 0;
    for (double energy : result) norm += energy * energy;
    if (norm == 0) throw new IOException("录音没有可分析的信号");
    norm = Math.sqrt(norm);
    for (int i = 0; i < result.length; i++) result[i] /= norm;
    return result;
  }
}
