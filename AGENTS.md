# AGENTS.md

给后续改这个插件的代理。先读本文件，再读 `README.md`。不要按记忆恢复已经删掉的界面。

## 产品边界

- 只使用 DSH 已配置的模型渠道。不要加自由填写 Key、自定义渠道，或工具栏上的模型下拉。
- 阅读器里不要再嵌聊天栏。提问走中间真正的 DSH 会话。
- 左栏入口打开完整阅读页（`surface: 'page'`），右栏标签是另一份（`surface: 'tab'`）。存储键带 `.page` / `.tab`。不要共用一个实例，不要用 `selectPanel` 把左栏弹去右栏。
- 左栏第一次打开要选定工作目录。这只是把文件夹登记成一个 DSH 工作区，写在 `localStorage` 的 `babeldoc.workspace`。它还不等于译文数据目录。
- 译文默认仍在 `DSH_HOME/babeldoc`（本机即 `%USERPROFILE%\.dsh\babeldoc`）。没有 `dataDir` 配置时不要声称文件已经搬到用户选的工作目录。

## 界面

- 工具栏保持一行，高度 35px，上下 padding 1px。不要页码步进，不要按宽度自动把工具栏折成两行。
- 工具栏下面是已打开 PDF 的胶囊页签。加号是页签后面的细灰加号，不要做成贴在最右边的大按钮。点页签要立刻高亮，不要等请求回来，也不要把点中的页签挪到最前。
- 布局六种：`lr` `rl` `tb` `bt` `orig` `trans`，按 surface 记住。灰是原文，蓝是译文。
- 目录和缩略图从页面区域左侧滑出，不盖工具栏。缩略图是小的整页预览，不是裁切条。
- 缩放 0.5–8，步长 0.1。手型和框选放大互斥。工具栏那个恢复按钮是刷新视图（缩放 1、旋转 0、滚动归零），不要改回旋转。
- 设置是居中窗口。不到 720 用竖版（顶部分类，字段上下排）；够 720 用横版（左侧分类，字段并排）。不要把门槛改成 640 或 960。竖版分类一行放得下就一行，放不下再两行。所有分类在同一块里滚动，不要做成点一下换一页。确定 / 应用才写入偏好。放大时内容区撑满，按钮贴底，不要在按钮下面留空白。

## 代码

- 客户端几乎都在 `lib/client.js`；Host 按层拆在 `lib/`：`index.js`（组装）、`api.js` + `router.js`（路由/handler）、`http.js` + `static.js`（传输/静态资源）、`translate.js` + `vision.js` + `bridge.js`（编排/模型桥）、`docs.js` + `jobs.js` + `llm.js` + `python.js` + `babeldoc.js`（领域）、`errors.js` + `util.js`（公共）。模块地图见 `README.md`「代码结构」。
- 业务模块（docs/jobs/llm/bridge/translate/vision）不要碰 `req`/`res`，也不要自己拼 HTTP 状态码；错误一律抛 `lib/errors.js` 的 `httpError` / `AppError`，由 `api.js` 最外层统一映射。不要再按错误消息字符串做控制流。
- 新增文件必须能被 `tsconfig.json` 的 `lib/**/*.js` 覆盖（`lib/client.js` 除外）；改模块划分时同步更新 `package.json` 的 `files` 和 `test/python-scripts.test.js` 的扫描范围。
- 页面由浏览器内 `pdf.js` 直接渲染真实 PDF，不再用后端 Python 画 PNG。`pdfjs-dist` 由本插件 `package.json` 自包含声明，经 Host `/babeldoc/api/pdfjs/*` 同源本地托管（零 CDN、不依赖 DSH 私有组件或特定协议），前端通过标准 `fetch` + `Blob URL` 加载模块与 Worker（带同源回退）。原文走支持 HTTP Range 的 `/babeldoc/api/docs/:id/pdf`，译文逐页走 `/babeldoc/api/docs/:id/page/:page/pdf`，阅读器与缩略图均按可视区按需渲染并回收。不要改回后端 PNG，也不要一次预渲染所有页。
- `ctx.remote` 对这个客户端不可用。继续用 `/babeldoc` HTTP。
- `tabs.register` / `sidebarRightTabs.register` 必须在 `apply` 顶层，不能放进异步回调。`service()` 要同时挡住 `ctx.get` 和属性访问。
- 改 Host JS 后要重启 DSH。只改 `lib/client.js` 时，`Ctrl+Shift+R` 即可。不要为了验证去另开一个 Web 服务器。
- 改完先跑 `npm run check`（lint + typecheck + test），过不了就别提交。只格式化用 `npm run fmt`，不要手调缩进。
- 风格已由 `.prettierrc.json` / `.editorconfig` / `eslint.config.js` 固定：2 空格、行宽 120、单引号、不写行尾分号、LF。别在文件之间保留两套风格。
- `lib/client.js` 不能写 `import`（由 DSH 当普通脚本注入，依赖走 `factory(require)`），ESLint 会直接报错。
- `tsconfig.json` 只检查 Host 一半；`lib/client.js` 拆分后要逐个文件加进去，别整体关闭 `checkJs`。

## 不要做

- 不要恢复页内聊天、菜单里的「翻译本页 / 翻译全部」、工具栏模型选择、页码步进。
- 不要把左栏入口改成只开新会话或只绑定目录。它必须仍能作为完整 PDF 阅读页打开。
- 不要提交或推送，除非用户明确要求。
- 不要把 `_test/` 加进 git。那个目录已忽略。
