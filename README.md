# dsh-babeldoc-pdf-translator

DSH（DeepSeek Harness）插件：用 BabelDOC 做双语 PDF 阅读。只使用 DSH 里已配置的模型渠道，不另填 Key。

## 两个入口

两套阅读器各记各的文档、缩放和已打开页签，不会互相卸载。

- **左侧栏「双语 PDF」**：完整阅读页，只看 PDF，不带中间对话。第一次打开要选定工作目录，以后在设置里更换。
- **会话顶栏或右栏加号里的「双语 PDF」**：PDF 在右侧栏，中间保持当前 DSH 对话。提问用这中间的对话，阅读器里不再嵌一套聊天。

## 阅读

- 工具栏保持一行：目录、布局、全文翻译、下载、菜单。没有页码步进，也没有模型下拉。
- 工具栏下面是已打开 PDF 的页签。右侧加号直接再打开一份。点页签切换，点 × 关闭。
- 布局有六种：左右、右左、上下、下上、只看原文、只看译文。按阅读器各自记住。
- 目录和页面缩略图从页面区域左侧滑出，不盖住工具栏。
- 缩放 50%–800%（矢量重绘，放大保持清晰，并支持直接划词选中与复制文本）。手型拖动和框选放大互斥。刷新把缩放、旋转和滚动恢复默认。
- 设置是居中窗口，不是侧边抽屉。宽度不到 720 时分类在顶部、字段上下排；够 720 时分类在左侧、字段并排。所有分类在同一页里滚动。确定 / 应用才写入偏好，取消丢弃未保存的修改。

## 翻译

- 按批调用 BabelDOC，可停止。每页译文单独落盘，中断后继续不会重复调用模型。
- 打开文档后默认翻译整本，可在设置里关闭。
- 源语言在首次翻译时由当前模型判断并缓存，用户只选目标语言。
- 目录页会自动识别，并修复右对齐页码与点线。
- 下载把已译页和未译原文页合成一份 PDF。

## 安装

本地目录开发先在本目录运行 `npm install`（安装本地托管的 `pdfjs-dist`）。

本机 Desktop profile：

- 界面：**Plugins → Add plugin**，选择本目录
- Agent：`plugin_manager` → `install_bundle`，`target` 为本目录绝对路径

其他 profile：`dsh plugin --profile <profile> add <本地目录或 npm 包名>`。

安装后 `Ctrl+Shift+R`。改了 Host 的 `lib/*.js` 还要重启 DSH，只刷新页面不会加载新的 Host 模块。

## 开发

改完代码先跑一遍检查（`npm install` 会一起装好这些工具）：

```bash
npm run check      # = lint + typecheck + test，提交前跑这个
npm run lint       # ESLint（扁平配置，见 eslint.config.js）
npm run fmt        # Prettier 写回（配置见 .prettierrc.json）
npm run fmt:check  # 只检查不写
npm run typecheck  # tsc --noEmit，检查 Host 一半的 JS 类型
npm run test       # node:test，覆盖 Host 路由边界与 i18n 字典一致性
```

约定：

- 缩进 2 空格、行宽 120、单引号、**不写行尾分号**、换行 LF。`.editorconfig` 与 Prettier 配置一致，编辑器请直接认这两个文件。
- `lib/client.js` 由 DSH 以普通脚本注入，**不能写 `import`**，依赖一律走 `factory(require)`；ESLint 已用 `no-restricted-syntax` 挡住。
- `lib/client.js` 目前不在 `tsc` 检查范围内（React 从 `require` 取得、未标注类型，硬开会一次冒出几百条错误）。拆分它的时候再逐个文件纳入。
- 改完 `lib/client.js` 之外的东西都要重启 DSH 才生效；只改客户端 `Ctrl+Shift+R` 即可。
- `.gitattributes` 已统一 LF。如果历史提交让 `git blame` 被纯格式化提交污染，把那次提交的 SHA 加进 `.git-blame-ignore-revs`，再执行 `git config blame.ignoreRevsFile .git-blame-ignore-revs`。

## 首次使用

1. 打开阅读器 → 设置 → **环境** → **安装依赖**。插件在 `DSH_HOME/babeldoc/venv` 创建虚拟环境，并安装 `babeldoc pymupdf openai httpx peewee`。首次需要联网，可能要数分钟到十几分钟。不会改系统 Python。
2. 设置 → **翻译**，选择 DSH 模型渠道里的模型。
3. 页签条右侧的加号，或欢迎页的「打开」，选择 PDF。

## 数据放在哪

译文和文档数据默认在：

```text
DSH_HOME/babeldoc/
  venv/
  docs/<内容哈希前 16 位>/
    original.pdf
    meta.json
    pages/pN.<语言>.pdf
    merged/<语言>.pdf
  tmp/
  logs/
```

`DSH_HOME` 未设置时就是用户主目录下的 `.dsh`。本机默认是 `C:\Users\<用户>\.dsh\babeldoc`。行配置里的 `dataDir` 可以改这个目录。

设置里的「工作目录」是另一件事：它把一个文件夹登记成这一个 DSH 工作区，记在浏览器里。它**还没有**把译文文件搬过去。

## 代码结构

Host 侧按职责分层，依赖方向单向（上层 → 下层）：

