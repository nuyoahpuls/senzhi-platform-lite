# 森知 · 野生动植物识别与知识服务平台（`senzhi-lite` 精简课设版）

`senzhi-lite` 是原项目 `main` 分支的**精简可读版**，严格保留原项目全部业务功能与前端页面样式，同时面向《Java Web 技术》课程设计进行了以下精简：

- **纯 Java + JSP 传统 Web 流程**：登录 / 注册 / 找回密码改为 Spring MVC + JSP 表单提交（`AuthPageController.java` + `auth.jsp`）；个人观察手记改为纯原生 Servlet + JDBC + JSP 表格（`ObservationServlet.java` + `observations.jsp`）。
- **纯 Java 直连大模型 API**：移除 Python FastAPI 与本地向量检索服务，改为 `AiClient.java` 直接调用兼容 OpenAI 协议的大模型接口；保留 FFmpeg 鸟声特征提取与识别。
- **去除企业级冗余外壳**：移除 `start.js` / `sw.js` 离线服务壳、复杂数据库行锁、重叠区 UUID 令牌与多套部署脚本，保留自动无人机航线生成等全部核心算法并补充中文注释。

> **说明**：为保持仓库轻量化并保护隐私，`senzhi-lite` 分支**仅包含源代码与配置模板**，**不包含**真实 API 密钥、H2 数据库文件、图鉴/引导图片、音频样本、底图及 FFmpeg 运行环境。拉取本分支后，请按下方说明从原项目（`main` 分支）复制所需数据文件即可运行。

---

## 一、需要从原项目复制的数据与素材

假设你的原项目（`main` 分支）目录为 **`<原项目>`**（例如 `senzhi-platform`），当前 `senzhi-lite` 分支目录为 **`<lite项目>`**（例如 `senzhi-platform-lite`）。

请按以下对照表将原项目中的文件或文件夹**原样复制**到 `<lite项目>` 对应位置：

| 类别 | 必须 / 可选 | 原项目源路径（`<原项目>/...`） | 复制到 lite 目标路径（`<lite项目>/...`） | 说明 |
| --- | --- | --- | --- | --- |
| **课程数据库** | **必须** | `data/senzhi.mv.db`（若尚未启动过原项目，见下方分卷解压说明） | `data/senzhi.mv.db` | H2 文件数据库，含 10 万+ 物种、分类树、演示账号与野外任务数据 |
| **上传附件与图片** | **必须** | `data/uploads/`（整个文件夹） | `data/uploads/` | 演示样本照片、观察图片与附件 |
| **图鉴图片资源** | **必须** | `database/atlas-images/`（整个文件夹） | `database/atlas-images/` | 物种图鉴配套图片与压缩包 |
| **野外离线底图** | **必须** | `database/basemaps/`（整个文件夹，含 `course.json`） | `database/basemaps/` | 野外作业地图与离线采集底图数据 |
| **鸟声录音样本** | **必须** | `database/bird-audio/`（整个文件夹） | `database/bird-audio/` | 「知音」鸟声图鉴试听与特征匹配音频 |
| **前端引导/科普图** | **必须** | `frontend/guide/`（整个文件夹） | `frontend/guide/` | 首页、指南与页面展示用的本地图片素材 |
| **FFmpeg 音频环境** | 推荐（测知音必填） | `.runtime/bird-audio/`（整个文件夹） | `.runtime/bird-audio/` | Windows x64 版 FFmpeg，用于鸟声录音转码与频谱提取 |
| **安卓安装包** | 可选 | `android/senzhi-field.apk` | `android/senzhi-field.apk` | 仅需在网页端提供 APK 下载时复制 |

> **提示（如何获取 `data/senzhi.mv.db`）**：
> - 如果你在原项目已经运行过一次 `start-demo.cmd`，原项目里就已经生成了 `data/senzhi.mv.db`，直接复制即可。
> - 如果原项目还没有 `data/senzhi.mv.db`，可以从原项目的 `demo/database/senzhi-001.gz` ~ `senzhi-004.gz` 依次按顺序解压并拼接合并为 `data/senzhi.mv.db`（或先在原项目跑一次 `start-demo.cmd` 自动还原后再复制）。
> - **不需要复制**：原项目的 `database/retrieval-vectors.bin`（旧 Python RAG 向量文件，精简版已不使用）和 `backend/python/`。

### PowerShell 一键复制示例

在 `<原项目>` 和 `<lite项目>` 的上一级目录打开 PowerShell（按你的实际路径修改前两行变量）：

