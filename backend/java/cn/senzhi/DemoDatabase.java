package cn.senzhi;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.DigestOutputStream;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Properties;
import java.util.zip.GZIPInputStream;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;

final class DemoDatabase implements ApplicationContextInitializer<ConfigurableApplicationContext> {
  @Override
  public void initialize(ConfigurableApplicationContext context) {
    var env = context.getEnvironment();
    Path dir = Path.of(env.getProperty("senzhi.data", "./data")).toAbsolutePath().normalize();
    Path bundle = Path.of("demo/database");
    Path database = dir.resolve("senzhi.mv.db");
    // 自定义数据目录沿用原有建库行为。发布库只在默认演示目录首次启动时还原。
    if (!dir.equals(Path.of("data").toAbsolutePath().normalize()) || Files.exists(database)
        || !Files.isDirectory(bundle)) return;
    try {
      Files.createDirectories(dir);
      try (var channel = FileChannel.open(dir.resolve(".demo-restore.lock"),
               StandardOpenOption.CREATE, StandardOpenOption.WRITE);
           var lock = channel.lock()) {
        if (!Files.exists(database)) restore(bundle, database);
      }
    } catch (Exception e) {
      throw new IllegalStateException("还原演示数据库失败，请检查 demo/database 中的分卷以及磁盘空间", e);
    }
  }

  private static void restore(Path bundle, Path database) throws Exception {
    var manifest = new Properties();
    try (var in = Files.newInputStream(bundle.resolve("manifest.properties"))) {
      manifest.load(in);
    }
    int parts = Integer.parseInt(manifest.getProperty("parts"));
    long expected = Long.parseLong(manifest.getProperty("bytes"));
    if (parts < 1 || parts > 1024 || expected <= 0) throw new IOException("数据库分卷清单无效");
    var sha = MessageDigest.getInstance("SHA-256");
    Path temp = Files.createTempFile(database.getParent(), ".senzhi-restore-", ".tmp");
    try {
      System.out.println("正在从仓库分卷还原演示数据库……");
      long size = 0;
      try (var out = new DigestOutputStream(Files.newOutputStream(temp), sha)) {
        for (int i = 1; i <= parts; i++) {
          Path part = bundle.resolve(String.format(Locale.ROOT, "senzhi-%03d.gz", i));
          try (var in = new GZIPInputStream(Files.newInputStream(part), 131072)) {
            size += in.transferTo(out);
          }
        }
      }
      if (size != expected || !HexFormat.of().formatHex(sha.digest()).equals(manifest.getProperty("sha256")))
        throw new IOException("数据库大小或 SHA-256 校验失败");
      Files.move(temp, database, StandardCopyOption.ATOMIC_MOVE);
    } finally {
      Files.deleteIfExists(temp);
    }
  }
}
