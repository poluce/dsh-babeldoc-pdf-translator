# dsh-babeldoc-pdf-translator

DSH（DeepSeek Harness）的 PDF 阅读插件：在 DSH 里打开、查看和检索 PDF，并可选地用 BabelDOC 做双语翻译。只使用 DSH 里已配置的模型渠道，不另填 Key。

> 包名和仓库名保留 `dsh-babeldoc-pdf-translator` 以兼容已有安装；界面标题是「PDF 阅读 / PDF reader」。

## 两个入口

两套阅读器各记各的文档、缩放和已打开页签，不会互相卸载。

- **左侧栏「PDF 阅读」**：完整阅读页，只看 PDF，不带中间对话。第一次打开要选定工作目录，以后在设置里更换。
- **会话顶栏或右栏加号里的「PDF 阅读」**：PDF 在右侧栏，中间保持当前 DSH 对话。提问用这中间的对话，阅读器里不再嵌一套聊天。

## 阅读

- 工具栏保持一行：目录、布局、全文翻译、下载、菜单。没有页码步进，也没有模型下拉。
- 工具栏下面是已打开 PDF 的页签。右侧加号直接再打开一份。点页签切换，点 × 关闭。
- 布局有六种：左右、右左、上下、下上、只看原文、只看译文。按阅读器各自记住。
- 目录和页面缩略图从页面区域左侧滑出，不盖住工具栏。
- 缩放 50%–800%（矢量重绘，放大保持清晰，并支持直接划词选中与复制文本）。手型拖动和框选放大互斥。刷新把缩放、旋转和滚动恢复默认。
- 设置是居中窗口，不是侧边抽屉。宽度不到 720 时分类在顶部、字段上下排；够 720 时分类在左侧、字段并排。所有分类在同一页里滚动。确定 / 应用才写入偏好，取消丢弃未保存的修改。

## 对话工具

阅读器负责显示；同一批已导入的 PDF 也可以由 DSH 对话里的工具直接阅读。工具注册在 Host 的 `ctx.tools` 上，和阅读器共用同一份 `DSH_HOME/babeldoc/docs` 与逐页缓存，不需要先在界面里打开文档。

| 工具          | 作用                                               |
| ------------- | -------------------------------------------------- |
| `pdf_list`    | 列出已导入的 PDF：id、文件名、页数、已缓存译文语言 |
| `pdf_outline` | 读取书签目录（层级、标题、页码）                   |
| `pdf_read`    | 按页读取原文或已缓存译文                           |
| `pdf_search`  | 跨页搜索原文或译文，返回页码与上下文片段           |

- `doc` 用 `pdf_list` 返回的 id，或完整文件名（大小写不敏感，可省略 `.pdf` 后缀）。
- `pdf_read` 默认读前 3 页原文；`pages` 支持 `1-3,5` 和 `all`；`source=translated` + `lang=zh` 读取已缓存的逐页译文，缺译文的页会在 `missingPages` 里列出，不会拿原文冒充。单次最多 20 页、总计约 1.8 万字符；`truncated=true` 时缩小页码范围继续读。
- `pdf_search` 默认搜原文，可切译文；最多返回 20 处匹配；`truncated=true` 表示还有更多。没有对应译文时返回 `noTranslation: true`。
- 工具只读：不会打开阅读器界面，不会修改文档或启动翻译。翻译仍在阅读器里选模型后触发。

