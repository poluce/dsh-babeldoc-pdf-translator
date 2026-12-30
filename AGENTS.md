# AGENTS.md

给后续改这个插件的代理。先读本文件，再读 `README.md`。不要按记忆恢复已经删掉的界面。

## 产品边界

- 本插件定位是 **PDF 阅读为主、双语翻译为辅**：优先做好 PDF 的显示、导航、检索和阅读体验，翻译是可选增强，不要让翻译入口/设置挤占阅读功能。界面标题是「PDF 阅读 / PDF reader」；包名 `dsh-babeldoc-pdf-translator` 为兼容已有安装保留。
- 只使用 DSH 已配置的模型渠道。不要加自由填写 Key、自定义渠道，或工具栏上的模型下拉。
- 阅读器里不要再嵌聊天栏。提问走中间真正的 DSH 会话。
- 左栏入口打开完整阅读页（`surface: 'page'`），右栏标签是另一份（`surface: 'tab'`）。存储键带 `.page` / `.tab`。不要共用一个实例，不要用 `selectPanel` 把左栏弹去右栏。
- 左栏第一次打开要选定工作目录。这只是把文件夹登记成一个 DSH 工作区，写在 `localStorage` 的 `babeldoc.workspace`。它还不等于译文数据目录。
- 译文默认仍在 `DSH_HOME/babeldoc`（本机即 `%USERPROFILE%\.dsh\babeldoc`）。没有 `dataDir` 配置时不要声称文件已经搬到用户选的工作目录。
- 对话工具是阅读器的只读延伸：面向 DSH 会话提供 `pdf_list` / `pdf_outline` / `pdf_read` / `pdf_search`，读同一份文档存储与逐页缓存；工具不打开界面、不改文档、不触发翻译，也不能选择/切换模型。

## 界面

- 工具栏保持一行，高度 35px，上下 padding 1px。不要页码步进，不要按宽度自动把工具栏折成两行。
- 工具栏下面是已打开 PDF 的胶囊页签。加号是页签后面的细灰加号，不要做成贴在最右边的大按钮。点页签要立刻高亮，不要等请求回来，也不要把点中的页签挪到最前。
- 布局六种：`lr` `rl` `tb` `bt` `orig` `trans`，按 surface 记住。灰是原文，蓝是译文。
- 目录和缩略图从页面区域左侧滑出，不盖工具栏。缩略图是小的整页预览，不是裁切条。
- 缩放 0.5–8，步长 0.1。手型和框选放大互斥。工具栏那个恢复按钮是刷新视图（缩放 1、旋转 0、滚动归零），不要改回旋转。
- 设置是居中窗口。不到 720 用竖版（顶部分类，字段上下排）；够 720 用横版（左侧分类，字段并排）。不要把门槛改成 640 或 960。竖版分类一行放得下就一行，放不下再两行。所有分类在同一块里滚动，不要做成点一下换一页。确定 / 应用才写入偏好。放大时内容区撑满，按钮贴底，不要在按钮下面留空白。

## 代码

