# 接入图鉴与模型

## 导入与下载图鉴

每行一个 JSON 对象，编码 UTF-8。按父节点在前、子节点在后的顺序排列。所有行必填 `category`（动物或植物）、`rank`（界、门、纲、目、科、属、种）、`latin`、`title` 和 `source`。来源字段可写出处链接、署名和许可。除界外还要填 `parentLatin`、`parentRank`。种必须挂在属下。可选字段有 `body`（介绍）、`habitat`（生境）、`traits`（形态）。

用下面这行理解文件结构。请将自己的已授权数据放在仓库外，换成对应出处，再导入。

```json
{"category":"动物","rank":"界","latin":"Animalia","title":"动物界","source":"填写此次数据采用的出处与许可"}
```

```sh
python scripts/import_catalog.py --check your-catalog.jsonl
python scripts/import_catalog.py your-catalog.jsonl --login admin
python scripts/import_catalog.py https://your-host.example/catalog.zip --login admin
```

`--check` 检查输入结构。正式导入时按提示输入有图鉴管理权限的账号密码，也可通过 `SENZHI_IMPORT_PASSWORD` 提供。通过 `--server` 指定另一个部署地址。脚本先调用 `POST /api/auth/login` 建立会话，再向 `POST /api/catalog/import` 逐行发送对象。请求携带当前会话 Cookie 和 `X-Senzhi: 1`。管理员可直接在 Web 界面查看或编辑结果。

匹配键是类群、等级和学名，学名比较忽略大小写。匹配时整行更新，省略介绍、生境或形态会清空相应字段。每行单独提交，出错会报告行号，修正后可重新运行。界面中的物种数据下载和 `GET /api/catalog.zip` 均导出 `catalog.jsonl`，包含公开分类、学名、介绍和出处。媒体与用户记录独立保存。

## 文本与视觉模型

在启动后端的终端设置 `SENZHI_INFERENCE_URL`（服务根地址）、`SENZHI_TEXT_MODEL` 和/或 `SENZHI_VISION_MODEL`，然后重启。模型名称应与提供方实际返回的名称一致。前端通过 `GET /api/ai/models` 查看可用状态。

- 后端从模型服务的 `GET /api/tags` 的 `models[].name` 获取名称。
- 推理使用 `POST /api/chat`，发送 `model`、`messages`、`stream: false` 及生成参数。视觉消息将经尺寸处理的图片放进 `messages[].images`（Base64），并用 `format` 指定 JSON Schema。
- 模型返回 `{"model":"你的模型名","done":true,"message":{"content":"回答"}}`。视觉模型的 `content` 为符合所请求 Schema 的 JSON **字符串**。物种候选含中文名、学名和 0–100 的整数置信度。目标计数使用 0–1000 的框坐标。可选的 `GET /api/ps` 用于展示运行设备。
- 可以在 [OllamaClient](../src/main/java/cn/senzhi/ai/OllamaClient.java) 替换提供方协议。词条检索和指南关键词匹配可以独立运行。仓库中的 [视觉协议](../src/main/java/cn/senzhi/ai/VisionPrompts.java) 定义任务字段。

## 自定义声音、图像与个体识别

把 `SENZHI_RECOGNITION_URL` 设置为你实现的完整 HTTP POST 地址。服务收到一个 JSON 对象，`content` 是上传附件的 Base64 内容，`mime` 例如 `audio/wav` 或 `image/png`，`category` 可取声音辨识、动物识别、植物识别或动物个体比对。只向你信任的模型服务发送附件。

返回 HTTP 200 和 JSON。声音或物种分类返回模型名和最多三个候选。这里的 `score` 为 0–1。下面使用占位文字演示字段。

```json
{"model":"your-classifier","evidence":"模型提供的判断依据","candidates":[{"name":"候选中文名","latin":"候选学名","score":0.82}]}
```

个体比对返回 `{"model":"your-matcher","individual":"你库中的编号","candidates":[]}`。后端依据已公开图鉴核对名称，把识别任务、候选和复核关系保存在自己数据库内。未配置接口或远端失败时，识别历史会保留失败原因。

## 可选底图

`SENZHI_BASEMAP_FILE` 可指向本机 JSON。对象包含 `attribution`（显示在地图上的来源与许可）和 `features`。每个要素依次是图层类型、名称、经纬度边界框、折线数组。图层类型与绘制规则见 [basemap.js](../src/main/resources/static/basemap.js)。未接入底图时使用坐标、点位及调查区域业务图层。