| 层     | 文件                                                                           | 职责                                                               |
| ------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 入口   | `lib/index.js`                                                                 | 组装服务；注册 `/babeldoc` 路由与清理钩子                          |
| 路由   | `lib/api.js`、`lib/router.js`                                                  | 路由表 + 资源 handler；不写业务规则                                |
| 传输   | `lib/http.js`、`lib/static.js`、`lib/errors.js`                                | JSON/请求体/Range/同源校验；pdfjs 静态资源；统一错误模型           |
| 编排   | `lib/translate.js`、`lib/vision.js`、`lib/bridge.js`                           | 翻译请求前置流程、区域重译、OpenAI 兼容桥                          |
| 领域   | `lib/docs.js`、`lib/jobs.js`、`lib/llm.js`、`lib/python.js`、`lib/babeldoc.js` | 文档存储、任务队列、DSH 模型适配、Python 运行时、BabelDOC CLI 适配 |
| 工具   | `lib/util.js`                                                                  | 与业务无关的纯函数                                                 |
| 客户端 | `lib/client.js`                                                                | 浏览器端阅读器；由 DSH 以单文件脚本注入，不能 `import`             |

依赖规则：

- 只有 `api.js` 知道 HTTP；`docs` / `jobs` / `llm` / `bridge` / `translate` / `vision` 不碰 `req`/`res`。
- 业务模块抛 `AppError`（`lib/errors.js`），`api.js` 最外层统一映射状态码与业务码，不再用错误文案做控制流。
- 所有 Python 调用经 `lib/python.js` 的 `runtime.run()`；BabelDOC 参数与输出解析集中在 `lib/babeldoc.js`。
- 客户端只通过 `API_PATHS` 拼 Host 路由，localStorage 键只在 `KEYS` 定义。

## 工作原理

| 环节   | 实现                                                                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 包形态 | `package.json` 声明 `dsh.bundle.patch` 和 `dsh.client`，`cordis.patch.yml` 插入一行                                                                                                                                                         |
| Host   | 在 `webServer` 上注册 `/babeldoc` 同源 HTTP API。文档由 Node `fs` 管理，Python 用子进程；模块划分见上节                                                                                                                                     |
| Client | 左栏 `main` 页和右栏标签是两套实例                                                                                                                                                                                                          |
| 页面   | Host 通过 `/babeldoc/api/pdfjs/*` 本地托管 `pdfjs-dist`（零 CDN），通过支持 HTTP Range 的 `/docs/:id/pdf` 和 `/docs/:id/page/:page/pdf` 提供原文与单页译文 PDF；浏览器内 `pdf.js` 按可视区按需矢量渲染 Canvas + TextLayer，滑出视口自动回收 |
| 翻译   | `python/babeldoc_run.py` 分批输出，`python/page_cache.py split` 拆回逐页缓存                                                                                                                                                                |
| 脚本   | `python/` 下 5 个入口：`pdf_query.py`（只读：inspect/outline/toc/text）、`page_cache.py`（split/merge）、`patch_page.py`（区域修补）、`fix_toc.py`（目录页排版）、`babeldoc_run.py`（BabelDOC 透传）。公共部分在 `python/_common.py`        |
| 模型   | `/babeldoc/api/llm/<provider>/<model>/v1/chat/completions` 转给 `ctx.llm.stream`。批量请求走 `submit_translations`，`reasoningEffort` 固定 `off`                                                                                            |

客户端的 `ctx.remote` 只挂载构建期选定的 contribution。本插件因此用同源 HTTP，不用运行时 Remote。

## 配置

本插件没有 Config 图形。`cordis.patch.yml` 的行 `config` 可以覆盖：

| 字段          | 默认                | 含义                         |
| ------------- | ------------------- | ---------------------------- |
| `dataDir`     | `DSH_HOME/babeldoc` | 译文和缓存目录               |
| `python`      | 自动探测            | 创建 venv 的基础 Python      |
| `pipIndex`    | 空                  | pip 镜像                     |
| `qps`         | `16`                | 每个 BabelDOC 进程的请求速率 |
| `batchSize`   | `8`                 | 每批页数                     |
| `parallel`    | `3`                 | 并行 BabelDOC 进程数         |
| `maxUploadMB` | `200`               | 单个 PDF 上传上限            |
| `timeoutMs`   | `1200000`           | 单批翻译超时                 |

## 排障

- 依赖安装失败：设置里重试。国内网络可在行配置里写 `pipIndex`。
- 翻译大量回退：BabelDOC 在模型失败时会保留原文。连续失败会整批判失败，原因显示在面板上。
- DSH 模型 401：该渠道在 DSH 里的凭据不可用，与插件无关。
- 加载 PDF 引擎 404：确认已在本目录运行 `npm install`，并彻底退出重启 DSH（含系统托盘）以加载 Host 新路由。
- 日志：`DSH_HOME/babeldoc/logs/`。
- 改码不生效：Host 改动要重启 DSH；客户端改动要 `Ctrl+Shift+R`。

## 限制

- 扫描版 PDF 没有可提取文字，无法翻译。
- 译文版式由 BabelDOC 决定，复杂排版可能错位。
- 极端高倍率放大下 Canvas 有 4096px 单边显存保护上限，避免浏览器爆显存。

## License

MIT