```powershell
$src = "D:\demo\javaweb\senzhi-platform"
$dst = "D:\demo\javaweb\senzhi-platform-lite"

New-Item -ItemType Directory -Force "$dst\data", "$dst\database", "$dst\.runtime", "$dst\frontend" | Out-Null

Copy-Item "$src\data\senzhi.mv.db"          "$dst\data\senzhi.mv.db"          -Force
Copy-Item "$src\data\uploads"               "$dst\data\uploads"               -Recurse -Force
Copy-Item "$src\database\atlas-images"      "$dst\database\atlas-images"      -Recurse -Force
Copy-Item "$src\database\basemaps"          "$dst\database\basemaps"          -Recurse -Force
Copy-Item "$src\database\bird-audio"        "$dst\database\bird-audio"        -Recurse -Force
Copy-Item "$src\frontend\guide"             "$dst\frontend\guide"             -Recurse -Force
Copy-Item "$src\.runtime\bird-audio"        "$dst\.runtime\bird-audio"        -Recurse -Force
```

---

## 二、复制完成后的完整目录结构

复制完上述数据与图片，并配置好大模型 JSON 后，`<lite项目>` 根目录结构应如下所示（标注 **`[需复制]`** 的为从原项目复制过来的数据/素材，标注 **`[需自建]`** 的为本地 API 配置文件）：

```text
senzhi-platform-lite/
├── .runtime/
│   └── bird-audio/             # [需复制] FFmpeg 音频转码运行环境
├── android/                    # 安卓客户端源码（可选放 senzhi-field.apk）
├── backend/
│   ├── java/                   # Java 后端源码（Servlet / Spring MVC / MyBatis / AI）
│   └── resources/              # application.properties、SQL 建表脚本、MyBatis Mapper
├── data/
│   ├── senzhi.mv.db            # [需复制] H2 课程主数据库
│   └── uploads/                # [需复制] 上传的图片与附件
├── database/
│   ├── atlas-images/           # [需复制] 物种图鉴图片资源
│   ├── basemaps/               # [需复制] 野外地图底图（course.json）
│   └── bird-audio/             # [需复制] 鸟声馆藏录音样本
├── demo/
│   └── 演示账号.tsv             # 8 个预置演示角色账号与密码
├── docs/                       # 接入与接口文档
├── frontend/
│   ├── WEB-INF/jsp/            # 纯 JSP 页面（auth.jsp、observations.jsp 等）
│   ├── css/                    # 页面样式表（与原版完全一致）
│   ├── guide/                  # [需复制] 前端引导与展示图片素材
│   ├── pages/                  # 各业务模块 HTML 模板
│   ├── vendor/                 # 前端第三方静态依赖
│   ├── views/                  # 各业务模块前端交互脚本
│   └── index.html              # 平台入口页
├── model-config/
│   ├── text.example.json       # 文字问答配置模板（仓库自带）
│   ├── vision.example.json     # 识图模型配置模板（仓库自带）
│   ├── text.json               # [需自建] 你的文字问答 API 配置（已被 .gitignore 忽略）
│   └── vision.json             # [需自建] 你的视觉模型 API 配置（已被 .gitignore 忽略）
├── scripts/
│   └── import_catalog.py       # 图鉴导入脚本
├── pom.xml                     # Maven 构建配置
├── start-demo.cmd              # Windows 一键启动脚本
└── README.md
```

---

## 三、配置大模型 API（不提交到 Git）

本分支不包含任何 API 密钥。如需体验「知道问答」或大模型识图：

1. 将 `model-config/text.example.json` 复制一份并重命名为 `model-config/text.json`。
2. 打开 `model-config/text.json`，在对应供应商的 `"apiKey": ""` 中填入你自己的 API Key（如 DeepSeek 或任意兼容 OpenAI `chat/completions` 协议的接口）。
3. 如需接入视觉大模型，同理将 `model-config/vision.example.json` 复制为 `model-config/vision.json` 并填写（不配置时，照片识别支持本地特征匹配与模拟结果演示）。

> `model-config/text.json` 和 `model-config/vision.json` 已在 `.gitignore` 中忽略，不会被 Git 提交。

---

## 四、编译与启动

环境要求：**JDK 17 或 21**、**Maven 3.9+**。

1. 在项目根目录编译打包生成 `target/senzhi.war`：
   ```powershell
   mvn package
   ```
2. 启动服务（任选一种）：
   - 双击根目录的 `start-demo.cmd`，或在终端执行 `.\start-demo.cmd`
   - 或直接运行：
     ```powershell
     java -jar target\senzhi.war
     ```
3. 终端出现 `Started Application` 后，浏览器访问：
   - 平台首页：<http://127.0.0.1:18690/>
   - 登录页（纯 JSP）：<http://127.0.0.1:18690/auth/login>
   - 个人观察手记（纯 Servlet + JSP + JDBC）：<http://127.0.0.1:18690/practice/observations>
4. 演示账号见 [demo/演示账号.tsv](demo/演示账号.tsv)。
