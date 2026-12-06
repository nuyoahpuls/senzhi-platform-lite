# 森知 · 野生动植物识别与知识服务平台

森知把物种图鉴、图像与声音识别、专家复核、野外观察和社区记录放进同一套工作流。这个仓库供小组成员阅读和修改，包含浏览器前端、Java Web 后端、安卓客户端和数据库结构。首次启动时，物种、调查记录和媒体库为空。普通账号可以直接注册。

## 本地运行

需要 JDK 17 或 21、Maven 3.9。下面的命令在仓库根目录执行。首次构建会下载 Maven 依赖。

```sh
git clone https://github.com/schrieeeffer/senzhi-platform.git
cd senzhi-platform
mvn package
java -jar target/senzhi.war
```

浏览器打开 <http://127.0.0.1:18690>。注册后请保存界面显示的恢复码。H2 数据库和本机上传保存在 `data/`。停止服务后，把整个目录复制到安全位置即可备份。

首次需要管理图鉴或分派角色时，设置 `SENZHI_ADMIN_PASSWORD`，再启动应用。账号名为 `admin`，初始密码需要 12–128 个字符。PowerShell 可以用下面的方式输入密码。创建成功后可清除这个环境变量，重启不会重置账号密码。

```powershell
$env:SENZHI_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host '初始管理员密码' -AsSecureString)).Password
java -jar target/senzhi.war
```

| 配置 | 用途 | 默认值 |
| --- | --- | --- |
| `SENZHI_PORT`、`SENZHI_BIND` | Web 监听端口和地址 | `18690`、`127.0.0.1` |
| `SENZHI_DATA` | H2 和上传目录 | `./data` |
| `SENZHI_DB_PASSWORD` | H2 文件库密码，创建和重新打开时应一致 | 空，供本机开发 |
| `SENZHI_INFERENCE_URL`、`SENZHI_TEXT_MODEL`、`SENZHI_VISION_MODEL` | Ollama 兼容服务地址及文本、视觉模型名称 | 空 |
| `SENZHI_RECOGNITION_URL` | 声音、图像或个体比对的自定义 HTTP 接口 | 空 |
| `SENZHI_BASEMAP_FILE` | 可选底图 JSON 文件的路径 | 空，地图仍显示坐标及调查图层 |

## 从哪里开始读

| 想修改什么 | 从这里开始 |
| --- | --- |
| 首页、登录、图鉴、工作台 | [前端路由](src/main/resources/static/app.js) 分派页面，[ui.js](src/main/resources/static/ui.js) 统一调用 API，[views](src/main/resources/static/views/) 和 [CSS](src/main/resources/static/css/) 负责界面 |
| 图鉴检索和编辑 | [browse.js](src/main/resources/static/browse.js) → [Api.java](src/main/java/cn/senzhi/Api.java) → [Directory.java](src/main/java/cn/senzhi/Directory.java) |
| 登录、角色和记录可见性 | [Accounts.java](src/main/java/cn/senzhi/Accounts.java)、[Store.java](src/main/java/cn/senzhi/Store.java)、[MyBatis 映射](src/main/resources/mappers/) |
| 识别、检索和多轮对话 | [Knowledge.java](src/main/java/cn/senzhi/Knowledge.java)、[RecognitionGateway.java](src/main/java/cn/senzhi/RecognitionGateway.java)、[ConversationService.java](src/main/java/cn/senzhi/ConversationService.java) |
| 野外任务、点位和观察审核 | [Fieldwork.java](src/main/java/cn/senzhi/Fieldwork.java)、[Workflows.java](src/main/java/cn/senzhi/Workflows.java)、[field-kit.js](src/main/resources/static/field-kit.js) |
| 社区、评论和 JSP 观察页面 | [CommunityController.java](src/main/java/cn/senzhi/CommunityController.java)、[ObservationServlet.java](src/main/java/cn/senzhi/ObservationServlet.java)、[JSP](src/main/webapp/WEB-INF/jsp/) |
| 手机定位、拍照、文件下载 | [MainActivity.java](android/app/src/main/java/cn/senzhi/mobile/MainActivity.java)、[PortalGateway.java](android/app/src/main/java/cn/senzhi/mobile/PortalGateway.java) |

例如，要调整图鉴搜索结果，先在页面中打开「知识」并检索。浏览器开发者工具的网络面板会显示 `GET /api/list/species?q=...`。在 `Api.list` 找到入口，跟进 `Directory.search` 查看筛选、排序和分页。修改后用同一查询检查接口的 `total`、`rows`，再看页面是否显示一致。修改写入逻辑时也要用普通账号复测权限。

## 接入自己的数据和模型

图鉴接收本地 UTF-8 JSONL、本站导出的 ZIP 或自选的 HTTPS 数据地址。导入脚本使用 Python 3 标准库，登录后通过业务接口写入。首页、图鉴搜索、下载包都会读取同一数据库。数据格式、同步方式、模型请求与返回字段见[接入指南](docs/integrations.md)。

## 安卓客户端

安卓端复用 Web 界面，通过 WebView 与原生定位、相机和下载功能交互。在 Android Studio 打开 `android/`，选择本机 Gradle 8.14.3，安装 Android SDK Platform 35 和 Build Tools 35.0.0。也可在配置好 Android SDK 的命令行执行：

```sh
cd android
gradle :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:18690 tcp:18690
```

保持电脑上的后端运行，然后在 USB 调试设备打开应用。连接自建 HTTPS 站点时用 `gradle -PsenzhiBackendUrl=https://your-host.example :app:assembleDebug` 构建，证书须受设备信任。若要启用网页中的 APK 下载，将自己的构建产物复制为 `android/senzhi-field.apk`，从仓库根目录运行后端。

## 组员协作

先 fork 仓库或在有写权限的克隆中创建功能分支。提交 PR 时写明改了哪个业务流程、如何复现和如何验证。项目代码采用 [MIT 许可](LICENSE)。自行导入的物种文本、照片、音频和接入的模型遵循各自许可，导入时请保留来源与署名。