- 客户端源码拆在 `src/client/`（ES 模块，按功能划分），由 `scripts/build-client.mjs` 用 esbuild 按 import 依赖图打包成 DSH 实际加载的 `lib/client.js`（生成物，不要手改）；Host 按层拆在 `lib/`：`index.js`（组装）、`api.js` + `router.js`（路由/handler）、`http.js` + `static.js`（传输/静态资源）、`translate.js` + `vision.js` + `bridge.js` + `bridge-server.js`（编排/模型桥）、`docs.js` + `jobs.js` + `llm.js` + `python.js` + `babeldoc.js` + `reading.js`（领域）、`tools.js`（DSH 对话工具）、`errors.js` + `util.js`（公共）。模块地图见 `README.md`「代码结构」。
- 业务模块（docs/jobs/llm/translate/vision/reading/tools）不要碰 `req`/`res`，也不要自己拼 HTTP 状态码；错误一律抛 `lib/errors.js` 的 `httpError` / `AppError`，由 `api.js` 最外层统一映射。不要再按错误消息字符串做控制流。HTTP 只出现在两处：`api.js`（浏览器接口，走 DSH webServer）和 `bridge.js` + `bridge-server.js`（BabelDOC 的 OpenAI 兼容协议与内部模型桥）。
- 新增 Host 文件必须能被 `tsconfig.json` 的 `lib/**/*.js` 覆盖（`lib/client.js` 除外）；客户端模块由 `tsconfig.client.json` 覆盖，新增模块只要被 `src/client/apply.js` 的 import 图引用即可（测试会拒绝孤儿模块）；改模块划分时同步更新 `package.json` 的 `files` 和 `test/python-scripts.test.js` 的扫描范围。
- 页面由浏览器内 `pdf.js` 直接渲染真实 PDF，不再用后端 Python 画 PNG。`pdfjs-dist` 由本插件 `package.json` 自包含声明，经 Host `/babeldoc/api/pdfjs/*` 同源本地托管（零 CDN、不依赖 DSH 私有组件或特定协议），前端通过标准 `fetch` + `Blob URL` 加载模块与 Worker（带同源回退）。原文走支持 HTTP Range 的 `/babeldoc/api/docs/:id/pdf`，译文逐页走 `/babeldoc/api/docs/:id/page/:page/pdf`，阅读器与缩略图均按可视区按需渲染并回收。不要改回后端 PNG，也不要一次预渲染所有页。
- 对话工具在 `lib/index.js` 里通过 `ctx.inject(['tools'], ...)` 用 `ctx.tools.register` 注册；工具名以 `pdf_` 开头，定义与渲染在 `lib/tools.js`，不要直接读文件或另建数据目录。工具的操作语义放在 `lib/reading.js`（定位文档、页码解析、按页取文、搜索），文本最终由 `pdf_query.py` 的 `text` / `cache_text` 从原文和逐页缓存提取；不要绕过 `DocStore`/阅读缓存。`tools` 服务缺失时插件仍可只跑阅读器。
- 工具使用原始 JSON Schema 注册，不经过 `defineTool` 的参数校验；`tools.js` 必须自己校验参数类型/空值，并保证 `execute` 返回的 JSON 满足 `output.schema`；输出要保持在 `READ_PAGE_CHARS` / `READ_TOTAL_CHARS` / `MAX_READ_PAGES` / `MAX_SEARCH_RESULTS` 的界限内并正确标记 `truncated`。新增或改工具名时同步更新 `test/tools.test.js`、`test/host-apply.test.js` 与 AGENTS/README。
- `ctx.remote` 对这个客户端不可用。继续用 `/babeldoc` HTTP。
- 所有 `llm.stream` 调用必须带 `sessionId`（CommandCode 等渠道据此发 `CommandCode-Session-Id`，缺失会 400）。会话身份由 Host 用 `documentSessionId(docId, langOut)` 按「文档 + 目标语言」生成，翻译/探测/源语言识别/区域重译/BabelDOC 批次共用同一个值；不要从客户端或请求体传，也不要随机兜底——`lib/llm.js` 的 `requireSessionId` 会在缺失时直接报错。`CommandCode-Session-Id` 请求头由独立的 `@local/dsh-commandcode-session` 插件通过 `llm-pi-ai/request-headers` 统一注入；本插件只传 `sessionId`，不要在本插件里注册全局 `llm-pi-ai/request-headers` 监听器。新增模型调用不要绕过 `collectStream` / `runGeneration` / `drainStream`。
- BabelDOC 子进程没有浏览器登录态，所以模型桥不放在 DSH 的 webServer 上：`lib/bridge-server.js` 单独起一个只监听 `127.0.0.1` 随机端口的内部 HTTP 服务，`bridgeKey` 每次启动随机生成并通过 `--openai-api-key` 传给 BabelDOC。`/babeldoc` 前缀路由只服务浏览器，保持 DSH 默认登录鉴权；不要再为子进程在 webServer 上加鉴权例外。
- `tabs.register` / `sidebarRightTabs.register` 必须在 `apply` 顶层，不能放进异步回调。`service()` 要同时挡住 `ctx.get` 和属性访问。
- 改 Host JS 后要重启 DSH（工具与路由都属于 Host）。只改客户端源码 `src/client/*.js` 时，先 `npm run build:client` 重新生成 `lib/client.js`，再 `Ctrl+Shift+R` 即可。不要为了验证去另开一个 Web 服务器。
- 改完先跑 `npm run check`（构建校验 + lint + typecheck + test），过不了就别提交。只格式化用 `npm run fmt`，不要手调缩进。
- 风格已由 `.prettierrc.json` / `.editorconfig` / `eslint.config.js` 固定：2 空格、行宽 120、单引号、不写行尾分号、LF。别在文件之间保留两套风格。
- `src/client/*.js` 是 ES 模块，模块之间用显式 `import`/`export`，执行顺序由 import 图决定，不要再维护手工拼接顺序；`react` 保持 external，由 DSH 的浏览器模块表经 `factory(require)` 提供，其余模块统一从 `./react.js` 取 `h`、`Fragment`、`memo` 和 hooks。打包产物 `lib/client.js` 是单入口普通脚本，由 DSH 注入。
- `tsconfig.json` 只检查 Host 一半；客户端源码由 `tsconfig.client.json`（`module: esnext`、`moduleResolution: bundler`、DOM lib、`checkJs`、`noUnusedLocals`）检查。别整体关闭 `checkJs`；ESLint 对客户端模块正常检查 `no-undef`/`no-unused-vars`。

## 不要做

- 不要恢复页内聊天、菜单里的「翻译本页 / 翻译全部」、工具栏模型选择、页码步进。
- 不要把左栏入口改成只开新会话或只绑定目录。它必须仍能作为完整 PDF 阅读页打开。
- 不要把对话工具做成写操作（改文档、删缓存、启动翻译）或界面遥控器；不要让工具依赖模型选择/浏览器偏好。
- 不要为了加工具而另建 PDF 数据目录、复制缓存或绕过 `reading.js` 直接读文件；阅读器和工具必须是同一份文档与缓存。
- 不要把界面重新改回翻译优先（例如把翻译按钮/模型选择放到工具栏主位置）；新增视觉元素先服务阅读/显示。
- 不要提交或推送，除非用户明确要求。
- 不要把 `_test/` 加进 git。那个目录已忽略。