## 双语翻译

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
npm run build:client  # 用 esbuild 把 src/client/ 模块打包成 lib/client.js
npm run check         # = 构建校验 + lint + typecheck + test，提交前跑这个
npm run lint          # ESLint（扁平配置，见 eslint.config.js）
npm run fmt           # Prettier 写回（配置见 .prettierrc.json）
npm run fmt:check     # 只检查不写
npm run typecheck     # Host 用 tsconfig.json，客户端源码用 tsconfig.client.json
npm run test          # node:test，覆盖 Host 路由、阅读工具、存储/编排、客户端构建与 i18n 一致性
```

约定：

- 缩进 2 空格、行宽 120、单引号、**不写行尾分号**、换行 LF。`.editorconfig` 与 Prettier 配置一致，编辑器请直接认这两个文件。
- 客户端源码在 `src/client/`，是 ES 模块，由 `scripts/build-client.mjs` 用 esbuild 按 import 依赖图打包成 `lib/client.js`；后者是生成物，不要手改，`npm run check` 会校验它与源码一致。
- 模块之间用显式 `import`/`export`，执行顺序由 import 图决定；`react` 保持 external，由 DSH 的浏览器模块表经 `factory(require)` 提供，其余模块统一从 `./react.js` 取 `h`、`Fragment`、`memo` 和 hooks。
- 客户端源码由 `tsconfig.client.json` 做 `checkJs` 检查（`esnext` / `bundler` 解析、DOM lib、`noUnusedLocals`）；React 类型为 `any`，后续可逐步补 JSDoc。
- 改完 `lib/client.js` 之外的东西都要重启 DSH 才生效；只改客户端时先 `npm run build:client`，再 `Ctrl+Shift+R` 即可。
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

| 层         | 文件                                                                                             | 职责                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 入口       | `lib/index.js`                                                                                   | 组装服务；注册 `/babeldoc` 路由、清理钩子与对话工具                                                                                                                                                 |
| 路由       | `lib/api.js`、`lib/router.js`                                                                    | 路由表 + 资源 handler；不写业务规则                                                                                                                                                                 |
| 传输       | `lib/http.js`、`lib/static.js`、`lib/errors.js`                                                  | JSON/请求体/Range/同源校验；pdfjs 静态资源；统一错误模型                                                                                                                                            |
| 编排       | `lib/translate.js`、`lib/vision.js`、`lib/bridge.js`、`lib/bridge-server.js`                     | 翻译请求前置流程、区域重译、OpenAI 兼容协议适配与仅监听 127.0.0.1 的内部模型桥                                                                                                                      |
| 领域       | `lib/docs.js`、`lib/jobs.js`、`lib/llm.js`、`lib/python.js`、`lib/babeldoc.js`、`lib/reading.js` | 文档存储、任务队列、DSH 模型适配、Python 运行时、BabelDOC CLI 适配、PDF 阅读与检索                                                                                                                  |
| 对话工具   | `lib/tools.js`                                                                                   | DSH 工具定义、参数校验与结果渲染；调用 `reading.js`                                                                                                                                                 |
| 公共       | `lib/util.js`                                                                                    | 与业务无关的纯函数                                                                                                                                                                                  |
| 客户端源码 | `src/client/*.js`                                                                                | 浏览器端阅读器，ES 模块按功能划分：常量、i18n、数据访问（本地存储 + HTTP）、pdf.js 渲染、DSH 壳层（宿主上下文 + 工作目录 + 页签）、图标、导航、设置、页面、区域修补、欢迎页、阅读器、样式、插件注册 |
| 客户端入口 | `lib/client.js`、`scripts/build-client.mjs`                                                      | esbuild 按 import 图把 `src/client/apply.js` 打包成 DSH 注入的单文件 bundle；`--check` 校验生成物是否最新                                                                                           |

依赖规则：

- 浏览器 HTTP 只在 `api.js`（走 DSH webServer，保持默认登录鉴权）；BabelDOC 的 OpenAI 兼容 HTTP 只在 `bridge.js` + `bridge-server.js`（插件自己的 127.0.0.1 内部服务）。`docs` / `jobs` / `llm` / `translate` / `vision` / `reading` / `tools` 不碰 `req`/`res`。
- 业务模块抛 `AppError`（`lib/errors.js`），`api.js` 最外层统一映射状态码与业务码，不再用错误文案做控制流。
- 所有 Python 调用经 `lib/python.js` 的 `runtime.run()`；BabelDOC 参数与输出解析集中在 `lib/babeldoc.js`。
- 阅读器 HTTP 路由与对话工具读同一份 `DocStore` 和逐页缓存；`reading.js` 是它们的共享阅读语义层，工具不另开数据通道。
- 客户端只通过 `API_PATHS` 拼 Host 路由，localStorage 键只在 `KEYS` 定义。
- 客户端模块按功能内聚、依赖单向：`data` 负责本地存储与 HTTP；`pdfjs` 负责 pdf.js 加载、缓存、渲染调度与可见性；`shell` 集中 DSH 集成（宿主上下文、工作目录绑定、页签、打开状态、标题）；`reader` 组合各组件并依赖 `shell`/`data`；`apply` 只做插件导出与槽位注册。模块间顺序由 import 图表达，没有手工顺序表。

## 工作原理

| 环节   | 实现                                                                                                                                                                                                                                            |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 包形态 | `package.json` 声明 `dsh.bundle.patch` 和 `dsh.client`，`cordis.patch.yml` 插入一行                                                                                                                                                             |
| Host   | 在 `webServer` 上注册 `/babeldoc` 同源 HTTP API，在 `ctx.tools` 上注册 PDF 对话工具。文档由 Node `fs` 管理，Python 用子进程；模块划分见上节                                                                                                     |
| Client | 左栏 `main` 页和右栏标签是两套实例                                                                                                                                                                                                              |
| 页面   | Host 通过 `/babeldoc/api/pdfjs/*` 本地托管 `pdfjs-dist`（零 CDN），通过支持 HTTP Range 的 `/docs/:id/pdf` 和 `/docs/:id/page/:page/pdf` 提供原文与单页译文 PDF；浏览器内 `pdf.js` 按可视区按需矢量渲染 Canvas + TextLayer，滑出视口自动回收     |
| 对话   | `lib/tools.js` 把 `pdf_list` / `pdf_outline` / `pdf_read` / `pdf_search` 注册到 `ctx.tools`，文本读取走 `lib/reading.js` 与 `pdf_query.py`，与阅读器共用缓存                                                                                    |
| 翻译   | `python/babeldoc_run.py` 分批输出，`python/page_cache.py split` 拆回逐页缓存                                                                                                                                                                    |
| 脚本   | `python/` 下 5 个入口：`pdf_query.py`（只读：inspect/outline/toc/text/cache_text）、`page_cache.py`（split/merge）、`patch_page.py`（区域修补）、`fix_toc.py`（目录页排版）、`babeldoc_run.py`（BabelDOC 透传）。公共部分在 `python/_common.py` |
| 模型   | BabelDOC 请求插件内部模型桥 `127.0.0.1:<随机端口>/llm/<sessionId>/<provider>/<model>/v1/chat/completions`，转给 `ctx.llm.stream`。会话 id 由 Host 按文档 + 目标语言生成；批量请求走 `submit_translations`，`reasoningEffort` 固定 `off`         |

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
- `Missing session ID` / `session_id_required`（CommandCode）：插件每次模型调用都会传按「文档 + 目标语言」生成的 `sessionId`；`CommandCode-Session-Id` 请求头由独立的 `@local/dsh-commandcode-session` 插件统一注入（不依赖本插件改路由请求头）。若仍报此错，确认该插件已启用，且 profile 里的 `commandcode` 渠道挂在 `llm-pi-ai` 下。
- BabelDOC 日志里出现 `openai.AuthenticationError: Error code: 401`：模型桥已不再走 DSH 的浏览器 webServer，而是插件自己的 127.0.0.1 内部服务（随机端口 + 每次启动的随机 Bearer key）。若仍见 401，先确认 DSH 已重启加载新的 Host 代码。
- 加载 PDF 引擎 404：确认已在本目录运行 `npm install`，并彻底退出重启 DSH（含系统托盘）以加载 Host 新路由。
- 对话里看不到 `pdf_*` 工具：工具由 Host 的 `tools` 服务提供；确认 profile 提供了 `tools` 服务，并在改过 Host JS 后重启 DSH。
- 日志：`DSH_HOME/babeldoc/logs/`。
- 改码不生效：Host 改动要重启 DSH；客户端改动要 `Ctrl+Shift+R`。

## 限制

- 扫描版 PDF 没有可提取文字，无法翻译，也无法被对话工具读取或搜索。
- 对话工具返回文本和匹配片段，不返回页面图像；公式、图表和复杂版式仍以阅读器里的页面显示为准。
- 对话工具是只读的：不打开界面、不改文档、不触发翻译；单次读取/搜索有页数与字符上限，超出时结果标记 `truncated`。
- 译文搜索只覆盖已经缓存了译文的页；没有译文的页不会回退到原文。
- 译文版式由 BabelDOC 决定，复杂排版可能错位。
- 极端高倍率放大下 Canvas 有 4096px 单边显存保护上限，避免浏览器爆显存。

## License

MIT
