window.__ModuleLoader__.load({
  id: 'dsh-babeldoc-pdf-translator',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'babeldoc'
    const PANEL_ID = 'babeldoc'
    const TAB_ID = 'dsh-babeldoc-pdf-translator'
    const TAB_KIND = 'babeldoc-pdf'
    const HEADER_ID = 'babeldoc-open'
    const API = '/babeldoc/api'
    const PDFJS_BASE = API + '/pdfjs'
    const MAX_CANVAS_DIM = 4096
    const LS_KEY = 'babeldoc.prefs.v2'
    const LAST_DOC_KEY = 'babeldoc.lastDoc'
    const JOB_KEY = 'babeldoc.activeJob'
    const RECENT_LIMIT = 8
    const CLIENT_TAG = '[babeldoc]'
    const CLIENT_VERSION = '2026-11-25.3'

    const DEFAULTS = {
      provider: 'commandcode',
      dshModel: 'deepseek/deepseek-v4.1-flash',
      langOut: 'zh',
      customPrompt: '',
      syncScroll: true,
      autoTranslate: true,
      qps: 16,
      batchSize: 8,
      parallel: 3,
    }
    const PREFS_VERSION = 3

    const TARGET_LANGS = [
      ['zh', '中文'],
      ['en', 'English'],
      ['ja', '日本語'],
      ['ko', '한국어'],
      ['de', 'Deutsch'],
      ['fr', 'Français'],
      ['es', 'Español'],
      ['ru', 'Русский'],
      ['pt', 'Português'],
      ['it', 'Italiano'],
    ]

    const DICT = {
      en: {
        panel: 'Bilingual PDF',
        open: 'Open PDF',
        translatePage: 'Translate page',
        translateAll: 'Translate all',
        stop: 'Stop',
        exportPdf: 'Export',
        settings: 'Settings',
        close: 'Close',
        closeDocTab: 'Close document',
        original: 'Original',
        translated: 'Translation',
        emptyTitle: 'Open a PDF to start',
        emptyHint: 'Pick a PDF and read the translation beside the original.',
        emptyHintTab:
          'Pick a PDF and read the translation beside the original. Ask in the conversation in the center; this tab stays open.',
        openTab: 'Bilingual PDF',
        guideHint: 'Original and translation, while this conversation stays in the center.',
        layout: 'Page layout',
        layoutLr: 'Original on the left, translation on the right',
        layoutRl: 'Translation on the left, original on the right',
        layoutTb: 'Original above, translation below',
        layoutBt: 'Translation above, original below',
        layoutOrig: 'Original only',
        layoutTrans: 'Translation only',
        navOutline: 'Contents',
        navThumbs: 'Pages',
        outlineEmpty: 'This PDF has no bookmarks',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        pan: 'Pan',
        marqueeZoom: 'Zoom to selection',
        patchRegion: 'Patch region',
        patchRestore: 'Restore original',
        patchRewrite: 'Rewrite / Retranslate',
        patchUndo: 'Undo last patch',
        patchApply: 'Apply',
        patchRetry: 'Regenerate',
        patchThinking: 'Analyzing region…',
        patchHintPlaceholder: 'Optional note (e.g. shorter, keep terms)',
        patchTextPlaceholder: 'Edit or wait for AI translation…',
        patchVisionTag: 'Vision',
        patchTextTag: 'Text',
        retranslatePage: 'Retranslate this page',
        refreshView: 'Reset view',
        opening: 'Opening…',
        openTabFailed: 'The right sidebar did not open. Open a session, then choose Bilingual PDF again.',
        bindWorkspace: 'Choose a workspace folder',
        chooseWorkspace: 'Choose folder',
        changeWorkspace: 'Change folder',
        workspacePath: 'Workspace folder',
        workspaceUnset: 'Not chosen yet',
        workspaceHint: 'Choose the folder for this reader. You can change it later in Settings.',
        workspaceFailed: 'Could not save this folder',
        workspaceUnavailable: 'Workspace service is not ready',
        setGeneral: 'General',
        setTranslation: 'Translation',
        setAdvanced: 'Advanced',
        setEnvironment: 'Environment',
        setMaintain: 'Maintenance',
        setAbout: 'About',
        setOk: 'OK',
        setCancel: 'Cancel',
        setApply: 'Apply',
        setDirty: 'Unsaved',
        setConcurrency: 'Concurrency',
        setPromptSection: 'System prompt',
        setPython: 'Python environment',
        setCache: 'Page cache',
        setCurrentDoc: 'Current document',
        setClear: 'Clear',
        setEngine: 'Engine',
        setLicense: 'License',
        setSaved: 'Saved',
        setExpand: 'Resize',
        recent: 'Recent documents',
        untranslated: 'Not translated yet',
        translating: 'Translating…',
        translatingProgress: 'Translating · {done}/{total} done',
        notReady: 'Python dependencies are missing',
        install: 'Install dependencies',
        installing: 'Installing dependencies…',
        envReady: 'Python ready',
        check: 'Check environment',
        clearCacheDone: 'Cache cleared',
        removeDoc: 'Remove document',
        model: 'Translation model',
        selectModel: 'Select model',
        dropHint: 'Drop the PDF to open it',
        menu: 'Menu',
        backToList: 'Document list',
        langOut: 'Target language',
        customPromptHint: 'Leave empty to use BabelDOC defaults',
        parallel: 'Parallel batches',
        batchSize: 'Pages per batch',
        qps: 'Requests per second',
        syncScroll: 'Synchronize scrolling',
        autoTranslate: 'Auto-translate the whole document on open',
        deleteConfirm: 'Remove this document and its cached pages?',
        needKey: 'Choose a DSH model first.',
        openFailed: 'Could not open the PDF',
        noTranslated: 'Nothing to export yet',
        docPages: '{pages} pages',
      },
      zh: {
        panel: '双语 PDF',
        open: '打开 PDF',
        translatePage: '翻译本页',
        translateAll: '全文翻译',
        stop: '停止',
        exportPdf: '导出',
        settings: '设置',
        close: '关闭',
        closeDocTab: '关闭文档',
        original: '原文',
        translated: '译文',
        emptyTitle: '打开一个 PDF 开始阅读',
        emptyHint: '选一个 PDF，逐页翻译后左右对照阅读。',
        emptyHintTab: '选一个 PDF，逐页翻译后对照阅读。提问请直接用中间的对话，这个标签会保持打开。',
        openTab: '双语 PDF',
        guideHint: '原文和译文对照，中间继续用当前对话。',
        layout: '页面布局',
        layoutLr: '左原文，右译文',
        layoutRl: '左译文，右原文',
        layoutTb: '上原文，下译文',
        layoutBt: '上译文，下原文',
        layoutOrig: '只看原文',
        layoutTrans: '只看译文',
        navOutline: '目录',
        navThumbs: '页面',
        outlineEmpty: '这份 PDF 没有书签',
        zoomIn: '放大',
        zoomOut: '缩小',
        pan: '拖动',
        marqueeZoom: '框选放大',
        patchRegion: '修补区域',
        patchRestore: '还原原文',
        patchRewrite: '改写 / 重译',
        patchUndo: '撤销上次修补',
        patchApply: '应用',
        patchRetry: '重新生成',
        patchThinking: '正在看图重译…',
        patchHintPlaceholder: '可选要求（如：再简短点、保留专有名词）',
        patchTextPlaceholder: '可直接编辑，或等待模型生成译文…',
        patchVisionTag: '识图',
        patchTextTag: '文本',
        retranslatePage: '重译本页',
        refreshView: '刷新',
        opening: '正在打开…',
        openTabFailed: '右侧栏没有打开。请先进入一个会话，再点「双语 PDF」。',
        bindWorkspace: '选择工作目录',
        chooseWorkspace: '选择目录',
        changeWorkspace: '更换目录',
        workspacePath: '工作目录',
        workspaceUnset: '尚未选择',
        workspaceHint: '先选定这个阅读器的工作目录。以后可以在设置里更换。',
        workspaceFailed: '没能保存这个目录',
        workspaceUnavailable: '工作区服务还没准备好',
        setGeneral: '常规',
        setTranslation: '翻译',
        setAdvanced: '高级',
        setEnvironment: '环境',
        setMaintain: '维护',
        setAbout: '关于',
        setOk: '确定',
        setCancel: '取消',
        setApply: '应用',
        setDirty: '未保存',
        setConcurrency: '并发控制',
        setPromptSection: '系统提示词',
        setPython: 'Python 环境',
        setCache: '页面缓存',
        setCurrentDoc: '当前文档',
        setClear: '清空',
        setEngine: '引擎',
        setLicense: '许可',
        setSaved: '已保存',
        setExpand: '调整大小',
        recent: '最近打开',
        untranslated: '尚未翻译',
        translating: '翻译中…',
        translatingProgress: '正在翻译中 · 已完成 {done}/{total}',
        notReady: 'Python 依赖未就绪',
        install: '安装依赖',
        installing: '正在安装依赖…',
        envReady: 'Python 就绪',
        check: '环境检查',
        clearCacheDone: '缓存已清空',
        removeDoc: '移除文档',
        model: '翻译模型',
        selectModel: '选择模型',
        dropHint: '松开即可打开 PDF',
        menu: '菜单',
        backToList: '文档列表',
        langOut: '目标语言',
        customPromptHint: '留空使用 BabelDOC 默认提示词',
        parallel: '并行批次数',
        batchSize: '每批页数',
        qps: '每秒请求数',
        syncScroll: '同步滚动',
        autoTranslate: '打开文档后自动翻译整本',
        deleteConfirm: '移除本文档及其页面缓存？',
        needKey: '请先选择 DSH 模型。',
        openFailed: '打开 PDF 失败',
        noTranslated: '还没有可导出的译文',
        docPages: '{pages} 页',
      },
    }

    let t = (key) => key
    let activeCtx
    let tabTypeDispose
    let openSerial = 0
    let openState = { phase: 'idle', detail: '' }
    const openListeners = new Set()
    const chipTitles = new Map()
    const chipListeners = new Set()

    function service(name) {
      if (!activeCtx) return undefined
      try {
        if (typeof activeCtx.get === 'function') {
          const value = activeCtx.get(name)
          if (value) return value
        }
      } catch (error) {
        /* not injected, or not ready yet */
      }
      try {
        return activeCtx[name]
      } catch (error) {
        return undefined
      }
    }

    function setChipTitle(sessionId, text) {
      const key = sessionId || 'default'
      const next = text || ''
      if (chipTitles.get(key) === next) return
      chipTitles.set(key, next)
      chipListeners.forEach((listener) => listener())
    }

    function useChipTitle(sessionId) {
      const key = sessionId || 'default'
      const [text, setText] = useState(() => chipTitles.get(key) || '')
      useEffect(() => {
        const listener = () => setText(chipTitles.get(key) || '')
        chipListeners.add(listener)
        listener()
        return () => chipListeners.delete(listener)
      }, [key])
      return text
    }

    function tabDefinition() {
      return {
        id: TAB_ID,
        kind: TAB_KIND,
        keepMounted: true,
        title: () => t('panel'),
        guide: [
          {
            id: 'reader',
            order: 42,
            title: () => t('panel'),
            description: () => t('guideHint'),
          },
        ],
      }
    }

    function connectTabType() {
      if (typeof tabTypeDispose === 'function') return true
      const tabs = service('sidebarRightTabs')
      if (!tabs || typeof tabs.register !== 'function') return false
      try {
        tabTypeDispose = tabs.register(tabDefinition())
      } catch (error) {
        const message = String((error && error.message) || error)
        if (message.indexOf('already registered') !== -1) {
          console.info(CLIENT_TAG, 'right tab type already registered', TAB_KIND)
          return true
        }
        console.warn(CLIENT_TAG, 'tab type register failed', error)
        return false
      }
      console.info(CLIENT_TAG, 'right tab type registered', TAB_KIND)
      return true
    }

    function setOpenState(phase, detail) {
      openState = { phase, detail: detail || '' }
      openListeners.forEach((listener) => listener())
    }

    function useOpenState() {
      const [state, setState] = useState(openState)
      useEffect(() => {
        const listener = () => setState(openState)
        openListeners.add(listener)
        listener()
        return () => openListeners.delete(listener)
      }, [])
      return state
    }

    function sessionOnScreen() {
      const sidebar = service('sidebarRight')
      if (!sidebar || !sidebar.mounted || typeof sidebar.mounted.getSnapshot !== 'function') return undefined
      try {
        return sidebar.mounted.getSnapshot()
      } catch (error) {
        return undefined
      }
    }

    function panelCoveringConversation() {
      const layout = service('layout')
      if (!layout || !layout.panelInfo || typeof layout.panelInfo.getSnapshot !== 'function') return false
      try {
        return layout.panelInfo.getSnapshot().activePanelId != null
      } catch (error) {
        return false
      }
    }

    function failOpen(token, cameFromPanel, error) {
      if (token !== openSerial) return
      console.warn(CLIENT_TAG, 'right tab did not open', error || '')
      setOpenState('failed', t('openTabFailed'))
      void cameFromPanel
    }

    function openBabeldocTab() {
      const token = ++openSerial
      setOpenState('opening', '')
      const cameFromPanel = panelCoveringConversation()
      if (cameFromPanel) {
        try {
          const layout = service('layout')
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null)
        } catch (error) {
          console.warn(CLIENT_TAG, 'could not return to the conversation', error)
        }
      }
      const attempt = (left) => {
        if (token !== openSerial) return
        const sidebar = service('sidebarRight')
        if (sidebar && typeof sidebar.openTab === 'function' && sessionOnScreen()) {
          try {
            sidebar.openTab(TAB_KIND, {})
            setOpenState('idle', '')
            return
          } catch (error) {
            if (left <= 0) {
              failOpen(token, cameFromPanel, error)
              return
            }
          }
        }
        if (left <= 0) {
          failOpen(token, cameFromPanel)
          return
        }
        window.setTimeout(() => attempt(left - 1), 50)
      }
      attempt(20)
    }

    function readRecentIds(key) {
      try {
        const raw = JSON.parse(window.localStorage.getItem(key) || '[]')
        return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string').slice(0, RECENT_LIMIT) : []
      } catch (error) {
        return []
      }
    }

    function writeRecentIds(key, ids) {
      try {
        window.localStorage.setItem(key, JSON.stringify(ids.slice(0, RECENT_LIMIT)))
      } catch (error) {
        /* ignore */
      }
    }

    const OPEN_TAB_LIMIT = 12

    function readOpenTabs(key) {
      try {
        const raw = JSON.parse(window.localStorage.getItem(key) || '[]')
        return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string').slice(0, OPEN_TAB_LIMIT) : []
      } catch (error) {
        return []
      }
    }

    function writeOpenTabs(key, ids) {
      try {
        window.localStorage.setItem(key, JSON.stringify(ids.slice(0, OPEN_TAB_LIMIT)))
      } catch (error) {
        /* ignore */
      }
    }

    function pickRecent(docs, ids) {
      const list = Array.isArray(docs) ? docs : []
      const byId = new Map(list.map((doc) => [doc.id, doc]))
      const picked = []
      for (const id of ids) {
        const doc = byId.get(id)
        if (doc) picked.push(doc)
        if (picked.length >= RECENT_LIMIT) return picked
      }
      for (const doc of list) {
        if (picked.some((item) => item.id === doc.id)) continue
        picked.push(doc)
        if (picked.length >= RECENT_LIMIT) break
      }
      return picked
    }

    const LAYOUTS = ['lr', 'rl', 'tb', 'bt', 'orig', 'trans']

    function readLayout(surface) {
      try {
        const value = window.localStorage.getItem('babeldoc.layout.' + surface)
        if (LAYOUTS.indexOf(value) !== -1) return value
      } catch (error) {
        /* ignore */
      }
      return 'lr'
    }

    function writeLayout(surface, mode) {
      try {
        window.localStorage.setItem('babeldoc.layout.' + surface, mode)
      } catch (error) {
        /* ignore */
      }
    }

    function LayoutGlyph(props) {
      const mode = props.mode
      const gray = 'var(--dsw-alias-label-tertiary,#94a3b8)'
      const blue = '#3b63f3'
      const box = (x, y, w, height, color) =>
        h('rect', { x: x, y: y, width: w, height: height, rx: 1.2, stroke: color, strokeWidth: 1.4 })
      let marks
      if (mode === 'rl') marks = [box(1, 2, 6, 12, blue), box(9, 2, 6, 12, gray)]
      else if (mode === 'tb') marks = [box(2, 1, 12, 6, gray), box(2, 9, 12, 6, blue)]
      else if (mode === 'bt') marks = [box(2, 1, 12, 6, blue), box(2, 9, 12, 6, gray)]
      else if (mode === 'orig') marks = [box(3, 1, 10, 14, gray)]
      else if (mode === 'trans') marks = [box(3, 1, 10, 14, blue)]
      else marks = [box(1, 2, 6, 12, gray), box(9, 2, 6, 12, blue)]
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' }, marks)
    }

    function LayoutPicker(props) {
      const items = [
        ['lr', t('layoutLr')],
        ['rl', t('layoutRl')],
        ['tb', t('layoutTb')],
        ['bt', t('layoutBt')],
        ['orig', t('layoutOrig')],
        ['trans', t('layoutTrans')],
      ]
      return h(
        'div',
        { className: 'bdoc-layout' },
        h(
          'button',
          {
            type: 'button',
            className: 'bdoc-iconbtn' + (props.open ? ' is-on' : ''),
            title: t('layout'),
            'aria-label': t('layout'),
            'aria-expanded': props.open ? 'true' : 'false',
            onClick: props.onToggle,
          },
          h(LayoutGlyph, { mode: props.value }),
        ),
        props.open
          ? h(
              React.Fragment,
              null,
              h('div', { className: 'bdoc-layout-backdrop', onClick: props.onToggle }),
              h(
                'div',
                { className: 'bdoc-layout-pop', role: 'menu' },
                items.map(([mode, label]) =>
                  h(
                    'button',
                    {
                      key: mode,
                      type: 'button',
                      className: 'bdoc-layout-item' + (mode === props.value ? ' is-on' : ''),
                      title: label,
                      'aria-label': label,
                      onClick: () => props.onPick(mode),
                    },
                    h(LayoutGlyph, { mode: mode }),
                  ),
                ),
              ),
            )
          : null,
      )
    }

    function readZoom(surface) {
      const value = Number(window.localStorage.getItem('babeldoc.zoom.' + surface))
      return value >= 0.5 && value <= 8 ? value : 1
    }

    function writeZoom(surface, value) {
      try {
        window.localStorage.setItem('babeldoc.zoom.' + surface, String(value))
      } catch (error) {
        /* ignore */
      }
    }

    function ViewIcon(props) {
      const stroke = 'currentColor'
      const common = { fill: 'none', stroke: stroke, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
      if (props.kind === 'out') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('circle', { cx: 7, cy: 7, r: 4.2, ...common }),
          h('path', { d: 'M10.2 10.2 13 13M5.2 7h3.6', ...common }),
        )
      }
      if (props.kind === 'in') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('circle', { cx: 7, cy: 7, r: 4.2, ...common }),
          h('path', { d: 'M10.2 10.2 13 13M5.2 7h3.6M7 5.2v3.6', ...common }),
        )
      }
      if (props.kind === 'hand') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('path', {
            fill: stroke,
            d: 'M6.7 7.4V4.1a.85.85 0 0 1 1.7 0v2.8h.15V2.7a.85.85 0 0 1 1.7 0v4h.15V4.5a.85.85 0 0 1 1.7 0v3.3h.1V5.8c.15-.7.8-1.1 1.4-.8.35.2.45.6.35.95l-.55 2.2c-.4 1.55-1.7 2.65-3.3 2.65H6.9c-1.55 0-2.7-1-3.05-2.3-.25-.8-.1-1.45.4-2l.85-1.05c.25-.3.6-.4.9-.2.2.12.28.32.28.5v1.45z',
          }),
        )
      }
      if (props.kind === 'marquee') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('rect', {
            x: 1.3,
            y: 1.6,
            width: 9.2,
            height: 8.4,
            rx: 1.3,
            fill: 'none',
            stroke: stroke,
            strokeWidth: 1.35,
          }),
          h('path', { fill: stroke, d: 'M7.4 6.1 13.5 13.1 10.7 12.5 9.5 15.1 8.2 14.5 9.4 11.9 7 11.5z' }),
        )
      }
      if (props.kind === 'patch') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('path', { d: 'M3 13l1.6-4.2L10.8 2.6a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.2 11.4 3 13z', ...common }),
          h('path', { d: 'M9.6 3.8l2.6 2.6', ...common }),
        )
      }
      if (props.kind === 'undo') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
          h('path', { d: 'M5.5 4.2 2.5 7l3 2.8', ...common }),
          h('path', { d: 'M3 7h6.4a3.6 3.6 0 1 1 0 7.2H7.2', ...common }),
        )
      }
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
        h('path', { d: 'M12.6 6.2A5 5 0 1 1 8 3.1', ...common }),
        h('path', { d: 'M8 1.4v2.2h2.2', ...common }),
      )
    }

    function ViewBar(props) {
      const button = (kind, title, onClick, extra) =>
        h(
          'button',
          {
            type: 'button',
            className: 'bdoc-viewbtn' + (extra && extra.on ? ' is-on' : ''),
            title: title,
            'aria-label': title,
            disabled: extra && extra.disabled,
            onClick: onClick,
          },
          h(ViewIcon, { kind: kind }),
        )
      return h(
        'div',
        { className: 'bdoc-viewbar' },
        button('out', t('zoomOut'), () => props.onStep(-0.1), { disabled: props.zoom <= 0.5 }),
        button('in', t('zoomIn'), () => props.onStep(0.1), { disabled: props.zoom >= 8 }),
        button('hand', t('pan'), props.onPan, { on: props.hand }),
        button('marquee', t('marqueeZoom'), props.onMarquee, { on: props.marquee }),
        props.onPatch ? button('patch', t('patchRegion'), props.onPatch, { on: props.patchMode }) : null,
        props.canUndo ? button('undo', t('patchUndo'), props.onUndo) : null,
        button('refresh', t('refreshView'), props.onRefresh),
      )
    }

    function readNav(surface) {
      try {
        const raw = JSON.parse(window.localStorage.getItem('babeldoc.nav.' + surface) || '{}')
        return { open: !!raw.open, mode: raw.mode === 'outline' ? 'outline' : 'thumbs' }
      } catch (error) {
        return { open: false, mode: 'thumbs' }
      }
    }

    function writeNav(surface, value) {
      try {
        window.localStorage.setItem('babeldoc.nav.' + surface, JSON.stringify(value))
      } catch (error) {
        /* ignore */
      }
    }

    function DownloadIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M8 2v7.2', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('path', {
          d: 'M4.6 6.6 8 10l3.4-3.4',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M3.2 13.2h9.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    function SparkIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M8 1.1 9.05 4.7 12.7 5.75 9.05 6.8 8 10.4 6.95 6.8 3.3 5.75 6.95 4.7 8 1.1z' }),
        h('path', {
          d: 'M12.35 9.15 12.9 10.7 14.45 11.25 12.9 11.8 12.35 13.35 11.8 11.8 10.25 11.25 11.8 10.7 12.35 9.15z',
        }),
      )
    }

    function NavIcon(props) {
      const kind = props.kind
      const stroke = 'currentColor'
      const line = (y) => h('path', { d: 'M3 ' + y + 'h10', stroke: stroke, strokeWidth: 1.4, strokeLinecap: 'round' })
      if (kind === 'outline') {
        return h(
          'svg',
          { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
          line(4),
          line(8),
          line(12),
        )
      }
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
        h('rect', { x: 9, y: 2, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
        h('rect', { x: 2, y: 9, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
        h('rect', { x: 9, y: 9, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
      )
    }

    let pdfjsPromise = null
    let pdfWorkerUrl = ''
    const surfaceCache = new Map()

    function getSurfaceCache(surface) {
      let entry = surfaceCache.get(surface)
      if (!entry) {
        entry = { doc: null, docs: [], pdfDoc: null, pdfDocId: '', scrollDocId: '', leftTop: 0, rightTop: 0, page: 1 }
        surfaceCache.set(surface, entry)
      }
      return entry
    }

    async function fetchModuleBlobUrl(url) {
      const response = await fetch(url)
      if (!response.ok) {
        const hint = response.status === 404 ? '（若刚更新插件，请彻底退出并重启 DSH）' : ''
        throw new Error('加载 PDF 引擎失败：HTTP ' + response.status + ' ' + url + hint)
      }
      const code = await response.text()
      return URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))
    }

    function loadPdfjs() {
      if (!pdfjsPromise) {
        pdfjsPromise = (async () => {
          const libUrl = PDFJS_BASE + '/build/pdf.min.mjs'
          const workerAssetUrl = PDFJS_BASE + '/build/pdf.worker.min.mjs'
          let blobUrl = ''
          let lib
          try {
            blobUrl = await fetchModuleBlobUrl(libUrl)
            try {
              lib = await import(blobUrl)
            } catch (blobImportError) {
              // Fallback for strict CSP environments where blob: module import is blocked.
              lib = await import(libUrl)
            }
          } finally {
            if (blobUrl) URL.revokeObjectURL(blobUrl)
          }
          if (lib && lib.GlobalWorkerOptions) {
            if (!pdfWorkerUrl) {
              try {
                pdfWorkerUrl = await fetchModuleBlobUrl(workerAssetUrl)
              } catch (workerErr) {
                pdfWorkerUrl = workerAssetUrl
              }
            }
            lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
          }
          return lib
        })().catch((error) => {
          pdfjsPromise = null
          throw error
        })
      }
      return pdfjsPromise
    }

    const sharedWorkers = { orig: null, trans: null }
    const TRANS_DOC_CACHE_LIMIT = 24
    const transDocCache = new Map()
    const MAX_KEEP_CANVASES = 28
    const renderedCanvasLru = new Map()

    function evictRenderedCanvases() {
      if (renderedCanvasLru.size <= MAX_KEEP_CANVASES) return
      for (const [token, entry] of renderedCanvasLru) {
        if (renderedCanvasLru.size <= MAX_KEEP_CANVASES) break
        if (entry.visible) continue
        renderedCanvasLru.delete(token)
        try {
          entry.clear()
        } catch (e) {
          /* ignore */
        }
      }
    }

    function markCanvasRendered(token, visible, clear) {
      renderedCanvasLru.delete(token)
      renderedCanvasLru.set(token, { visible: !!visible, clear })
      evictRenderedCanvases()
    }

    function updateCanvasVisibility(token, visible) {
      const entry = renderedCanvasLru.get(token)
      if (!entry) return
      entry.visible = !!visible
      if (visible) {
        renderedCanvasLru.delete(token)
        renderedCanvasLru.set(token, entry)
      } else {
        evictRenderedCanvases()
      }
    }

    function dropCanvasRecord(token) {
      renderedCanvasLru.delete(token)
    }

    function getSharedWorker(lib, slot) {
      if (!lib || typeof lib.PDFWorker !== 'function') return undefined
      const key = slot === 'trans' ? 'trans' : 'orig'
      let worker = sharedWorkers[key]
      if (!worker || worker.destroyed) {
        worker = new lib.PDFWorker({ name: 'babeldoc-' + key })
        sharedWorkers[key] = worker
      }
      return worker
    }

    function openPdfTask(lib, url, extra) {
      const opts = { ...(extra || {}) }
      const slot = opts.workerSlot || 'orig'
      delete opts.workerSlot
      const worker = getSharedWorker(lib, slot)
      return lib.getDocument({
        url,
        cMapUrl: PDFJS_BASE + '/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: PDFJS_BASE + '/standard_fonts/',
        useSystemFonts: true,
        ...(worker ? { worker } : {}),
        ...opts,
      })
    }

    function evictTransDocs(maxKeep) {
      if (transDocCache.size <= maxKeep) return
      for (const [key, entry] of transDocCache) {
        if (transDocCache.size <= maxKeep) break
        if (entry.refs > 0) continue
        transDocCache.delete(key)
        if (entry.doc) entry.doc.destroy().catch(() => {})
        else if (entry.task) entry.task.destroy().catch(() => {})
      }
    }

    function acquireTransPage(lib, url) {
      let entry = transDocCache.get(url)
      if (entry) {
        transDocCache.delete(url)
        transDocCache.set(url, entry)
        entry.refs += 1
        return entry.pagePromise
      }
      const task = openPdfTask(lib, url, { workerSlot: 'trans', disableAutoFetch: false })
      entry = { refs: 1, task, doc: null, pagePromise: null }
      entry.pagePromise = task.promise
        .then((docInstance) => {
          entry.doc = docInstance
          return docInstance.getPage(1)
        })
        .catch((error) => {
          if (transDocCache.get(url) === entry) transDocCache.delete(url)
          if (entry.doc) entry.doc.destroy().catch(() => {})
          else task.destroy().catch(() => {})
          throw error
        })
      transDocCache.set(url, entry)
      evictTransDocs(TRANS_DOC_CACHE_LIMIT)
      return entry.pagePromise
    }

    function releaseTransPage(url) {
      const entry = transDocCache.get(url)
      if (!entry) return
      entry.refs = Math.max(0, entry.refs - 1)
      evictTransDocs(TRANS_DOC_CACHE_LIMIT)
    }

    function isCancelError(error) {
      const name = error && error.name
      return name === 'RenderingCancelledException' || name === 'AbortException'
    }

    const MAX_CONCURRENT_RENDERS = 4
    let activeCanvasRenders = 0
    const renderQueue = []

    function dequeueNextRender() {
      while (renderQueue.length > 0) {
        let bestIdx = -1
        let bestPri = -1
        // Scan from newest to oldest (LIFO) and prefer pages inside the actual viewport.
        for (let i = renderQueue.length - 1; i >= 0; i -= 1) {
          const item = renderQueue[i]
          if (item.isCancelled()) {
            renderQueue.splice(i, 1)
            item.resolve(undefined)
            continue
          }
          const pri = item.getPriority ? item.getPriority() : 1
          if (pri > bestPri) {
            bestPri = pri
            bestIdx = i
            if (pri >= 2) break
          }
        }
        if (bestIdx < 0) return null
        return renderQueue.splice(bestIdx, 1)[0]
      }
      return null
    }

    function scheduleCanvasRender(isCancelled, getPriority, work) {
      return new Promise((resolve, reject) => {
        const execute = async (item) => {
          if (item.isCancelled()) {
            item.resolve(undefined)
            return
          }
          activeCanvasRenders += 1
          try {
            item.resolve(await item.work())
          } catch (error) {
            item.reject(error)
          } finally {
            activeCanvasRenders -= 1
            while (activeCanvasRenders < MAX_CONCURRENT_RENDERS && renderQueue.length > 0) {
              const next = dequeueNextRender()
              if (!next) break
              execute(next)
            }
          }
        }
        const item = { isCancelled, getPriority, work, resolve, reject }
        if (activeCanvasRenders < MAX_CONCURRENT_RENDERS) execute(item)
        else renderQueue.push(item)
      })
    }

    function useVisibilityRegistry(rootRef, rootMargin, rebindKey) {
      const handlersRef = useRef(new Map())
      const observerRef = useRef(null)
      useEffect(() => {
        const root = rootRef.current
        if (!root || typeof IntersectionObserver !== 'function') return undefined
        const observer = new IntersectionObserver(
          (entries) => {
            // Keep rendered canvases intact while the whole panel is hidden (e.g. display: none on tab switch).
            if (root.clientWidth === 0 || root.clientHeight === 0) return
            for (const entry of entries) {
              const handler = handlersRef.current.get(entry.target)
              if (handler) handler(entry.isIntersecting)
            }
          },
          { root, rootMargin: rootMargin || '900px 0px', threshold: 0 },
        )
        observerRef.current = observer
        handlersRef.current.forEach((_, node) => observer.observe(node))
        return () => {
          observer.disconnect()
          if (observerRef.current === observer) observerRef.current = null
        }
      }, [rootRef, rootMargin, rebindKey])

      return useCallback((node, handler) => {
        if (!node) return () => {}
        handlersRef.current.set(node, handler)
        if (observerRef.current) observerRef.current.observe(node)
        return () => {
          handlersRef.current.delete(node)
          if (observerRef.current) observerRef.current.unobserve(node)
        }
      }, [])
    }

    const PdfThumbItem = React.memo(function PdfThumbItem(props) {
      const { number, active, translated, pdfDoc, observe, onGo } = props
      const btnRef = useRef(null)
      const canvasRef = useRef(null)
      const [visible, setVisible] = useState(false)

      useEffect(() => {
        const node = btnRef.current
        if (!node || !observe) return undefined
        return observe(node, setVisible)
      }, [observe])

      useEffect(() => {
        if (!visible || !pdfDoc) return undefined
        let cancelled = false
        let renderTask = null
        ;(async () => {
          try {
            const page = await pdfDoc.getPage(number)
            if (cancelled) return
            const base = page.getViewport({ scale: 1 })
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            const targetW = 140
            const scale = (targetW / Math.max(1, base.width)) * dpr
            const viewport = page.getViewport({ scale })
            const off = document.createElement('canvas')
            off.width = Math.max(1, Math.floor(viewport.width))
            off.height = Math.max(1, Math.floor(viewport.height))
            const offCtx = off.getContext('2d', { alpha: false })
            if (!offCtx) return
            offCtx.fillStyle = '#ffffff'
            offCtx.fillRect(0, 0, off.width, off.height)
            renderTask = page.render({ canvasContext: offCtx, viewport })
            await renderTask.promise
            if (cancelled) return
            const canvas = canvasRef.current
            if (!canvas) return
            canvas.width = off.width
            canvas.height = off.height
            const ctx = canvas.getContext('2d')
            if (ctx) ctx.drawImage(off, 0, 0)
            off.width = 0
            off.height = 0
          } catch (error) {
            if (!cancelled && !isCancelError(error)) {
              /* ignore transient thumb render failure */
            }
          }
        })()
        return () => {
          cancelled = true
          if (renderTask) {
            try {
              renderTask.cancel()
            } catch (e) {
              /* ignore */
            }
          }
        }
      }, [visible, pdfDoc, number])

      return h(
        'button',
        {
          ref: btnRef,
          type: 'button',
          className: 'bdoc-thumb' + (active ? ' is-on' : ''),
          onClick: () => onGo(number),
        },
        h('span', { className: 'bdoc-thumb-frame' }, h('canvas', { ref: canvasRef })),
        translated ? h('span', { className: 'bdoc-thumb-dot' }) : null,
        h('span', { className: 'bdoc-thumb-no' }, number),
      )
    })

    const NavDrawer = React.memo(function NavDrawer(props) {
      const mode = props.outline.length === 0 ? 'thumbs' : props.mode
      const current = props.outline.reduce((found, item) => (item.page <= props.page ? item : found), null)
      const listRef = useRef(null)
      const observeThumb = useVisibilityRegistry(listRef, '300px 0px')
      return h(
        'div',
        { className: 'bdoc-navdrawer' },
        h(
          'div',
          { className: 'bdoc-navdrawer-head' },
          h(
            'div',
            { className: 'bdoc-navtabs' },
            h(
              'button',
              {
                type: 'button',
                className: 'bdoc-navtab' + (mode === 'outline' ? ' is-on' : ''),
                disabled: props.outline.length === 0,
                onClick: () => props.onMode('outline'),
              },
              t('navOutline'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bdoc-navtab' + (mode === 'thumbs' ? ' is-on' : ''),
                onClick: () => props.onMode('thumbs'),
              },
              t('navThumbs'),
            ),
          ),
          h('button', { type: 'button', className: 'bdoc-iconbtn', title: t('close'), onClick: props.onClose }, '✕'),
        ),
        mode === 'outline'
          ? h(
              'div',
              { className: 'bdoc-navlist' },
              props.outline.length === 0
                ? h('p', { className: 'bdoc-navempty' }, t('outlineEmpty'))
                : props.outline.map((item, index) =>
                    h(
                      'button',
                      {
                        key: index + ':' + item.page + ':' + item.title,
                        type: 'button',
                        className: 'bdoc-outline' + (current === item ? ' is-on' : ''),
                        style: { paddingLeft: 10 + Math.min(item.level - 1, 2) * 14 + 'px' },
                        onClick: () => props.onGo(item.page),
                      },
                      h('span', { className: 'bdoc-outline-title' }, item.title),
                      h('span', { className: 'bdoc-outline-page' }, item.page),
                    ),
                  ),
            )
          : h(
              'div',
              { className: 'bdoc-thumblist', ref: listRef },
              Array.from({ length: props.pages }, (_, index) => {
                const number = index + 1
                return h(PdfThumbItem, {
                  key: number,
                  number,
                  active: number === props.page,
                  translated: !!(props.translated && props.translated.has(number)),
                  pdfDoc: props.pdfDoc,
                  observe: observeThumb,
                  onGo: props.onGo,
                })
              }),
            ),
      )
    })

    function rememberJob(job, key) {
      try {
        if (job && (job.status === 'running' || job.status === 'queued')) window.sessionStorage.setItem(key, job.id)
        else window.sessionStorage.removeItem(key)
      } catch (error) {
        /* ignore */
      }
    }

    function loadPrefs() {
      try {
        const raw = window.localStorage.getItem(LS_KEY)
        const stored = raw ? JSON.parse(raw) : {}
        const prefs = { ...DEFAULTS, ...stored }
        if (stored.version !== PREFS_VERSION) {
          prefs.provider = 'commandcode'
          prefs.dshModel = 'deepseek/deepseek-v4.1-flash'
          prefs.qps = 16
          prefs.batchSize = 8
          prefs.parallel = 3
          if (prefs.autoTranslate === undefined) prefs.autoTranslate = true
          prefs.version = PREFS_VERSION
        }
        // Only the DSH model channel remains; drop settings from removed ones.
        for (const key of ['source', 'freeProvider', 'baseUrl', 'apiKey', 'model', 'langIn']) delete prefs[key]
        if (stored.version !== PREFS_VERSION) {
          try {
            window.localStorage.setItem(LS_KEY, JSON.stringify(prefs))
          } catch (error) {
            /* ignore */
          }
        }
        return prefs
      } catch (error) {
        return { ...DEFAULTS }
      }
    }

    async function request(path, options) {
      const response = await fetch(API + path, options)
      const text = await response.text()
      let data = {}
      try {
        data = text ? JSON.parse(text) : {}
      } catch (error) {
        data = { error: text }
      }
      if (!response.ok) {
        const failure = new Error((data && data.error) || 'HTTP ' + response.status)
        failure.code = data && data.code
        failure.probe = data && data.probe
        throw failure
      }
      return data
    }

    function BabeldocIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 20
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 3.2, y: 2.6, width: 17.6, height: 18.8, rx: 3, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M12 2.6v18.8', stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.5 }),
        h('path', {
          d: 'M5.8 7.2h3.8M5.8 10.2h3.8M5.8 13.2h3.1M5.8 16.2h3.6',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M14.6 7.4h3.6M14.6 10.4h3.6M14.6 13.4h2.9M14.6 16.4h3.4',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          opacity: 0.65,
        }),
      )
    }

    function settingsSnapshot(prefs) {
      return {
        syncScroll: !!(prefs && prefs.syncScroll),
        autoTranslate: !!(prefs && prefs.autoTranslate),
        langOut: (prefs && prefs.langOut) || 'zh',
        provider: (prefs && prefs.provider) || '',
        dshModel: (prefs && prefs.dshModel) || '',
        parallel: Number(prefs && prefs.parallel) || 3,
        batchSize: Number(prefs && prefs.batchSize) || 8,
        qps: Number(prefs && prefs.qps) || 16,
        customPrompt: (prefs && prefs.customPrompt) || '',
      }
    }

    function SettingsDrawer(props) {
      const {
        prefs,
        setPrefs,
        env,
        models,
        onInstall,
        onCheck,
        onClearCache,
        onClose,
        onDelete,
        workspace,
        onPickWorkspace,
        workspaceBusy,
        jobActive,
      } = props
      const [tab, setTab] = useState('general')
      const [expanded, setExpanded] = useState(false)
      const maskRef = useRef(null)
      const navRef = useRef(null)
      const [portrait, setPortrait] = useState(false)
      const [navRows, setNavRows] = useState(1)
      useEffect(() => {
        const node = maskRef.current
        if (!node || typeof ResizeObserver !== 'function') return undefined
        const measure = () => {
          const box = node.getBoundingClientRect()
          // Landscape card is 720px: 172px nav plus a label and control on one row.
          // Switch as soon as that fits. Narrower stays the stacked layout.
          setPortrait(box.width < 720)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
      }, [])
      useEffect(() => {
        const nav = navRef.current
        if (!portrait || !nav) {
          setNavRows(1)
          return undefined
        }
        const measure = () => {
          const buttons = Array.from(nav.querySelectorAll('button'))
          const gap = 2
          const need =
            buttons.reduce((sum, button) => sum + (Number(button.dataset.navw) || button.scrollWidth), 0) +
            gap * Math.max(0, buttons.length - 1) +
            16
          if (navRows === 1)
            buttons.forEach((button) => {
              button.dataset.navw = String(button.scrollWidth)
            })
          setNavRows(nav.clientWidth > 0 && need > nav.clientWidth ? 2 : 1)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(nav)
        return () => observer.disconnect()
      }, [portrait, navRows])
      const [draft, setDraft] = useState(() => settingsSnapshot(prefs))
      const [saved, setSaved] = useState(() => settingsSnapshot(prefs))
      const [notice, setNotice] = useState('')
      const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
      const envReady = env && env.ready
      const patch = (next) => setDraft((current) => ({ ...current, ...next }))
      const commit = (close) => {
        setPrefs(draft)
        setSaved(draft)
        setNotice(t('setSaved'))
        if (close) onClose()
      }
      const modelValue = draft.provider && draft.dshModel ? draft.provider + '\u0000' + draft.dshModel : ''
      const nav = [
        ['general', t('setGeneral')],
        ['translation', t('setTranslation')],
        ['advanced', t('setAdvanced')],
        ['environment', t('setEnvironment')],
        ['maintain', t('setMaintain')],
        ['about', t('setAbout')],
      ]
      const paneRef = useRef(null)
      const row = (label, control) => h('div', { className: 'bdoc-setrow' }, h('span', null, label), control)
      const toggle = (checked, onChange) =>
        h(
          'label',
          { className: 'bdoc-switch' },
          h('input', { type: 'checkbox', checked: !!checked, onChange: (event) => onChange(event.target.checked) }),
          h('i', null),
        )
      const sections = [
        h(
          'section',
          { key: 'general', id: 'bdoc-set-general', className: 'bdoc-setsection' },
          h('h1', null, t('setGeneral')),
          h(
            'div',
            { className: 'bdoc-setlist' },
            row(
              t('syncScroll'),
              toggle(draft.syncScroll, (value) => patch({ syncScroll: value })),
            ),
            row(
              t('autoTranslate'),
              toggle(draft.autoTranslate, (value) => patch({ autoTranslate: value })),
            ),
          ),
        ),
        h(
          'section',
          { key: 'translation', id: 'bdoc-set-translation', className: 'bdoc-setsection' },
          h('h1', null, t('setTranslation')),
          h(
            'div',
            { className: 'bdoc-setlist' },
            row(
              t('model'),
              h(
                'select',
                {
                  className: 'bdoc-setctl',
                  value: modelValue,
                  disabled: jobActive,
                  onChange: (event) => {
                    const parts = String(event.target.value).split('\u0000')
                    patch({ provider: parts[0] || '', dshModel: parts[1] || '' })
                  },
                },
                modelValue ? null : h('option', { value: '' }, t('selectModel')),
                (models || []).map((entry) =>
                  h(
                    'optgroup',
                    { key: entry.provider, label: entry.label || entry.provider },
                    (entry.models || []).map((model) =>
                      h(
                        'option',
                        { key: entry.provider + '::' + model.id, value: entry.provider + '\u0000' + model.id },
                        model.label || model.id,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            row(
              t('langOut'),
              h(
                'select',
                {
                  className: 'bdoc-setctl',
                  value: draft.langOut,
                  onChange: (event) => patch({ langOut: event.target.value }),
                },
                TARGET_LANGS.map(([value, label]) => h('option', { key: value, value }, label)),
                TARGET_LANGS.some(([value]) => value === draft.langOut)
                  ? null
                  : h('option', { value: draft.langOut }, draft.langOut),
              ),
            ),
          ),
        ),
        h(
          'section',
          { key: 'advanced', id: 'bdoc-set-advanced', className: 'bdoc-setsection' },
          h('h1', null, t('setAdvanced')),
          h('h2', null, t('setConcurrency')),
          h(
            'div',
            { className: 'bdoc-setgrid' },
            h(
              'label',
              null,
              t('parallel'),
              h('input', {
                className: 'bdoc-setctl',
                type: 'number',
                min: 1,
                max: 8,
                value: draft.parallel,
                onChange: (event) => patch({ parallel: Number(event.target.value) || 1 }),
              }),
            ),
            h(
              'label',
              null,
              t('batchSize'),
              h('input', {
                className: 'bdoc-setctl',
                type: 'number',
                min: 1,
                max: 12,
                value: draft.batchSize,
                onChange: (event) => patch({ batchSize: Number(event.target.value) || 1 }),
              }),
            ),
            h(
              'label',
              null,
              t('qps'),
              h('input', {
                className: 'bdoc-setctl',
                type: 'number',
                min: 1,
                max: 32,
                value: draft.qps,
                onChange: (event) => patch({ qps: Number(event.target.value) || 1 }),
              }),
            ),
          ),
          h('hr', null),
          h('h2', null, t('setPromptSection')),
          h('textarea', {
            className: 'bdoc-setctl',
            placeholder: t('customPromptHint'),
            value: draft.customPrompt,
            onChange: (event) => patch({ customPrompt: event.target.value }),
          }),
        ),
        h(
          'section',
          { key: 'environment', id: 'bdoc-set-environment', className: 'bdoc-setsection' },
          h('h1', null, t('setEnvironment')),
          h('h2', null, t('workspacePath')),
          h(
            'div',
            { className: 'bdoc-setpath' },
            h('input', {
              className: 'bdoc-setctl',
              readOnly: true,
              value: workspace && workspace.path ? workspace.path : t('workspaceUnset'),
            }),
            h(
              'button',
              { type: 'button', className: 'bdoc-setbtn', disabled: workspaceBusy, onClick: onPickWorkspace },
              t('changeWorkspace'),
            ),
          ),
          h('hr', null),
          h('h2', null, t('setPython')),
          h(
            'div',
            { className: 'bdoc-setenv' },
            h('span', { className: 'bdoc-setdot' + (envReady ? ' is-ok' : '') }),
            h('span', null, envReady ? t('envReady') + (env.version ? ' · Python ' + env.version : '') : t('notReady')),
            h('span', { className: 'bdoc-spacer' }),
            h(
              'button',
              { type: 'button', className: 'bdoc-setbtn', onClick: onCheck, disabled: env && env.installing },
              t('check'),
            ),
            h(
              'button',
              { type: 'button', className: 'bdoc-setbtn', onClick: onInstall, disabled: env && env.installing },
              env && env.installing ? t('installing') : t('install'),
            ),
          ),
          env && env.installLog ? h('pre', { className: 'bdoc-envreport' }, env.installLog.slice(-4000)) : null,
        ),
        h(
          'section',
          { key: 'maintain', id: 'bdoc-set-maintain', className: 'bdoc-setsection' },
          h('h1', null, t('setMaintain')),
          h(
            'div',
            { className: 'bdoc-setlist' },
            row(
              t('setCache'),
              h('button', { type: 'button', className: 'bdoc-setbtn', onClick: onClearCache }, t('setClear')),
            ),
            row(
              t('setCurrentDoc'),
              h(
                'button',
                {
                  type: 'button',
                  className: 'bdoc-setbtn is-danger',
                  onClick: () => {
                    if (window.confirm(t('deleteConfirm'))) onDelete()
                  },
                },
                t('removeDoc'),
              ),
            ),
          ),
        ),
        h(
          'section',
          { key: 'about', id: 'bdoc-set-about', className: 'bdoc-setsection' },
          h('h1', null, t('setAbout')),
          h('div', { className: 'bdoc-setbrand' }, h('strong', null, 'BabelDOC'), h('span', null, 'v2.0.0')),
          h(
            'div',
            { className: 'bdoc-setlist' },
            row(t('setEngine'), h('strong', null, 'BabelDOC')),
            row(t('setLicense'), h('strong', null, 'MIT')),
          ),
        ),
      ]
      const showSection = (id) => {
        const paneNode = paneRef.current
        const target = paneNode && paneNode.querySelector('#bdoc-set-' + id)
        if (!paneNode || !target) return
        paneNode.scrollTo({ top: target.offsetTop, behavior: 'smooth' })
        setTab(id)
      }
      return h(
        'div',
        { ref: maskRef, className: 'bdoc-setmask' + (portrait ? ' is-portrait' : ' is-landscape') },
        h(
          'div',
          {
            className: 'bdoc-setwin' + (expanded ? ' is-max' : '') + (portrait ? ' is-portrait' : ' is-landscape'),
            role: 'dialog',
            'aria-label': t('settings'),
          },
          h(
            'header',
            { className: 'bdoc-sethead' },
            h('span', { className: 'bdoc-setmark', 'aria-hidden': 'true' }),
            h('span', null, t('settings')),
            h('span', { className: 'bdoc-spacer' }),
            h('button', { type: 'button', title: t('setExpand'), onClick: () => setExpanded((value) => !value) }, '▢'),
            h('button', { type: 'button', className: 'is-close', title: t('close'), onClick: onClose }, '✕'),
          ),
          h(
            'div',
            { className: 'bdoc-setbody' },
            h(
              'nav',
              { ref: navRef, className: 'bdoc-setnav' + (portrait && navRows > 1 ? ' is-two' : '') },
              nav.map(([id, label]) =>
                h(
                  'button',
                  {
                    key: id,
                    type: 'button',
                    className: tab === id ? 'is-on' : '',
                    onClick: () => showSection(id),
                  },
                  label,
                ),
              ),
            ),
            h(
              'div',
              { className: 'bdoc-setmain' },
              h(
                'div',
                {
                  ref: paneRef,
                  className: 'bdoc-setpane',
                  onScroll: (event) => {
                    const node = event.currentTarget
                    const found = nav.map(([id]) => node.querySelector('#bdoc-set-' + id)).filter(Boolean)
                    const top = node.scrollTop + 8
                    let current = found[0]
                    found.forEach((section) => {
                      if (section.offsetTop <= top) current = section
                    })
                    const id = current && current.id.replace('bdoc-set-', '')
                    if (id) setTab(id)
                  },
                },
                sections,
              ),
              h(
                'footer',
                { className: 'bdoc-setfoot' },
                h(
                  'span',
                  { className: 'bdoc-setdirty' + (dirty || notice ? '' : ' is-hidden') },
                  dirty ? t('setDirty') : notice,
                ),
                h('span', { className: 'bdoc-spacer' }),
                h(
                  'button',
                  { type: 'button', className: 'bdoc-setbtn is-primary', onClick: () => commit(true) },
                  t('setOk'),
                ),
                h('button', { type: 'button', className: 'bdoc-setbtn', onClick: onClose }, t('setCancel')),
                h(
                  'button',
                  { type: 'button', className: 'bdoc-setbtn', disabled: !dirty, onClick: () => commit(false) },
                  t('setApply'),
                ),
              ),
            ),
          ),
        ),
      )
    }

    const PdfPageView = React.memo(function PdfPageView(props) {
      const { number, dim, rotate, observe, observeRootRef, pdfDoc, pdfUrl, pageIndex, missingNode } = props
      const boxRef = useRef(null)
      const canvasRef = useRef(null)
      const textRef = useRef(null)
      const cacheTokenRef = useRef(null)
      if (!cacheTokenRef.current) cacheTokenRef.current = {}
      const renderedSigRef = useRef('')
      const [visible, setVisible] = useState(false)
      const [boxWidth, setBoxWidth] = useState(0)
      const [pageObj, setPageObj] = useState(null)
      const [pdfLib, setPdfLib] = useState(null)

      const clearCanvasNow = useCallback(() => {
        renderedSigRef.current = ''
        const canvas = canvasRef.current
        if (canvas) {
          canvas.width = 0
          canvas.height = 0
        }
        const textDiv = textRef.current
        if (textDiv) textDiv.replaceChildren()
      }, [])

      useEffect(
        () => () => {
          dropCanvasRecord(cacheTokenRef.current)
          clearCanvasNow()
        },
        [clearCanvasNow],
      )

      useEffect(() => {
        const node = boxRef.current
        if (!node || !observe) return undefined
        return observe(node, setVisible)
      }, [observe])

      useEffect(() => {
        updateCanvasVisibility(cacheTokenRef.current, visible)
      }, [visible])

      useEffect(() => {
        const node = boxRef.current
        if (!node || !visible) return undefined
        let timer = null
        const measure = () => {
          const width = Math.round(node.clientWidth)
          if (width > 0) setBoxWidth((prev) => (prev === width ? prev : width))
        }
        measure()
        if (typeof ResizeObserver !== 'function') return undefined
        const ro = new ResizeObserver(() => {
          if (timer) window.clearTimeout(timer)
          timer = window.setTimeout(measure, 100)
        })
        ro.observe(node)
        return () => {
          if (timer) window.clearTimeout(timer)
          ro.disconnect()
        }
      }, [visible])

      useEffect(() => {
        if (!visible) {
          setPageObj(null)
          return undefined
        }
        if (pdfDoc) {
          let alive = true
          Promise.all([loadPdfjs(), pdfDoc.getPage(pageIndex || number)])
            .then(([lib, page]) => {
              if (!alive) return
              setPdfLib(lib)
              setPageObj(page)
            })
            .catch(() => {})
          return () => {
            alive = false
          }
        }
        if (pdfUrl) {
          let alive = true
          let acquired = false
          loadPdfjs()
            .then((lib) => {
              if (!alive) return null
              setPdfLib(lib)
              acquired = true
              return acquireTransPage(lib, pdfUrl)
            })
            .then((page) => {
              if (alive && page) setPageObj(page)
            })
            .catch(() => {})
          return () => {
            alive = false
            setPageObj(null)
            if (acquired) releaseTransPage(pdfUrl)
          }
        }
        setPageObj(null)
        return undefined
      }, [visible, pdfDoc, pdfUrl, pageIndex, number])

      useEffect(() => {
        if (!visible || !pageObj || !pdfLib) return undefined
        const measured = boxWidth > 0 ? boxWidth : boxRef.current ? Math.round(boxRef.current.clientWidth) : 0
        if (measured <= 0) return undefined
        const effectiveRotate = ((pageObj.rotate || 0) + (rotate || 0)) % 360
        const base = pageObj.getViewport({ scale: 1, rotation: effectiveRotate })
        if (!(base.width > 0) || !(base.height > 0)) return undefined
        const cssScale = measured / base.width
        const viewport = pageObj.getViewport({ scale: cssScale, rotation: effectiveRotate })
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const maxScaleByDim = Math.min(MAX_CANVAS_DIM / base.width, MAX_CANVAS_DIM / base.height)
        const outputScale = Math.max(0.5, Math.min(dpr, maxScaleByDim / Math.max(0.01, cssScale)))
        const pixelW = Math.max(1, Math.floor(viewport.width * outputScale))
        const pixelH = Math.max(1, Math.floor(viewport.height * outputScale))
        const docTag = pdfUrl || (pdfDoc && Array.isArray(pdfDoc.fingerprints) && pdfDoc.fingerprints[0]) || 'orig'
        const sig = docTag + ':' + number + ':' + pixelW + 'x' + pixelH + ':' + effectiveRotate
        const existingCanvas = canvasRef.current

        let cancelled = false
        let renderTask = null
        let textLayer = null
        let textTimer = 0

        const scheduleTextLayer = () => {
          textTimer = window.setTimeout(async () => {
            textTimer = 0
            if (cancelled) return
            const textDiv = textRef.current
            if (!textDiv || typeof pdfLib.TextLayer !== 'function') return
            try {
              textDiv.replaceChildren()
              textDiv.style.setProperty('--scale-factor', String(cssScale))
              textLayer = new pdfLib.TextLayer({
                textContentSource: pageObj.streamTextContent(),
                container: textDiv,
                viewport,
              })
              await textLayer.render()
            } catch (textErr) {
              if (!cancelled && !isCancelError(textErr)) {
                /* ignore transient text layer error */
              }
            }
          }, 160)
        }

        if (
          renderedSigRef.current === sig &&
          existingCanvas &&
          existingCanvas.width === pixelW &&
          existingCanvas.height === pixelH
        ) {
          markCanvasRendered(cacheTokenRef.current, true, clearCanvasNow)
          if (textRef.current && textRef.current.childElementCount === 0) scheduleTextLayer()
          return () => {
            cancelled = true
            if (textTimer) window.clearTimeout(textTimer)
            if (textLayer) {
              try {
                textLayer.cancel()
              } catch (e) {
                /* ignore */
              }
            }
          }
        }

        const getPriority = () => {
          const box = boxRef.current
          const root = observeRootRef && observeRootRef.current
          if (!box) return 1
          const r = box.getBoundingClientRect()
          if (root) {
            const rr = root.getBoundingClientRect()
            return r.bottom >= rr.top - 40 && r.top <= rr.bottom + 40 ? 2 : 1
          }
          return r.bottom >= -40 && r.top <= window.innerHeight + 40 ? 2 : 1
        }

        scheduleCanvasRender(
          () => cancelled,
          getPriority,
          async () => {
            try {
              const off = document.createElement('canvas')
              off.width = pixelW
              off.height = pixelH
              const offCtx = off.getContext('2d', { alpha: false })
              if (!offCtx) return
              offCtx.fillStyle = '#ffffff'
              offCtx.fillRect(0, 0, pixelW, pixelH)
              const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
              renderTask = pageObj.render({ canvasContext: offCtx, viewport, transform })
              await renderTask.promise
              if (cancelled) {
                off.width = 0
                off.height = 0
                return
              }
              const canvas = canvasRef.current
              if (canvas) {
                canvas.width = pixelW
                canvas.height = pixelH
                const ctx = canvas.getContext('2d')
                if (ctx) ctx.drawImage(off, 0, 0)
                renderedSigRef.current = sig
                markCanvasRendered(cacheTokenRef.current, true, clearCanvasNow)
              }
              off.width = 0
              off.height = 0
              // Defer TextLayer DOM construction slightly so fast scrolling stays smooth.
              scheduleTextLayer()
            } catch (error) {
              if (!cancelled && !isCancelError(error)) {
                /* ignore transient render error */
              }
            }
          },
        )

        return () => {
          cancelled = true
          if (textTimer) window.clearTimeout(textTimer)
          if (renderTask) {
            try {
              renderTask.cancel()
            } catch (e) {
              /* ignore */
            }
          }
          if (textLayer) {
            try {
              textLayer.cancel()
            } catch (e) {
              /* ignore */
            }
          }
        }
      }, [visible, pageObj, pdfLib, boxWidth, rotate, pdfDoc, pdfUrl, number, observeRootRef, clearCanvasNow])

      const turned = rotate === 90 || rotate === 270
      let style
      if (dim && dim.w > 0 && dim.h > 0) {
        const w = turned ? dim.h : dim.w
        const hVal = turned ? dim.w : dim.h
        style = { aspectRatio: w + ' / ' + hVal }
      } else {
        style = { minHeight: '240px' }
      }

      return h(
        'div',
        { ref: boxRef, className: 'bdoc-page', 'data-page': number, style },
        missingNode
          ? missingNode
          : h(
              React.Fragment,
              null,
              h('canvas', { ref: canvasRef, className: 'bdoc-pdf-canvas' }),
              h('div', { ref: textRef, className: 'bdoc-textlayer textLayer' }),
            ),
      )
    })

    const OrigPageList = React.memo(function OrigPageList(props) {
      const { doc, pdfDoc, rotate, hand, marquee, containerRef, observeRootRef, unified, onScroll } = props
      const effectiveRootRef = observeRootRef || containerRef
      const observe = useVisibilityRegistry(effectiveRootRef, '1400px 0px', unified ? 'sync' : 'split')
      const dims = doc && Array.isArray(doc.dims) ? doc.dims : null
      return h(
        'div',
        {
          className:
            'bdoc-pages' + (unified ? ' is-sync-col' : '') + (hand ? ' is-hand' : '') + (marquee ? ' is-marquee' : ''),
          ref: containerRef,
          onScroll,
        },
        doc
          ? Array.from({ length: doc.pages }, (_, index) => {
              const number = index + 1
              return h(PdfPageView, {
                key: doc.id + ':o:' + number,
                number,
                pageIndex: number,
                dim: dims ? dims[index] : null,
                rotate,
                observe,
                observeRootRef: effectiveRootRef,
                pdfDoc,
              })
            })
          : null,
      )
    })

    function unrotateNormalizedRect(rect, rotate) {
      const [x0, y0, x1, y1] = rect
      const deg = (((rotate || 0) % 360) + 360) % 360
      if (deg === 90) return [y0, 1 - x1, y1, 1 - x0]
      if (deg === 180) return [1 - x1, 1 - y1, 1 - x0, 1 - y0]
      if (deg === 270) return [1 - y1, x0, 1 - y0, x1]
      return [x0, y0, x1, y1]
    }

    function cropCanvasRegion(canvas, normRect, padRatio) {
      if (!canvas || !(canvas.width > 0) || !(canvas.height > 0)) return ''
      const pad = padRatio || 0.08
      const w = normRect[2] - normRect[0]
      const hVal = normRect[3] - normRect[1]
      const x0 = Math.max(0, normRect[0] - Math.min(0.06, w * pad))
      const y0 = Math.max(0, normRect[1] - Math.min(0.06, hVal * pad))
      const x1 = Math.min(1, normRect[2] + Math.min(0.06, w * pad))
      const y1 = Math.min(1, normRect[3] + Math.min(0.06, hVal * pad))
      const sx = Math.floor(x0 * canvas.width)
      const sy = Math.floor(y0 * canvas.height)
      const sw = Math.max(2, Math.floor((x1 - x0) * canvas.width))
      const sh = Math.max(2, Math.floor((y1 - y0) * canvas.height))
      const scale = Math.min(1, 1100 / Math.max(sw, sh))
      const out = document.createElement('canvas')
      out.width = Math.max(2, Math.round(sw * scale))
      out.height = Math.max(2, Math.round(sh * scale))
      const ctx = out.getContext('2d')
      if (!ctx) return ''
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, out.width, out.height)
      ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
      const url = out.toDataURL('image/jpeg', 0.86)
      out.width = 0
      out.height = 0
      return url
    }

    async function renderOrigRegionImage(origPdfDoc, pageNumber, pdfRect) {
      if (!origPdfDoc) return ''
      try {
        const page = await origPdfDoc.getPage(pageNumber)
        const base = page.getViewport({ scale: 1 })
        const scale = Math.min(2.2, 1400 / Math.max(1, base.width))
        const viewport = page.getViewport({ scale })
        const off = document.createElement('canvas')
        off.width = Math.max(2, Math.floor(viewport.width))
        off.height = Math.max(2, Math.floor(viewport.height))
        const ctx = off.getContext('2d', { alpha: false })
        if (!ctx) return ''
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, off.width, off.height)
        await page.render({ canvasContext: ctx, viewport }).promise
        const url = cropCanvasRegion(off, pdfRect, 0.12)
        off.width = 0
        off.height = 0
        return url
      } catch (error) {
        return ''
      }
    }

    function PatchPopover(props) {
      const { sel, onRestore, onStartRewrite, onRegenerate, onApplyText, onChangeText, onChangeHint, onClose } = props
      if (!sel) return null
      const box = sel.viewBox
      const expanded = sel.mode === 'edit'
      const popW = expanded ? 336 : 246
      const popH = expanded ? 220 : 38
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800
      const left = Math.max(10, Math.min(vw - popW - 10, box.right - popW))
      const below = box.bottom + 8 + popH <= vh - 10
      const top = below ? box.bottom + 8 : Math.max(10, box.top - popH - 8)
      return h(
        React.Fragment,
        null,
        h('div', {
          className: 'bdoc-patchbox',
          style: { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' },
        }),
        h(
          'div',
          {
            className: 'bdoc-patchpop' + (expanded ? ' is-edit' : ''),
            style: { left: left + 'px', top: top + 'px', width: expanded ? popW + 'px' : 'auto' },
            onMouseDown: (event) => event.stopPropagation(),
          },
          !expanded
            ? h(
                'div',
                { className: 'bdoc-patchbar' },
                h(
                  'button',
                  { type: 'button', className: 'bdoc-patchbtn is-primary', disabled: sel.applying, onClick: onRestore },
                  t('patchRestore'),
                ),
                h(
                  'button',
                  { type: 'button', className: 'bdoc-patchbtn', disabled: sel.applying, onClick: onStartRewrite },
                  t('patchRewrite'),
                ),
                h(
                  'button',
                  { type: 'button', className: 'bdoc-patchbtn is-icon', title: t('close'), onClick: onClose },
                  '✕',
                ),
              )
            : h(
                'div',
                { className: 'bdoc-patchedit' },
                h(
                  'div',
                  { className: 'bdoc-patchedit-head' },
                  h('span', null, t('patchRewrite')),
                  sel.usedVision === true
                    ? h('span', { className: 'bdoc-patchtag is-v', title: sel.imageFormat || '' }, t('patchVisionTag'))
                    : null,
                  sel.usedVision === false
                    ? h('span', { className: 'bdoc-patchtag', title: sel.visionError || '' }, t('patchTextTag'))
                    : null,
                  h('span', { className: 'bdoc-spacer' }),
                  h(
                    'button',
                    { type: 'button', className: 'bdoc-patchbtn is-icon', title: t('close'), onClick: onClose },
                    '✕',
                  ),
                ),
                h('textarea', {
                  className: 'bdoc-patchta',
                  value: sel.text,
                  disabled: sel.applying,
                  placeholder: sel.loading ? t('patchThinking') : t('patchTextPlaceholder'),
                  onChange: (event) => onChangeText(event.target.value),
                }),
                h('input', {
                  className: 'bdoc-patchhint',
                  type: 'text',
                  value: sel.hint,
                  disabled: sel.loading || sel.applying,
                  placeholder: t('patchHintPlaceholder'),
                  onChange: (event) => onChangeHint(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Enter' && !sel.loading && !sel.applying) {
                      event.preventDefault()
                      onRegenerate()
                    }
                  },
                }),
                sel.err ? h('div', { className: 'bdoc-patcherr' }, sel.err) : null,
                h(
                  'div',
                  { className: 'bdoc-patchedit-foot' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'bdoc-patchbtn',
                      disabled: sel.loading || sel.applying,
                      onClick: onRegenerate,
                    },
                    sel.loading ? t('patchThinking') : t('patchRetry'),
                  ),
                  h('span', { className: 'bdoc-spacer' }),
                  h(
                    'button',
                    { type: 'button', className: 'bdoc-patchbtn', disabled: sel.applying, onClick: onClose },
                    t('setCancel'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'bdoc-patchbtn is-primary',
                      disabled: sel.applying || !String(sel.text || '').trim(),
                      onClick: onApplyText,
                    },
                    t('patchApply'),
                  ),
                ),
              ),
        ),
      )
    }

    const TransPageList = React.memo(function TransPageList(props) {
      const {
        doc,
        langOut,
        translatedMap,
        jobActive,
        jobPages,
        jobBusy,
        rotate,
        hand,
        marquee,
        patchMode,
        containerRef,
        observeRootRef,
        unified,
        onScroll,
        onTranslatePage,
        onPageContextMenu,
      } = props
      const effectiveRootRef = observeRootRef || containerRef
      const observe = useVisibilityRegistry(effectiveRootRef, '1400px 0px', unified ? 'sync' : 'split')
      const dims = doc && Array.isArray(doc.dims) ? doc.dims : null
      const jobPageSet = useMemo(() => {
        if (!jobActive || !Array.isArray(jobPages)) return null
        return new Set(jobPages)
      }, [jobActive, jobPages])
      return h(
        'div',
        {
          className:
            'bdoc-pages' +
            (unified ? ' is-sync-col' : '') +
            (hand ? ' is-hand' : '') +
            (marquee ? ' is-marquee' : '') +
            (patchMode ? ' is-patch' : ''),
          ref: containerRef,
          onScroll,
          onContextMenu: onPageContextMenu,
        },
        doc
          ? Array.from({ length: doc.pages }, (_, index) => {
              const number = index + 1
              const version = translatedMap.get(number)
              const busyPage = !!(jobPageSet && jobPageSet.has(number))
              const pdfUrl = version
                ? API +
                  '/docs/' +
                  doc.id +
                  '/page/' +
                  number +
                  '/pdf?lang=' +
                  encodeURIComponent(langOut) +
                  '&v=' +
                  version
                : ''
              const missingNode = version
                ? null
                : h(
                    'div',
                    { className: 'bdoc-page-missing' + (busyPage ? ' is-busy' : '') },
                    busyPage
                      ? h(
                          React.Fragment,
                          null,
                          h('span', { className: 'bdoc-spinner' }),
                          h('span', null, t('translating')),
                        )
                      : h(
                          React.Fragment,
                          null,
                          h('span', null, t('untranslated')),
                          h(
                            'button',
                            {
                              className: 'bdoc-tbtn',
                              type: 'button',
                              onClick: () => onTranslatePage([number]),
                              disabled: jobBusy,
                            },
                            t('translatePage'),
                          ),
                        ),
                  )
              return h(PdfPageView, {
                key: doc.id + ':t:' + number,
                number,
                dim: dims ? dims[index] : null,
                rotate,
                observe,
                observeRootRef: effectiveRootRef,
                pdfUrl,
                missingNode,
              })
            })
          : null,
      )
    })

    const FileCard = React.memo(function FileCard(props) {
      const doc = props.doc
      const canvasRef = useRef(null)
      const [failed, setFailed] = useState(false)

      useEffect(() => {
        let cancelled = false
        let task = null
        let openedDoc = null
        let renderTask = null
        setFailed(false)
        ;(async () => {
          try {
            const lib = await loadPdfjs()
            if (cancelled) return
            task = openPdfTask(lib, API + '/docs/' + doc.id + '/pdf', { disableAutoFetch: true, disableStream: true })
            openedDoc = await task.promise
            if (cancelled) return
            const page = await openedDoc.getPage(1)
            if (cancelled) return
            const base = page.getViewport({ scale: 1 })
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            const scale = (320 / Math.max(1, base.width)) * dpr
            const viewport = page.getViewport({ scale })
            const canvas = canvasRef.current
            if (!canvas) return
            canvas.width = Math.max(1, Math.floor(viewport.width))
            canvas.height = Math.max(1, Math.floor(viewport.height))
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            renderTask = page.render({ canvasContext: ctx, viewport })
            await renderTask.promise
          } catch (error) {
            if (!cancelled && !isCancelError(error)) setFailed(true)
          } finally {
            if (openedDoc) openedDoc.destroy().catch(() => {})
            else if (task) task.destroy().catch(() => {})
          }
        })()
        return () => {
          cancelled = true
          if (renderTask) {
            try {
              renderTask.cancel()
            } catch (e) {
              /* ignore */
            }
          }
          if (openedDoc) openedDoc.destroy().catch(() => {})
          else if (task) task.destroy().catch(() => {})
        }
      }, [doc.id])

      return h(
        'button',
        { type: 'button', className: 'bdoc-file', title: doc.name, onClick: () => props.onOpen(doc.id) },
        h(
          'span',
          { className: 'bdoc-file-preview' },
          failed ? h('span', { className: 'bdoc-file-mark', 'aria-hidden': 'true' }) : h('canvas', { ref: canvasRef }),
        ),
        h(
          'span',
          { className: 'bdoc-file-body' },
          h('span', { className: 'bdoc-file-name' }, doc.name),
          h('span', { className: 'bdoc-file-meta' }, t('docPages', { pages: doc.pages })),
        ),
      )
    })

    function DocList(props) {
      const { docs, onOpen, onPick, onFile, busy } = props
      const [dragging, setDragging] = useState(false)
      const hasDocs = Array.isArray(docs) && docs.length > 0
      const onDrop = (event) => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]
        if (file && onFile) onFile(file)
      }
      const onDragLeave = (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
      }
      return h(
        'div',
        {
          className: 'bdoc-welcome' + (dragging ? ' is-dragging' : ''),
          onDragOver: (event) => {
            event.preventDefault()
            setDragging(true)
          },
          onDragLeave,
          onDrop,
        },
        h(
          'div',
          { className: 'bdoc-home' },
          h(
            'div',
            { className: 'bdoc-home-bar' },
            h(
              'div',
              { className: 'bdoc-home-copy' },
              h('h1', { className: 'bdoc-hero-title' }, t('emptyTitle')),
              h('p', { className: 'bdoc-hero-hint' }, props.hint || t('emptyHint')),
            ),
            h(
              'button',
              { className: 'bdoc-btn bdoc-btn-primary', type: 'button', onClick: onPick, disabled: busy },
              t('open'),
            ),
          ),
          hasDocs
            ? h(
                'section',
                { className: 'bdoc-recent' },
                h('h2', { className: 'bdoc-recent-head' }, t('recent')),
                h(
                  'div',
                  { className: 'bdoc-filegrid' },
                  docs.map((doc) => h(FileCard, { key: doc.id, doc: doc, onOpen: onOpen })),
                ),
              )
            : null,
        ),
        dragging ? h('div', { className: 'bdoc-dropmask' }, t('dropHint')) : null,
      )
    }

    function useElementNarrow(ref, maxWidth) {
      const [narrow, setNarrow] = useState(true)
      useEffect(() => {
        const node = ref.current
        if (!node || typeof ResizeObserver !== 'function') return undefined
        const measure = () => {
          const width = node.getBoundingClientRect().width
          setNarrow(!(width > 0) || width < maxWidth)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
      }, [ref, maxWidth])
      return narrow
    }

    function BabeldocPage(props) {
      const surface = props && props.surface === 'tab' ? 'tab' : 'page'
      const docKey = LAST_DOC_KEY + '.' + surface
      const jobKey = JOB_KEY + '.' + surface
      const recentKey = 'babeldoc.recent.' + surface
      const openTabsKey = 'babeldoc.openTabs.' + surface
      const cachedSurface = getSurfaceCache(surface)
      const [recentIds, setRecentIds] = useState(() => readRecentIds(recentKey))
      const [openTabIds, setOpenTabIds] = useState(() => readOpenTabs(openTabsKey))
      const [activeTabId, setActiveTabId] = useState(() => (cachedSurface.doc && cachedSurface.doc.id) || null)
      const [workspace, setWorkspace] = useState(readWorkspaceBinding)
      const [workspaceBusy, setWorkspaceBusy] = useState(false)
      const [prefs, setPrefsState] = useState(loadPrefs)
      const [env, setEnv] = useState(null)
      const [docs, setDocs] = useState(() => cachedSurface.docs || [])
      const [doc, setDoc] = useState(() => cachedSurface.doc || null)
      const [origPdfDoc, setOrigPdfDoc] = useState(() =>
        cachedSurface.doc && cachedSurface.pdfDocId === cachedSurface.doc.id ? cachedSurface.pdfDoc : null,
      )
      const [job, setJob] = useState(null)
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [drawer, setDrawer] = useState(false)
      const [page, setPage] = useState(() => cachedSurface.page || 1)
      const [models, setModels] = useState([])
      const [menuOpen, setMenuOpen] = useState(false)
      const [layoutOpen, setLayoutOpen] = useState(false)
      const [layout, setLayout] = useState(() => readLayout(surface))
      const savedNav = readNav(surface)
      const [navOpen, setNavOpen] = useState(savedNav.open)
      const [navMode, setNavMode] = useState(savedNav.mode)
      const [outline, setOutline] = useState([])
      const [zoom, setZoom] = useState(() => readZoom(surface))
      const [hand, setHand] = useState(false)
      const [marquee, setMarquee] = useState(false)
      const [patchMode, setPatchMode] = useState(false)
      const [patchSel, setPatchSel] = useState(null)
      const [undoPages, setUndoPages] = useState([])
      const [ctxMenu, setCtxMenu] = useState(null)
      const marqueeScroll = useRef(null)
      const [rotate, setRotate] = useState(0)
      const rootRef = useRef(null)
      const containerNarrow = useElementNarrow(rootRef, 760)
      const narrow = surface === 'tab' && containerNarrow
      const fileRef = useRef(null)
      const sessionId = props && props.sessionId
      const leftRef = useRef(null)
      const rightRef = useRef(null)
      const syncScrollRef = useRef(null)
      const syncGuard = useRef({ left: null, right: null })
      const pageRaf = useRef(0)
      const doneRef = useRef(0)
      const autoRef = useRef('')
      const unifiedSync = !!(prefs.syncScroll && (layout === 'lr' || layout === 'rl'))

      useEffect(() => {
        const entry = getSurfaceCache(surface)
        entry.doc = doc
      }, [surface, doc])

      useEffect(() => {
        const entry = getSurfaceCache(surface)
        entry.docs = docs
      }, [surface, docs])

      useEffect(() => {
        const entry = getSurfaceCache(surface)
        entry.page = page
      }, [surface, page])

      useEffect(() => {
        const entry = getSurfaceCache(surface)
        const docId = doc && doc.id ? doc.id : ''
        if (docId && entry.scrollDocId === docId) {
          if (unifiedSync && syncScrollRef.current) {
            if (entry.leftTop > 0) syncScrollRef.current.scrollTop = entry.leftTop
          } else {
            if (entry.leftTop > 0 && leftRef.current) leftRef.current.scrollTop = entry.leftTop
            if (entry.rightTop > 0 && rightRef.current) rightRef.current.scrollTop = entry.rightTop
          }
        } else if (docId) {
          if (syncScrollRef.current) syncScrollRef.current.scrollTop = 0
          if (leftRef.current) leftRef.current.scrollTop = 0
          if (rightRef.current) rightRef.current.scrollTop = 0
        }
        return () => {
          if (!docId) return
          entry.scrollDocId = docId
          if (unifiedSync && syncScrollRef.current) {
            const top = syncScrollRef.current.scrollTop
            entry.leftTop = top
            entry.rightTop = top
          } else {
            entry.leftTop = leftRef.current ? leftRef.current.scrollTop : 0
            entry.rightTop = rightRef.current ? rightRef.current.scrollTop : 0
          }
        }
      }, [surface, doc && doc.id, unifiedSync])

      useEffect(() => {
        const entry = getSurfaceCache(surface)
        if (!doc || !doc.id) {
          setOrigPdfDoc(null)
          if (entry.pdfDoc) {
            entry.pdfDoc.destroy().catch(() => {})
            entry.pdfDoc = null
            entry.pdfDocId = ''
          }
          return undefined
        }
        if (entry.pdfDoc && entry.pdfDocId === doc.id) {
          setOrigPdfDoc(entry.pdfDoc)
          return undefined
        }
        if (entry.pdfDoc) {
          entry.pdfDoc.destroy().catch(() => {})
          entry.pdfDoc = null
          entry.pdfDocId = ''
        }
        let alive = true
        let task = null
        setOrigPdfDoc(null)
        loadPdfjs()
          .then((lib) => {
            if (!alive) return null
            task = openPdfTask(lib, API + '/docs/' + doc.id + '/pdf', {
              disableAutoFetch: true,
              disableStream: false,
            })
            return task.promise
          })
          .then((pdfDoc) => {
            if (!alive || !pdfDoc) {
              if (pdfDoc) pdfDoc.destroy().catch(() => {})
              return
            }
            entry.pdfDoc = pdfDoc
            entry.pdfDocId = doc.id
            setOrigPdfDoc(pdfDoc)
          })
          .catch((failure) => {
            if (alive && !isCancelError(failure)) {
              console.warn(CLIENT_TAG, 'pdf load failed', failure)
              setError(t('openFailed') + (failure && failure.message ? '：' + failure.message : ''))
            }
          })
        return () => {
          alive = false
          if (task && entry.pdfDocId !== doc.id) task.destroy().catch(() => {})
        }
      }, [surface, doc && doc.id])

      useEffect(
        () => () => {
          if (pageRaf.current) window.cancelAnimationFrame(pageRaf.current)
        },
        [],
      )

      useEffect(() => {
        const onWorkspace = (event) => setWorkspace(event.detail || readWorkspaceBinding())
        window.addEventListener('babeldoc:workspace', onWorkspace)
        return () => window.removeEventListener('babeldoc:workspace', onWorkspace)
      }, [])

      const pickWorkspace = useCallback(async () => {
        setWorkspaceBusy(true)
        setError('')
        try {
          const next = await chooseWorkspace()
          if (next) setWorkspace(next)
        } catch (failure) {
          console.warn(CLIENT_TAG, 'workspace bind failed', failure)
          setError(failure && failure.message ? failure.message : t('workspaceFailed'))
        } finally {
          setWorkspaceBusy(false)
        }
      }, [])

      useEffect(() => {
        setActiveTabId(doc && doc.id ? doc.id : null)
      }, [doc && doc.id])

      const setPrefs = useCallback((patch) => {
        setPrefsState((current) => {
          const next = { ...current, ...patch }
          try {
            window.localStorage.setItem(LS_KEY, JSON.stringify(next))
          } catch (error) {
            /* ignore storage failures */
          }
          return next
        })
      }, [])

      const translatedMap = useMemo(() => {
        const map = new Map()
        if (doc && Array.isArray(doc.translated)) {
          for (const entry of doc.translated) map.set(entry.page, entry.v)
        }
        return map
      }, [doc])

      useEffect(() => {
        if (!doc) {
          setOutline([])
          return undefined
        }
        let alive = true
        request('/docs/' + doc.id + '/outline')
          .then((data) => {
            if (!alive) return
            const items = Array.isArray(data.outline) ? data.outline : []
            setOutline(items)
            if (items.length === 0) setNavMode('thumbs')
          })
          .catch(() => {
            if (alive) setOutline([])
          })
        return () => {
          alive = false
        }
      }, [doc && doc.id])

      const refreshEnv = useCallback(async (force) => {
        try {
          const data = await request('/env/status' + (force ? '?force=1' : ''))
          setEnv(data.env)
        } catch (failure) {
          /* host route may not be ready yet */
        }
      }, [])

      const refreshDocs = useCallback(async () => {
        try {
          const data = await request('/docs')
          setDocs(data.docs || [])
        } catch (failure) {
          /* ignore */
        }
      }, [])

      const refreshDoc = useCallback(async (id, lang) => {
        if (!id) return
        try {
          const data = await request('/docs/' + id + '?lang=' + encodeURIComponent(lang))
          setDoc(data.doc)
        } catch (failure) {
          /* document may have been removed */
        }
      }, [])

      const loadModels = useCallback(async () => {
        try {
          const data = await request('/models')
          const providers = (data.providers || []).filter((entry) => entry && entry.provider)
          setModels(providers)
          setPrefsState((current) => {
            const target =
              providers.find((entry) => entry.provider === current.provider) ||
              providers.find((entry) => entry.models && entry.models.length > 0) ||
              providers[0]
            if (!target) return current
            const ids = (target.models || []).map((model) => model.id)
            if (current.provider === target.provider && current.dshModel) return current
            const next = { ...current, provider: target.provider, dshModel: ids[0] || '' }
            try {
              window.localStorage.setItem(LS_KEY, JSON.stringify(next))
            } catch (error) {
              /* ignore */
            }
            return next
          })
        } catch (error) {
          /* keep the current list */
        }
      }, [])

      useEffect(() => {
        if (surface !== 'tab') return undefined
        setChipTitle(sessionId, doc && doc.name ? doc.name : t('panel'))
        return undefined
      }, [surface, sessionId, doc && doc.name])

      useEffect(() => {
        rememberJob(job, jobKey)
      }, [job && job.id, job && job.status, jobKey])

      useEffect(() => {
        if (job && doc && job.docId && job.docId !== doc.id) setJob(null)
      }, [job, doc])

      useEffect(() => {
        refreshEnv()
        refreshDocs()
        loadModels()
        let jobId = ''
        try {
          jobId = window.sessionStorage.getItem(jobKey) || ''
        } catch (error) {
          jobId = ''
        }
        if (jobId) {
          request('/jobs/' + jobId)
            .then((data) => {
              if (data.job && (data.job.status === 'running' || data.job.status === 'queued')) setJob(data.job)
            })
            .catch(() => {
              rememberJob(null, jobKey)
            })
        }
        let last = ''
        try {
          last = window.localStorage.getItem(docKey) || ''
        } catch (error) {
          last = ''
        }
        if (last) {
          request('/docs/' + last + '?lang=' + encodeURIComponent(prefs.langOut))
            .then((data) => {
              if (data.doc) {
                setDoc(data.doc)
                setOpenTabIds((current) => {
                  const next = [data.doc.id, ...current.filter((item) => item !== data.doc.id)].slice(0, OPEN_TAB_LIMIT)
                  writeOpenTabs(openTabsKey, next)
                  return next
                })
              }
            })
            .catch(() => {
              try {
                window.localStorage.removeItem(docKey)
              } catch (error) {
                /* ignore */
              }
            })
        }
      }, [refreshEnv, refreshDocs, loadModels, docKey, jobKey, openTabsKey])

      useEffect(() => {
        if (!doc) return
        refreshDoc(doc.id, prefs.langOut)
      }, [prefs.langOut])

      useEffect(() => {
        if (job && job.status === 'error' && job.error) setError(job.error)
      }, [job && job.status])

      useEffect(() => {
        if (!env || !env.installing) return
        const timer = window.setInterval(refreshEnv, 1500)
        return () => window.clearInterval(timer)
      }, [env, refreshEnv])

      useEffect(() => {
        if (!job || (job.status !== 'running' && job.status !== 'queued')) return
        let alive = true
        const timer = window.setInterval(async () => {
          try {
            const data = await request('/jobs/' + job.id)
            if (!alive) return
            const next = data.job
            setJob((prev) => {
              if (
                prev &&
                next &&
                prev.id === next.id &&
                prev.status === next.status &&
                prev.done === next.done &&
                prev.failed === next.failed &&
                prev.total === next.total &&
                prev.detail === next.detail &&
                prev.current === next.current &&
                prev.error === next.error
              ) {
                return prev
              }
              return next
            })
            if (next.done !== doneRef.current) {
              doneRef.current = next.done
              if (doc) refreshDoc(doc.id, prefs.langOut)
            }
            if (next.status !== 'running' && next.status !== 'queued') {
              if (doc) refreshDoc(doc.id, prefs.langOut)
            }
          } catch (failure) {
            /* keep polling */
          }
        }, 1200)
        return () => {
          alive = false
          window.clearInterval(timer)
        }
      }, [job && job.id, job && job.status, doc && doc.id, prefs.langOut, refreshDoc])

      const uploadFile = useCallback(
        async (file) => {
          if (!file) {
            console.info(CLIENT_TAG, 'upload cancelled (no file selected)')
            return
          }
          console.info(CLIENT_TAG, 'upload start', file.name, file.size)
          setBusy(true)
          setError('')
          try {
            const data = await request('/docs?lang=' + encodeURIComponent(prefs.langOut), {
              method: 'POST',
              headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(file.name) },
              body: file,
            })
            setDoc(data.doc)
            setPage(1)
            setJob(null)
            console.info(CLIENT_TAG, 'upload ok', data.doc.id, data.doc.pages + ' pages')
            try {
              window.localStorage.setItem(docKey, data.doc.id)
            } catch (error) {
              /* ignore */
            }
            setRecentIds((current) => {
              const next = [data.doc.id, ...current.filter((item) => item !== data.doc.id)].slice(0, RECENT_LIMIT)
              writeRecentIds(recentKey, next)
              return next
            })
            setActiveTabId(data.doc.id)
            setOpenTabIds((current) => {
              if (current.includes(data.doc.id)) return current
              const next = [...current, data.doc.id].slice(-OPEN_TAB_LIMIT)
              writeOpenTabs(openTabsKey, next)
              return next
            })
            refreshDocs()
          } catch (failure) {
            console.warn(CLIENT_TAG, 'upload failed', failure.message)
            setError(failure.message || t('openFailed'))
            if (failure.code === 'ENV_NOT_READY') setEnv(failure.probe || env)
          } finally {
            setBusy(false)
          }
        },
        [prefs.langOut, refreshDocs, env, docKey, recentKey, openTabsKey],
      )

      const openFile = useCallback(async () => {
        const input = fileRef.current
        if (!input) {
          console.warn(CLIENT_TAG, 'file input is not mounted')
          return
        }
        const file = input.files && input.files[0]
        input.value = ''
        console.info(CLIENT_TAG, 'file picker result', file ? file.name : '(cancelled)')
        await uploadFile(file)
      }, [uploadFile])

      const pickFile = useCallback(() => {
        const input = fileRef.current
        console.info(CLIENT_TAG, 'open clicked, input mounted:', Boolean(input))
        if (input) input.click()
      }, [])

      const openDoc = useCallback(
        async (id) => {
          setBusy(true)
          setError('')
          try {
            const data = await request('/docs/' + id + '?lang=' + encodeURIComponent(prefs.langOut))
            setActiveTabId(data.doc.id)
            setDoc(data.doc)
            setPage(1)
            setJob(null)
            try {
              window.localStorage.setItem(docKey, data.doc.id)
            } catch (error) {
              /* ignore */
            }
            setRecentIds((current) => {
              const next = [data.doc.id, ...current.filter((item) => item !== data.doc.id)].slice(0, RECENT_LIMIT)
              writeRecentIds(recentKey, next)
              return next
            })
            setOpenTabIds((current) => {
              if (current.includes(data.doc.id)) return current
              const next = [...current, data.doc.id].slice(-OPEN_TAB_LIMIT)
              writeOpenTabs(openTabsKey, next)
              return next
            })
          } catch (failure) {
            setError(failure.message)
          } finally {
            setBusy(false)
          }
        },
        [prefs.langOut, docKey, recentKey, openTabsKey],
      )

      const translate = useCallback(
        async (pages, force) => {
          if (!doc) return
          console.info(
            CLIENT_TAG,
            'translate requested',
            Array.isArray(pages) && pages.length ? pages.join(',') : 'all',
            force ? 'force' : '',
          )
          if (!prefs.provider || !prefs.dshModel) {
            setError(t('needKey'))
            setDrawer(true)
            return
          }
          setError('')
          try {
            const body = {
              source: 'dsh',
              provider: prefs.provider,
              model: prefs.dshModel,
              langOut: prefs.langOut,
              customPrompt: prefs.customPrompt,
              qps: prefs.qps,
              batchSize: prefs.batchSize,
              parallel: prefs.parallel,
            }
            if (Array.isArray(pages) && pages.length) body.pages = pages
            if (force) body.force = true
            const data = await request('/docs/' + doc.id + '/translate', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            })
            doneRef.current = 0
            setJob(data.job)
            refreshDoc(doc.id, prefs.langOut)
          } catch (failure) {
            console.warn(CLIENT_TAG, 'translate failed', failure.message)
            setError(failure.message)
            if (failure.code === 'ENV_NOT_READY') {
              setEnv(failure.probe || env)
              setDrawer(true)
            }
            if (failure.code === 'MODEL_UNAVAILABLE') setDrawer(true)
          }
        },
        [doc, prefs, refreshDoc, env],
      )

      const stopJob = useCallback(async () => {
        if (!job) return
        try {
          const data = await request('/jobs/' + job.id + '/cancel', { method: 'POST' })
          setJob(data.job)
        } catch (failure) {
          setError(failure.message)
        }
      }, [job])

      const installEnv = useCallback(async () => {
        setError('')
        try {
          await request('/env/install', { method: 'POST' })
          await refreshEnv()
        } catch (failure) {
          setError(failure.message)
        }
      }, [refreshEnv])

      const goPage = useCallback(
        (target) => {
          if (!doc) return
          const clamped = Math.min(doc.pages, Math.max(1, target))
          if (unifiedSync && syncScrollRef.current) {
            const scroller = syncScrollRef.current
            const node = scroller.querySelector('[data-page="' + clamped + '"]')
            if (node) {
              const offset =
                node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
              scroller.scrollTop = Math.max(0, offset)
            }
            setPage(clamped)
            return
          }
          const now = performance.now()
          for (const [side, container] of [
            ['left', leftRef.current],
            ['right', rightRef.current],
          ]) {
            if (!container) continue
            const node = container.querySelector('[data-page="' + clamped + '"]')
            if (node) {
              syncGuard.current[side] = { top: node.offsetTop, left: container.scrollLeft, at: now }
              container.scrollTop = node.offsetTop
            }
          }
          setPage(clamped)
        },
        [doc, unifiedSync],
      )

      const onUnifiedScroll = useCallback(
        (event) => {
          const scroller = (event && event.currentTarget) || syncScrollRef.current
          if (!scroller || !doc) return
          setCtxMenu(null)
          setPatchSel((prev) => (prev && prev.mode === 'bar' ? null : prev))
          if (pageRaf.current) return
          pageRaf.current = window.requestAnimationFrame(() => {
            pageRaf.current = 0
            const curMax = Math.max(1, scroller.scrollHeight - scroller.clientHeight)
            const ratio = Math.min(1, Math.max(0, scroller.scrollTop / curMax))
            const nextPage = Math.min(doc.pages, Math.max(1, Math.round(ratio * (doc.pages - 1)) + 1))
            setPage((prev) => (prev === nextPage ? prev : nextPage))
          })
        },
        [doc],
      )

      const onScroll = useCallback(
        (event) => {
          const container = (event && event.currentTarget) || leftRef.current
          if (!container || !doc) return
          const side = container === rightRef.current ? 'right' : 'left'
          const now = performance.now()
          const guard = syncGuard.current[side]
          if (
            guard &&
            now - guard.at < 150 &&
            Math.abs(container.scrollTop - guard.top) <= 2 &&
            Math.abs(container.scrollLeft - guard.left) <= 2
          ) {
            syncGuard.current[side] = null
            return
          }
          syncGuard.current[side] = null

          if (prefs.syncScroll) {
            const otherSide = side === 'left' ? 'right' : 'left'
            const other = otherSide === 'right' ? rightRef.current : leftRef.current
            if (other) {
              const max = Math.max(1, container.scrollHeight - container.clientHeight)
              const otherMax = Math.max(0, other.scrollHeight - other.clientHeight)
              const targetTop = unifiedSync
                ? other.scrollTop
                : Math.abs(otherMax - max) < 4
                  ? container.scrollTop
                  : container.scrollTop * (otherMax / max)
              const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth)
              const otherMaxLeft = Math.max(0, other.scrollWidth - other.clientWidth)
              const targetLeft =
                maxLeft > 0 && otherMaxLeft > 0
                  ? Math.abs(otherMaxLeft - maxLeft) < 4
                    ? container.scrollLeft
                    : container.scrollLeft * (otherMaxLeft / maxLeft)
                  : other.scrollLeft
              const movedTop = !unifiedSync && Math.abs(other.scrollTop - targetTop) >= 0.5
              const movedLeft = Math.abs(other.scrollLeft - targetLeft) >= 0.5
              if (movedTop || movedLeft) {
                syncGuard.current[otherSide] = { top: targetTop, left: targetLeft, at: now }
                if (movedTop) other.scrollTop = targetTop
                if (movedLeft) other.scrollLeft = targetLeft
              }
            }
          }

          if (!unifiedSync && !pageRaf.current) {
            pageRaf.current = window.requestAnimationFrame(() => {
              pageRaf.current = 0
              const curMax = Math.max(1, container.scrollHeight - container.clientHeight)
              const ratio = Math.min(1, Math.max(0, container.scrollTop / curMax))
              const nextPage = Math.min(doc.pages, Math.max(1, Math.round(ratio * (doc.pages - 1)) + 1))
              setPage((prev) => (prev === nextPage ? prev : nextPage))
            })
          }
        },
        [doc, prefs.syncScroll, unifiedSync],
      )

      const exportPdf = useCallback(() => {
        if (!doc) return
        if (translatedMap.size === 0) {
          setError(t('noTranslated'))
          return
        }
        const url = API + '/docs/' + doc.id + '/export?lang=' + encodeURIComponent(prefs.langOut)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.rel = 'noopener'
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
      }, [doc, prefs.langOut, translatedMap])

      const clearCache = useCallback(async () => {
        if (!doc) return
        try {
          await request('/cache/clear', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: doc.id }),
          })
          await refreshDoc(doc.id, prefs.langOut)
          setError(t('clearCacheDone'))
        } catch (failure) {
          setError(failure.message)
        }
      }, [doc, prefs.langOut, refreshDoc])

      const removeDoc = useCallback(async () => {
        if (!doc) return
        try {
          await request('/docs/' + doc.id, { method: 'DELETE' })
          setDoc(null)
          setJob(null)
          try {
            window.localStorage.removeItem(docKey)
          } catch (error) {
            /* ignore */
          }
          setRecentIds((current) => {
            const next = current.filter((item) => item !== doc.id)
            writeRecentIds(recentKey, next)
            return next
          })
          setOpenTabIds((current) => {
            const next = current.filter((item) => item !== doc.id)
            writeOpenTabs(openTabsKey, next)
            return next
          })
          refreshDocs()
        } catch (failure) {
          setError(failure.message)
        }
      }, [doc, refreshDocs, docKey, recentKey, openTabsKey])

      const translatedCount = translatedMap.size
      const envReady = env && env.ready
      const canTranslate =
        !!doc && (!job || job.status === 'done' || job.status === 'error' || job.status === 'cancelled')

      const jobActive = !!job && (job.status === 'running' || job.status === 'queued')

      const closeOpenTab = (id, event) => {
        if (event) event.stopPropagation()
        const current = openTabIds.filter((item) => item !== id)
        writeOpenTabs(openTabsKey, current)
        setOpenTabIds(current)
        if (activeTabId !== id && (!doc || doc.id !== id)) return
        const index = openTabIds.indexOf(id)
        const nextId = current[Math.min(index, current.length - 1)]
        if (nextId) {
          setActiveTabId(nextId)
          openDoc(nextId)
        } else {
          setActiveTabId(null)
          setDoc(null)
          setJob(null)
          try {
            window.localStorage.removeItem(docKey)
          } catch (error) {
            /* ignore */
          }
        }
      }

      useEffect(() => {
        if (!doc || !doc.id || jobActive) return undefined
        let alive = true
        const timer = window.setInterval(async () => {
          if (!alive || (typeof document !== 'undefined' && document.hidden)) return
          try {
            const data = await request('/docs/' + doc.id + '/revisions?lang=' + encodeURIComponent(prefs.langOut))
            if (!alive || !Array.isArray(data.translated)) return
            setDoc((current) => {
              if (!current || current.id !== doc.id) return current
              const curSig = (Array.isArray(current.translated) ? current.translated : [])
                .map((entry) => entry.page + ':' + entry.v)
                .join(',')
              if (curSig === String(data.signature || '')) return current
              return { ...current, translated: data.translated }
            })
          } catch (failure) {
            /* best-effort hot refresh */
          }
        }, 2500)
        return () => {
          alive = false
          window.clearInterval(timer)
        }
      }, [doc && doc.id, prefs.langOut, jobActive])

      useEffect(() => {
        if (!doc) autoRef.current = ''
        setPatchSel(null)
        setCtxMenu(null)
        setUndoPages([])
      }, [doc && doc.id, prefs.langOut])

      useEffect(() => {
        if (!patchMode && !patchSel && !ctxMenu) return undefined
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          if (ctxMenu) setCtxMenu(null)
          else if (patchSel) setPatchSel(null)
          else if (patchMode) setPatchMode(false)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [patchMode, patchSel, ctxMenu])

      const updatePageVersion = useCallback((pageNum, nextVersion) => {
        setDoc((current) => {
          if (!current) return current
          const list = Array.isArray(current.translated) ? current.translated.slice() : []
          const idx = list.findIndex((item) => item.page === pageNum)
          if (idx >= 0) list[idx] = { page: pageNum, v: nextVersion }
          else list.push({ page: pageNum, v: nextVersion })
          return { ...current, translated: list }
        })
      }, [])

      const runRegionPatch = useCallback(
        async (mode, text) => {
          if (!doc || !patchSel) return
          setPatchSel((prev) => (prev ? { ...prev, applying: true, err: '' } : prev))
          try {
            const data = await request('/docs/' + doc.id + '/page/' + patchSel.page + '/patch', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                langOut: prefs.langOut,
                mode,
                rect: patchSel.pdfRect,
                text: mode === 'text' ? text : undefined,
              }),
            })
            updatePageVersion(patchSel.page, data.v)
            setUndoPages((prev) => [...prev.filter((p) => p !== patchSel.page), patchSel.page])
            setPatchSel(null)
          } catch (failure) {
            setPatchSel((prev) => (prev ? { ...prev, applying: false, err: failure.message || '修补失败' } : prev))
          }
        },
        [doc, patchSel, prefs.langOut, updatePageVersion],
      )

      const runRegionRetranslate = useCallback(
        async (targetSel, overrideHint) => {
          if (!doc || !targetSel) return
          const hintValue = overrideHint !== undefined ? overrideHint : targetSel.hint || ''
          setPatchSel((prev) => (prev ? { ...prev, mode: 'edit', loading: true, err: '' } : prev))
          try {
            const transPageEl =
              rightRef.current && rightRef.current.querySelector('[data-page="' + targetSel.page + '"] canvas')
            const origPageEl =
              leftRef.current && leftRef.current.querySelector('[data-page="' + targetSel.page + '"] canvas')
            const transImage = cropCanvasRegion(transPageEl, targetSel.screenRect, 0.12)
            let origImage = cropCanvasRegion(origPageEl, targetSel.screenRect, 0.12)
            if (!origImage && origPdfDoc) {
              origImage = await renderOrigRegionImage(origPdfDoc, targetSel.page, targetSel.pdfRect)
            }
            const data = await request('/docs/' + doc.id + '/page/' + targetSel.page + '/retranslate-region', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                langOut: prefs.langOut,
                provider: prefs.provider,
                model: prefs.dshModel,
                rect: targetSel.pdfRect,
                origImage,
                transImage,
                hint: hintValue,
              }),
            })
            setPatchSel((prev) =>
              prev && prev.id === targetSel.id
                ? {
                    ...prev,
                    loading: false,
                    text: data.text || prev.text,
                    usedVision: !!data.usedVision,
                    imageFormat: data.imageFormat || '',
                    visionError: data.visionError || '',
                    err: '',
                  }
                : prev,
            )
          } catch (failure) {
            setPatchSel((prev) =>
              prev && prev.id === targetSel.id
                ? { ...prev, loading: false, err: failure.message || '重译失败，可直接手动输入' }
                : prev,
            )
          }
        },
        [doc, origPdfDoc, prefs.langOut, prefs.provider, prefs.dshModel],
      )

      const undoPatch = useCallback(
        async (specificPage) => {
          if (!doc) return
          const pageNum = specificPage || undoPages[undoPages.length - 1]
          if (!pageNum) return
          setError('')
          try {
            const data = await request('/docs/' + doc.id + '/page/' + pageNum + '/undo', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ langOut: prefs.langOut }),
            })
            updatePageVersion(pageNum, data.v)
            setUndoPages((prev) => prev.filter((p) => p !== pageNum))
          } catch (failure) {
            setError(failure.message)
          }
        },
        [doc, undoPages, prefs.langOut, updatePageVersion],
      )

      const onTransContextMenu = useCallback(
        (event) => {
          if (!doc) return
          const pageEl = event.target && event.target.closest ? event.target.closest('.bdoc-page') : null
          if (!pageEl) return
          const pageNum = Number.parseInt(pageEl.getAttribute('data-page') || '', 10)
          if (!Number.isFinite(pageNum) || !translatedMap.has(pageNum)) return
          event.preventDefault()
          setPatchSel(null)
          setCtxMenu({ page: pageNum, x: event.clientX, y: event.clientY })
        },
        [doc, translatedMap],
      )

      useEffect(() => {
        if (!patchMode) return undefined
        const node = rightRef.current
        if (!node) return undefined
        let box = null
        let pageEl = null
        let pageNum = 0
        let pageRect = null
        let startX = 0
        let startY = 0
        const clampX = (v) => Math.max(pageRect.left, Math.min(pageRect.right, v))
        const clampY = (v) => Math.max(pageRect.top, Math.min(pageRect.bottom, v))
        const down = (event) => {
          if (event.button !== 0) return
          const targetPage = event.target && event.target.closest ? event.target.closest('.bdoc-page') : null
          if (!targetPage) return
          const num = Number.parseInt(targetPage.getAttribute('data-page') || '', 10)
          if (!Number.isFinite(num) || !translatedMap.has(num)) return
          pageEl = targetPage
          pageNum = num
          pageRect = pageEl.getBoundingClientRect()
          if (!(pageRect.width > 0) || !(pageRect.height > 0)) return
          setPatchSel(null)
          setCtxMenu(null)
          startX = clampX(event.clientX)
          startY = clampY(event.clientY)
          box = document.createElement('div')
          box.className = 'bdoc-patchbox'
          document.body.appendChild(box)
          event.preventDefault()
        }
        const move = (event) => {
          if (!box || !pageRect) return
          const curX = clampX(event.clientX)
          const curY = clampY(event.clientY)
          box.style.left = Math.min(startX, curX) + 'px'
          box.style.top = Math.min(startY, curY) + 'px'
          box.style.width = Math.abs(curX - startX) + 'px'
          box.style.height = Math.abs(curY - startY) + 'px'
        }
        const up = (event) => {
          if (!box || !pageRect) return
          box.remove()
          box = null
          const curX = clampX(event.clientX)
          const curY = clampY(event.clientY)
          const left = Math.min(startX, curX)
          const top = Math.min(startY, curY)
          const width = Math.abs(curX - startX)
          const height = Math.abs(curY - startY)
          const curRect = pageRect
          const num = pageNum
          pageEl = null
          pageRect = null
          if (width < 10 || height < 10) return
          const screenRect = [
            (left - curRect.left) / curRect.width,
            (top - curRect.top) / curRect.height,
            (left + width - curRect.left) / curRect.width,
            (top + height - curRect.top) / curRect.height,
          ]
          const pdfRect = unrotateNormalizedRect(screenRect, rotate)
          setPatchSel({
            id: Date.now(),
            page: num,
            screenRect,
            pdfRect,
            viewBox: { left, top, right: left + width, bottom: top + height, width, height },
            mode: 'bar',
            text: '',
            hint: '',
            loading: false,
            applying: false,
            usedVision: null,
            err: '',
          })
        }
        node.addEventListener('mousedown', down)
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', up)
        return () => {
          node.removeEventListener('mousedown', down)
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', up)
          if (box) box.remove()
        }
      }, [patchMode, doc && doc.id, unifiedSync, layout, rotate, translatedMap])

      useEffect(() => {
        if (!hand) return undefined
        const nodes = [leftRef.current, rightRef.current].filter(Boolean)
        const cleanups = nodes.map((node) => {
          const yNode = unifiedSync && syncScrollRef.current ? syncScrollRef.current : node
          let active = false
          let x = 0
          let y = 0
          let left = 0
          let top = 0
          const down = (event) => {
            if (event.button !== 0) return
            active = true
            x = event.clientX
            y = event.clientY
            left = node.scrollLeft
            top = yNode.scrollTop
            node.classList.add('is-panning')
            event.preventDefault()
          }
          const move = (event) => {
            if (!active) return
            node.scrollLeft = left - (event.clientX - x)
            yNode.scrollTop = top - (event.clientY - y)
          }
          const up = () => {
            active = false
            node.classList.remove('is-panning')
          }
          node.addEventListener('mousedown', down)
          window.addEventListener('mousemove', move)
          window.addEventListener('mouseup', up)
          return () => {
            node.removeEventListener('mousedown', down)
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', up)
            node.classList.remove('is-panning')
          }
        })
        return () => cleanups.forEach((cleanup) => cleanup())
      }, [hand, doc && doc.id, unifiedSync, layout])

      useEffect(() => {
        if (!marquee) return undefined
        const nodes = [leftRef.current, rightRef.current].filter(Boolean)
        const cleanups = nodes.map((node) => {
          const yNode = unifiedSync && syncScrollRef.current ? syncScrollRef.current : node
          let box = null
          let startX = 0
          let startY = 0
          const down = (event) => {
            if (event.button !== 0) return
            startX = event.clientX
            startY = event.clientY
            box = document.createElement('div')
            box.className = 'bdoc-marquee'
            document.body.appendChild(box)
            event.preventDefault()
          }
          const move = (event) => {
            if (!box) return
            const left = Math.min(startX, event.clientX)
            const top = Math.min(startY, event.clientY)
            box.style.left = left + 'px'
            box.style.top = top + 'px'
            box.style.width = Math.abs(event.clientX - startX) + 'px'
            box.style.height = Math.abs(event.clientY - startY) + 'px'
          }
          const up = (event) => {
            if (!box) return
            box.remove()
            box = null
            const rect = node.getBoundingClientRect()
            const yRect = yNode.getBoundingClientRect()
            const x = Math.min(startX, event.clientX) - rect.left
            const y = Math.min(startY, event.clientY) - yRect.top
            const width = Math.abs(event.clientX - startX)
            const height = Math.abs(event.clientY - startY)
            if (width < 12 || height < 12) return
            setZoom((value) => {
              const fit = Math.min(node.clientWidth / width, yNode.clientHeight / height)
              const next = Math.round(Math.min(8, Math.max(0.5, value * fit)) * 10) / 10
              const scale = value > 0 ? next / value : 1
              const left = (node.scrollLeft + x) * scale
              const top = (yNode.scrollTop + y) * scale
              if (next === value) {
                node.scrollLeft = left
                yNode.scrollTop = top
                marqueeScroll.current = null
              } else {
                marqueeScroll.current = { node, yNode, left, top }
              }
              writeZoom(surface, next)
              return next
            })
          }
          node.addEventListener('mousedown', down)
          window.addEventListener('mousemove', move)
          window.addEventListener('mouseup', up)
          return () => {
            node.removeEventListener('mousedown', down)
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', up)
            if (box) box.remove()
          }
        })
        return () => cleanups.forEach((cleanup) => cleanup())
      }, [marquee, doc && doc.id, surface, unifiedSync, layout])

      useEffect(() => {
        const pending = marqueeScroll.current
        if (!pending || !pending.node) return
        pending.node.scrollLeft = pending.left
        ;(pending.yNode || pending.node).scrollTop = pending.top
        marqueeScroll.current = null
      }, [zoom])

      useEffect(() => {
        if (!doc || !prefs.autoTranslate) return
        if (autoRef.current === doc.id) return
        if (jobActive) return
        if (translatedCount >= doc.pages) {
          autoRef.current = doc.id
          return
        }
        autoRef.current = doc.id
        console.info(CLIENT_TAG, 'auto translate on open', doc.id, 'pages=' + doc.pages)
        translate(null).catch(() => {})
      }, [doc && doc.id, prefs.autoTranslate, jobActive, translatedCount, translate])

      const banner =
        env && !env.ready
          ? h(
              'div',
              { className: 'bdoc-banner' },
              h(
                'span',
                { className: 'bdoc-banner-text' },
                '⚠ ' + t('notReady') + (env.missing && env.missing.length ? '：' + env.missing.join(', ') : ''),
              ),
              h(
                'button',
                {
                  className: 'bdoc-tbtn bdoc-tbtn-primary',
                  type: 'button',
                  onClick: installEnv,
                  disabled: env.installing,
                },
                env.installing ? t('installing') : t('install'),
              ),
            )
          : null

      const origPages = h(OrigPageList, {
        doc,
        pdfDoc: origPdfDoc,
        rotate,
        hand,
        marquee,
        containerRef: leftRef,
        observeRootRef: unifiedSync ? syncScrollRef : null,
        unified: unifiedSync,
        onScroll,
      })

      const transPages = h(TransPageList, {
        doc,
        langOut: prefs.langOut,
        translatedMap,
        jobActive,
        jobPages: job && job.pages,
        jobBusy: !!job,
        rotate,
        hand,
        marquee,
        patchMode,
        containerRef: rightRef,
        observeRootRef: unifiedSync ? syncScrollRef : null,
        unified: unifiedSync,
        onScroll,
        onTranslatePage: translate,
        onPageContextMenu: onTransContextMenu,
      })

      const stepZoom = (delta) => {
        setZoom((value) => {
          const next = Math.round(Math.min(8, Math.max(0.5, value + delta)) * 10) / 10
          writeZoom(surface, next)
          return next
        })
      }
      const zoomControl = (withPatch) =>
        h(ViewBar, {
          zoom: zoom,
          hand: hand,
          marquee: marquee,
          patchMode: withPatch ? patchMode : false,
          canUndo: withPatch ? undoPages.length > 0 : false,
          onStep: stepZoom,
          onPan: () => {
            setHand((value) => !value)
            setMarquee(false)
            setPatchMode(false)
            setPatchSel(null)
          },
          onMarquee: () => {
            setMarquee((value) => !value)
            setHand(false)
            setPatchMode(false)
            setPatchSel(null)
          },
          onPatch: withPatch
            ? () => {
                setPatchMode((value) => !value)
                setHand(false)
                setMarquee(false)
                setPatchSel(null)
                setCtxMenu(null)
              }
            : null,
          onUndo: withPatch ? () => undoPatch() : null,
          onRefresh: () => {
            setZoom(1)
            writeZoom(surface, 1)
            setRotate(0)
            setPatchSel(null)
            ;[syncScrollRef.current, leftRef.current, rightRef.current].forEach((node) => {
              if (!node) return
              node.scrollLeft = 0
              node.scrollTop = 0
            })
          },
        })
      const origHead = h(
        'div',
        { className: 'bdoc-pane-head' },
        h('span', null, t('original')),
        h('span', { className: 'bdoc-spacer' }),
        zoomControl(false),
      )
      const transHead = h(
        'div',
        { className: 'bdoc-pane-head' },
        h('span', null, t('translated')),
        h('span', { className: 'bdoc-spacer' }),
        jobActive
          ? h(
              'span',
              { className: 'bdoc-headprog', title: job.current || job.detail || '' },
              t('translatingProgress', { done: translatedCount, total: doc ? doc.pages : 0 }),
            )
          : null,
        zoomControl(true),
      )
      const origPane = h('div', { className: 'bdoc-pane' }, origHead, origPages)
      const transPane = h('div', { className: 'bdoc-pane' }, transHead, transPages)

      const stacked = layout === 'tb' || layout === 'bt'
      const single = layout === 'orig' || layout === 'trans'
      const showOrig = layout !== 'trans'
      const showTrans = layout !== 'orig'
      const origFirst = layout === 'lr' || layout === 'tb' || layout === 'orig'
      const panes = []
      if (unifiedSync) {
        panes.push(
          h(
            'div',
            { key: 'sync', className: 'bdoc-sync-wrap' },
            h(
              'div',
              { className: 'bdoc-sync-heads' },
              h('div', { className: 'bdoc-sync-head' }, origFirst ? origHead : transHead),
              h('div', { className: 'bdoc-sync-head' }, origFirst ? transHead : origHead),
            ),
            h(
              'div',
              {
                className: 'bdoc-sync-scroll' + (zoom > 1 ? ' is-zoomed' : ''),
                ref: syncScrollRef,
                onScroll: onUnifiedScroll,
              },
              h(
                'div',
                { className: 'bdoc-sync-cols' },
                origFirst ? origPages : transPages,
                origFirst ? transPages : origPages,
              ),
            ),
          ),
        )
      } else if (origFirst) {
        if (showOrig) panes.push(origPane)
        if (showTrans) panes.push(transPane)
      } else {
        if (showTrans) panes.push(transPane)
        if (showOrig) panes.push(origPane)
      }
      const closeNav = () => {
        setNavOpen(false)
        writeNav(surface, { open: false, mode: navMode })
      }
      const body = doc
        ? h(
            'div',
            {
              className: 'bdoc-main' + (stacked ? ' is-stack' : '') + (single ? ' is-single' : ''),
              style: { '--bdoc-zoom': String(zoom) },
            },
            h('div', { className: 'bdoc-reader' }, panes),
            navOpen
              ? h(
                  React.Fragment,
                  null,
                  h('div', { className: 'bdoc-navmask', onClick: closeNav }),
                  h(NavDrawer, {
                    docId: doc.id,
                    pdfDoc: origPdfDoc,
                    pages: doc.pages,
                    page,
                    outline,
                    mode: navMode,
                    translated: translatedMap,
                    onGo: goPage,
                    onClose: closeNav,
                    onMode: (mode) => {
                      setNavMode(mode)
                      writeNav(surface, { open: true, mode })
                    },
                  }),
                )
              : null,
          )
        : h(DocList, {
            docs: pickRecent(docs, recentIds),
            onOpen: openDoc,
            onPick: pickFile,
            onFile: uploadFile,
            busy,
            hint: surface === 'tab' ? t('emptyHintTab') : t('emptyHint'),
          })

      const menuItem = (label, action, disabled) =>
        h(
          'button',
          {
            className: 'bdoc-menuitem',
            type: 'button',
            disabled: !!disabled,
            onClick: () => {
              setMenuOpen(false)
              action()
            },
          },
          label,
        )

      const menu = menuOpen
        ? h(
            React.Fragment,
            null,
            h('div', { className: 'bdoc-menu-backdrop', onClick: () => setMenuOpen(false) }),
            h(
              'div',
              { className: 'bdoc-menu' },
              doc ? menuItem('＋ ' + t('open'), pickFile) : null,
              doc ? menuItem('⇩ ' + t('exportPdf'), exportPdf, translatedCount === 0) : null,
              menuItem('⚙ ' + t('settings'), () => setDrawer(true)),
              doc
                ? menuItem(t('backToList'), () => {
                    setDoc(null)
                    setJob(null)
                  })
                : null,
            ),
          )
        : null

      if (surface === 'page' && !workspace) {
        return h(
          'div',
          { ref: rootRef, className: 'bdoc-root' },
          h(
            'div',
            { className: 'bdoc-welcome' },
            h(
              'div',
              { className: 'bdoc-home' },
              h('h1', { className: 'bdoc-hero-title' }, t('bindWorkspace')),
              h('p', { className: 'bdoc-hero-hint' }, t('workspaceHint')),
              h(
                'button',
                {
                  className: 'bdoc-btn bdoc-btn-primary',
                  type: 'button',
                  disabled: workspaceBusy,
                  onClick: pickWorkspace,
                },
                workspaceBusy ? t('opening') : t('chooseWorkspace'),
              ),
              error ? h('div', { className: 'bdoc-err', onClick: () => setError('') }, '⚠ ' + error) : null,
            ),
          ),
        )
      }

      return h(
        'div',
        { ref: rootRef, className: 'bdoc-root' + (surface === 'tab' ? ' is-tab' : '') + (narrow ? ' is-narrow' : '') },
        h('input', {
          ref: fileRef,
          type: 'file',
          accept: 'application/pdf,.pdf',
          style: { display: 'none' },
          onChange: openFile,
        }),
        h(
          'div',
          { className: 'bdoc-top' },
          doc ? null : h('span', { className: 'bdoc-topname' }, t('panel')),
          doc
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'bdoc-iconbtn' + (navOpen ? ' is-on' : ''),
                  title: t('navOutline'),
                  'aria-label': t('navOutline'),
                  onClick: () => {
                    setLayoutOpen(false)
                    setMenuOpen(false)
                    setNavOpen((value) => {
                      const next = !value
                      writeNav(surface, { open: next, mode: navMode })
                      return next
                    })
                  },
                },
                h(NavIcon, { kind: 'outline' }),
              )
            : null,
          doc
            ? h(LayoutPicker, {
                value: layout,
                open: layoutOpen,
                onToggle: () => {
                  setMenuOpen(false)
                  setNavOpen(false)
                  setLayoutOpen((value) => !value)
                },
                onPick: (mode) => {
                  setLayout(mode)
                  setLayoutOpen(false)
                  writeLayout(surface, mode)
                },
              })
            : null,
          h('span', { className: 'bdoc-spacer' }),
          doc && canTranslate
            ? h(
                'button',
                { className: 'bdoc-btn bdoc-translate', type: 'button', onClick: () => translate(null) },
                h(SparkIcon),
                h('span', null, t('translateAll')),
              )
            : null,
          jobActive
            ? h(
                'span',
                { className: 'bdoc-jobpill', title: (job.current ? job.current + ' · ' : '') + (job.detail || '') },
                '● ' + job.done + '/' + (job.total || 0),
              )
            : null,
          doc && jobActive
            ? h(
                'button',
                { className: 'bdoc-btn bdoc-btn-danger', type: 'button', title: t('stop'), onClick: stopJob },
                '■',
              )
            : null,
          doc
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'bdoc-iconbtn',
                  title: t('exportPdf'),
                  'aria-label': t('exportPdf'),
                  disabled: translatedCount === 0,
                  onClick: exportPdf,
                },
                h(DownloadIcon),
              )
            : null,
          h(
            'button',
            {
              className: 'bdoc-iconbtn',
              type: 'button',
              title: t('menu'),
              onClick: () => {
                setLayoutOpen(false)
                setNavOpen(false)
                setMenuOpen((value) => !value)
              },
            },
            '⋯',
          ),
        ),
        h(
          'div',
          { className: 'bdoc-doctabs' },
          h(
            'div',
            { className: 'bdoc-doctabs-scroll', role: 'tablist' },
            openTabIds.map((id) => {
              const known = docs.find((item) => item.id === id) || (doc && doc.id === id ? doc : null)
              const name = known && known.name ? known.name : id.slice(0, 8)
              const active = activeTabId === id
              return h(
                'button',
                {
                  key: id,
                  type: 'button',
                  role: 'tab',
                  className: 'bdoc-doctab' + (active ? ' is-on' : ''),
                  title: name,
                  'aria-selected': active ? 'true' : 'false',
                  onClick: () => {
                    if (active) return
                    setActiveTabId(id)
                    openDoc(id)
                  },
                },
                h('span', null, name),
                h(
                  'span',
                  {
                    className: 'bdoc-doctab-x',
                    title: t('closeDocTab'),
                    onClick: (event) => closeOpenTab(id, event),
                  },
                  '×',
                ),
              )
            }),
            h(
              'button',
              {
                type: 'button',
                className: 'bdoc-doctab-add',
                title: t('open'),
                'aria-label': t('open'),
                onClick: pickFile,
              },
              '+',
            ),
          ),
        ),
        banner,
        error ? h('div', { className: 'bdoc-err', onClick: () => setError('') }, '⚠ ' + error) : null,
        body,
        menu,
        patchSel
          ? h(PatchPopover, {
              sel: patchSel,
              onRestore: () => runRegionPatch('restore'),
              onStartRewrite: () => runRegionRetranslate(patchSel),
              onRegenerate: () => runRegionRetranslate(patchSel, patchSel.hint),
              onApplyText: () => runRegionPatch('text', patchSel.text),
              onChangeText: (text) => setPatchSel((prev) => (prev ? { ...prev, text } : prev)),
              onChangeHint: (hint) => setPatchSel((prev) => (prev ? { ...prev, hint } : prev)),
              onClose: () => setPatchSel(null),
            })
          : null,
        ctxMenu
          ? h(
              React.Fragment,
              null,
              h('div', {
                className: 'bdoc-ctxmask',
                onClick: () => setCtxMenu(null),
                onContextMenu: (e) => {
                  e.preventDefault()
                  setCtxMenu(null)
                },
              }),
              h(
                'div',
                {
                  className: 'bdoc-ctxmenu',
                  style: {
                    left: Math.min((typeof window !== 'undefined' ? window.innerWidth : 1200) - 180, ctxMenu.x) + 'px',
                    top: Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 130, ctxMenu.y) + 'px',
                  },
                },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bdoc-ctxitem',
                    onClick: () => {
                      setCtxMenu(null)
                      setPatchMode(true)
                      setHand(false)
                      setMarquee(false)
                    },
                  },
                  t('patchRegion'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bdoc-ctxitem',
                    disabled: jobActive,
                    onClick: () => {
                      const p = ctxMenu.page
                      setCtxMenu(null)
                      translate([p], true)
                    },
                  },
                  t('retranslatePage'),
                ),
                undoPages.includes(ctxMenu.page)
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'bdoc-ctxitem',
                        onClick: () => {
                          const p = ctxMenu.page
                          setCtxMenu(null)
                          undoPatch(p)
                        },
                      },
                      t('patchUndo'),
                    )
                  : null,
              ),
            )
          : null,
        drawer
          ? h(SettingsDrawer, {
              prefs,
              setPrefs,
              env,
              models,
              jobActive,
              onInstall: installEnv,
              onCheck: () => refreshEnv(true),
              onClearCache: clearCache,
              onDelete: removeDoc,
              onClose: () => setDrawer(false),
              workspace,
              onPickWorkspace: pickWorkspace,
              workspaceBusy,
            })
          : null,
      )
    }

    function BabeldocTitle(props) {
      const name = useChipTitle(props && props.sessionId)
      return h('span', { className: 'bdoc-tabtitle' }, name || t('panel'))
    }

    function OpenTabButton() {
      const status = useOpenState()
      const failed = status.phase === 'failed'
      const opening = status.phase === 'opening'
      return h(
        'button',
        {
          type: 'button',
          className: 'bdoc-openbtn' + (failed ? ' is-failed' : ''),
          title: failed ? status.detail || t('openTabFailed') : t('guideHint'),
          'aria-label': t('openTab'),
          'aria-busy': opening ? 'true' : undefined,
          onClick: () => openBabeldocTab(),
        },
        h(BabeldocIcon, { size: 16 }),
        h('span', { className: 'bdoc-openbtn-label' }, opening ? t('opening') : t('openTab')),
      )
    }

    const WORKSPACE_KEY = 'babeldoc.workspace'

    function readWorkspaceBinding() {
      try {
        const raw = JSON.parse(window.localStorage.getItem(WORKSPACE_KEY) || 'null')
        if (!raw || !raw.id || !raw.path) return null
        return { id: String(raw.id), path: String(raw.path) }
      } catch (error) {
        return null
      }
    }

    function writeWorkspaceBinding(value) {
      try {
        window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ id: value.id, path: value.path }))
      } catch (error) {
        /* ignore */
      }
    }

    async function chooseWorkspace() {
      const ui = service('uiWorkspace')
      const spaces = service('workspaces')
      if (!ui || typeof ui.pickDirectory !== 'function' || !spaces || typeof spaces.create !== 'function') {
        throw new Error(t('workspaceUnavailable'))
      }
      const picked = await ui.pickDirectory()
      if (!picked) return null
      const created = await spaces.create({ path: picked })
      const next = { id: String(created.workspaceId), path: String(created.path || picked) }
      writeWorkspaceBinding(next)
      window.dispatchEvent(new CustomEvent('babeldoc:workspace', { detail: next }))
      return next
    }

    function BabeldocMainPage() {
      return h(BabeldocPage, { surface: 'page' })
    }

    function BabeldocTabPage(props) {
      return h(BabeldocPage, { surface: 'tab', sessionId: props && props.sessionId })
    }

    const CSS = [
      '.bdoc-root{position:relative;width:100%;height:100%;display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);font-size:14px;font-family:Inter,"Segoe UI","Microsoft YaHei","PingFang SC",Arial,sans-serif;overflow:hidden;}',
      '.bdoc-tabtitle{display:block;max-width:148px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.bdoc-openbtn{display:inline-flex;align-items:center;gap:6px;height:28px;max-width:148px;padding:0 8px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2329);font:inherit;font-size:12px;font-weight:600;cursor:pointer;}',
      '.bdoc-openbtn:hover{background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.12));}',
      '.bdoc-openbtn.is-failed{color:var(--dsw-alias-state-error-primary,#b91c1c);}',
      '.bdoc-openbtn-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.bdoc-root.is-narrow .bdoc-welcome{flex-direction:column;align-items:stretch;justify-content:flex-start;gap:18px;padding:16px 12px 24px;}',
      '.bdoc-root.is-narrow .bdoc-hero-title{font-size:20px;}',
      '.bdoc-root.is-narrow .bdoc-recent{max-width:none;}',
      '.bdoc-setmask.is-portrait{align-items:flex-start;padding:8px;}',
      '.bdoc-setwin.is-portrait{width:100%;height:auto;max-height:100%;overflow:hidden;border-radius:12px;}',
      '.bdoc-setwin.is-portrait .bdoc-setbody{flex-direction:column;min-height:0;}',
      '.bdoc-setwin.is-portrait .bdoc-setnav{width:100%;flex:none;flex-direction:row;flex-wrap:nowrap;overflow:hidden;border-right:none;border-bottom:1px solid #e8eaef;}',
      '.bdoc-setwin.is-portrait .bdoc-setnav.is-two{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));}',
      '.bdoc-setwin.is-portrait .bdoc-setnav.is-two button{display:inline-flex;align-items:center;width:100%;justify-content:center;text-align:center;padding:0 4px;}',
      '.bdoc-setwin.is-portrait .bdoc-setmain{min-height:0;flex:1;}',
      '.bdoc-setwin.is-portrait .bdoc-setpane{flex:1;min-height:180px;max-height:52vh;padding:16px;overflow:auto;}',
      '.bdoc-setwin.is-portrait .bdoc-setrow{flex-direction:column;align-items:stretch;gap:8px;}',
      '.bdoc-setwin.is-portrait select.bdoc-setctl{width:100%;}',
      '.bdoc-setwin.is-portrait .bdoc-setfoot{padding:0 16px;}',
      '.bdoc-setwin.is-portrait .bdoc-setgrid{grid-template-columns:1fr;}',
      '.bdoc-root.is-narrow .bdoc-top{min-height:35px;padding:1px 8px;}',
      '.bdoc-tbtn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:10px;background:var(--dsw-alias-bg-layer-1,#fff);cursor:pointer;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#1f2937);white-space:nowrap;}',
      '.bdoc-tbtn:hover{border-color:#3b63f3;color:#3b63f3;}',
      '.bdoc-tbtn:disabled{opacity:.5;cursor:default;}',
      '.bdoc-tbtn-primary{background:#3b63f3;border-color:#3b63f3;color:#fff;}',
      '.bdoc-tbtn-primary:hover{opacity:.92;color:#fff;}',
      '.bdoc-banner{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;background:#fffbeb;border-bottom:1px solid #fde68a;color:#92400e;font-size:13px;flex:none;}',
      '.bdoc-banner-text{min-width:0;flex:1 1 140px;}',
      '.bdoc-banner .bdoc-tbtn{flex:none;}',
      '.bdoc-err{padding:6px 16px;color:#b91c1c;background:#fef2f2;border-bottom:1px solid #fecaca;font-size:13px;cursor:pointer;flex:none;}',
      '.bdoc-pane{flex:1;min-width:0;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#d8e0ea);border-radius:0;overflow:hidden;background:var(--dsw-alias-bg-layer-1,#fff);}',
      '.bdoc-pane-head{display:flex;align-items:center;gap:8px;height:28px;padding:0 8px;border-bottom:1px solid var(--dsw-alias-border-l2,#e5eaf1);font-weight:700;font-size:13px;background:#f3f5f8;flex:none;position:relative;}',
      '.bdoc-headprog{font-size:12px;font-weight:600;color:#3b63f3;white-space:nowrap;}',
      '.bdoc-pages{flex:1;overflow:auto;padding:0;background:var(--dsw-alias-bg-layer-2,#f8fafc);}',
      '.bdoc-sync-wrap{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#d8e0ea);overflow:hidden;background:var(--dsw-alias-bg-layer-1,#fff);}',
      '.bdoc-sync-heads{display:flex;flex:none;background:#f3f5f8;}',
      '.bdoc-sync-head{flex:1 1 0;min-width:0;}',
      '.bdoc-sync-head + .bdoc-sync-head{border-left:1px solid var(--dsw-alias-border-l2,#d8e0ea);}',
      '.bdoc-sync-scroll{position:relative;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;background:var(--dsw-alias-bg-layer-2,#f8fafc);}',
      '.bdoc-sync-cols{display:flex;align-items:flex-start;min-height:100%;}',
      '.bdoc-pages.is-sync-col{flex:1 1 0;min-width:0;overflow:visible;}',
      '.bdoc-sync-scroll.is-zoomed .bdoc-pages.is-sync-col{overflow-x:auto;overflow-y:hidden;}',
      '.bdoc-pages.is-sync-col + .bdoc-pages.is-sync-col{border-left:1px solid var(--dsw-alias-border-l2,#d8e0ea);}',
      '.bdoc-pages.is-hand{cursor:grab;}',
      '.bdoc-pages.is-hand.is-panning{cursor:grabbing;user-select:none;}',
      '.bdoc-pages.is-marquee{cursor:crosshair;}',
      '.bdoc-pages.is-patch{cursor:crosshair;}',
      '.bdoc-marquee{position:fixed;z-index:80;border:1px solid #3b63f3;background:rgba(59,99,243,.12);pointer-events:none;}',
      '.bdoc-patchbox{position:fixed;z-index:82;border:1.5px solid #3b63f3;background:rgba(59,99,243,.10);border-radius:2px;pointer-events:none;box-shadow:0 0 0 1px rgba(255,255,255,.7);}',
      '.bdoc-patchpop{position:fixed;z-index:85;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);border:1px solid var(--dsw-alias-border-l2,#dbe3ee);border-radius:10px;box-shadow:0 12px 30px rgba(15,23,42,.18);padding:5px;}',
      '.bdoc-patchpop.is-edit{padding:10px;}',
      '.bdoc-patchbar{display:flex;align-items:center;gap:4px;}',
      '.bdoc-patchbtn{height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:7px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;}',
      '.bdoc-patchbtn:hover{background:var(--dsw-alias-bg-layer-2,#f3f5f8);}',
      '.bdoc-patchbtn.is-primary{border-color:#3b63f3;background:#3b63f3;color:#fff;}',
      '.bdoc-patchbtn.is-primary:hover{opacity:.92;}',
      '.bdoc-patchbtn.is-icon{width:28px;padding:0;border:none;background:transparent;color:#64748b;}',
      '.bdoc-patchbtn.is-icon:hover{background:#f1f5f9;color:#111827;}',
      '.bdoc-patchbtn:disabled{opacity:.45;cursor:default;}',
      '.bdoc-patchedit{display:flex;flex-direction:column;gap:8px;}',
      '.bdoc-patchedit-head{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;}',
      '.bdoc-patchtag{padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:600;background:#f1f5f9;color:#475569;}',
      '.bdoc-patchtag.is-v{background:#eef4ff;color:#3b63f3;}',
      '.bdoc-patchta{width:100%;min-height:76px;max-height:160px;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:7px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font:inherit;font-size:12.5px;line-height:1.45;resize:vertical;box-sizing:border-box;}',
      '.bdoc-patchhint{width:100%;height:30px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:7px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font:inherit;font-size:12px;box-sizing:border-box;}',
      '.bdoc-patcherr{font-size:11.5px;color:#dc2626;line-height:1.4;}',
      '.bdoc-patchedit-foot{display:flex;align-items:center;gap:6px;}',
      '.bdoc-ctxmask{position:fixed;inset:0;z-index:84;}',
      '.bdoc-ctxmenu{position:fixed;z-index:85;min-width:152px;padding:4px;display:flex;flex-direction:column;gap:2px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:10px;box-shadow:0 10px 28px rgba(15,23,42,.16);}',
      '.bdoc-ctxitem{display:flex;align-items:center;height:32px;padding:0 10px;border:none;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:500;text-align:left;cursor:pointer;white-space:nowrap;}',
      '.bdoc-ctxitem:hover{background:var(--dsw-alias-bg-layer-2,#f1f5f9);}',
      '.bdoc-ctxitem:disabled{opacity:.4;cursor:default;}',
      '.bdoc-page{position:relative;margin:0 auto 12px;background:#fff;border-radius:3px;box-shadow:0 1px 4px rgba(15,23,42,.08);overflow:hidden;width:calc(100% * var(--bdoc-zoom, 1));max-width:none;}',
      '.bdoc-viewbar{display:inline-flex;align-items:center;gap:2px;margin-left:8px;flex:none;color:var(--dsw-alias-label-primary,#111827);}',
      '.bdoc-viewbtn{width:26px;height:26px;border:none;border-radius:6px;background:transparent;color:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;}',
      '.bdoc-viewbtn:hover{background:rgba(15,23,42,.06);}',
      '.bdoc-viewbtn.is-on{color:#3b63f3;}',
      '.bdoc-viewbtn:disabled{opacity:.35;cursor:default;}',
      '.bdoc-pdf-canvas{position:absolute;inset:0;display:block;width:100%;height:100%;}',
      '.bdoc-textlayer{position:absolute;inset:0;text-align:initial;overflow:clip;opacity:.28;line-height:1;-webkit-text-size-adjust:none;-moz-text-size-adjust:none;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;caret-color:CanvasText;z-index:2;user-select:text;-webkit-user-select:text;}',
      '.bdoc-textlayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%;}',
      '.bdoc-textlayer > :not(.markedContent),.bdoc-textlayer .markedContent span:not(.markedContent){z-index:1;}',
      '.bdoc-textlayer span.markedContent{top:0;height:0;}',
      '.bdoc-textlayer span[role="img"]{user-select:none;-webkit-user-select:none;cursor:default;}',
      '.bdoc-textlayer ::selection{color:transparent;background:#3b63f3;}',
      '.bdoc-textlayer br::selection{background:transparent;}',
      '.bdoc-textlayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:0;cursor:default;user-select:none;-webkit-user-select:none;}',
      '.bdoc-pages.is-hand .bdoc-textlayer,.bdoc-pages.is-marquee .bdoc-textlayer,.bdoc-pages.is-patch .bdoc-textlayer{pointer-events:none;user-select:none;-webkit-user-select:none;}',
      '.hiddenCanvasElement,#hiddenCopyElement{position:absolute;top:0;left:0;width:0;height:0;display:none;}',
      '.bdoc-page-missing{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--dsw-alias-label-secondary,#94a3b8);font-size:13px;border:1px dashed var(--dsw-alias-border-l2,#d8e0ea);border-radius:6px;background:repeating-linear-gradient(45deg,#fbfdff,#fbfdff 10px,#f4f7fc 10px,#f4f7fc 20px);}',
      '.bdoc-setmask{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(17,24,39,.18);}',
      '.bdoc-setwin{width:min(720px,100%);height:min(480px,100%);display:flex;flex-direction:column;overflow:hidden;background:#fff;color:#111827;border-radius:12px;box-shadow:0 18px 42px -12px rgba(15,23,42,.14),0 0 0 1px rgba(15,23,42,.08);}',
      '.bdoc-setwin.is-max{width:100%;height:100%;max-height:none;border-radius:8px;}',
      '.bdoc-setwin.is-max .bdoc-setbody{flex:1;min-height:0;}',
      '.bdoc-setwin.is-max .bdoc-setmain{flex:1;min-height:0;display:flex;flex-direction:column;}',
      '.bdoc-setwin.is-max .bdoc-setpane{flex:1;min-height:0;max-height:none;overflow:auto;}',
      '.bdoc-sethead{height:38px;display:flex;align-items:center;gap:8px;padding:0 6px 0 14px;border-bottom:1px solid #e8eaef;font-size:12.5px;font-weight:500;color:#374151;flex:none;}',
      '.bdoc-sethead button{width:32px;height:24px;border:none;border-radius:4px;background:transparent;color:#6b7280;cursor:pointer;}',
      '.bdoc-sethead button:hover{background:#f3f4f6;color:#111827;}',
      '.bdoc-sethead button.is-close:hover{background:#ef4444;color:#fff;}',
      '.bdoc-setmark{width:18px;height:18px;border-radius:4px;background:#2563eb;flex:none;}',
      '.bdoc-setbody{flex:1;min-height:0;display:flex;}',
      '.bdoc-setnav{width:172px;flex:none;display:flex;flex-direction:column;gap:2px;padding:8px;background:#f8f9fb;border-right:1px solid #e8eaef;}',
      '.bdoc-setnav button{height:34px;padding:0 12px;border:none;border-radius:6px;background:transparent;color:#374151;font:inherit;font-size:13px;font-weight:500;text-align:left;cursor:pointer;white-space:nowrap;flex:none;}',
      '.bdoc-setnav button:hover{background:#eef1f6;}',
      '.bdoc-setnav button.is-on{background:#e8f0fe;color:#1d4ed8;}',
      '.bdoc-setmain{flex:1;min-width:0;display:flex;flex-direction:column;background:#fff;}',
      '.bdoc-setpane{flex:1;min-height:0;overflow:auto;padding:24px 32px;}',
      '.bdoc-setsection{padding-bottom:28px;}',
      '.bdoc-setsection + .bdoc-setsection{border-top:1px solid #eef0f4;padding-top:22px;}',
      '.bdoc-setpane h1{margin:0 0 20px;font-size:16px;font-weight:600;}',
      '.bdoc-setpane h2{margin:0 0 12px;font-size:12px;font-weight:500;color:#6b7280;}',
      '.bdoc-setpane hr{border:none;border-top:1px solid #eef0f4;margin:16px 0;}',
      '.bdoc-setlist{border-top:1px solid #eef0f4;border-bottom:1px solid #eef0f4;}',
      '.bdoc-setrow{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-top:1px solid #eef0f4;font-size:13.5px;}',
      '.bdoc-setrow>span:first-child{flex:none;white-space:nowrap;}',
      '.bdoc-setlist>.bdoc-setrow:first-child{border-top:none;}',
      '.bdoc-setctl{height:32px;padding:0 10px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#111827;font:inherit;font-size:13px;box-sizing:border-box;}',
      'select.bdoc-setctl{width:230px;max-width:100%;}',
      'textarea.bdoc-setctl{width:100%;height:96px;padding:10px;resize:none;}',
      '.bdoc-setgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;}',
      '.bdoc-setgrid label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#374151;}',
      '.bdoc-setpath{display:flex;gap:8px;}',
      '.bdoc-setpath input{flex:1;min-width:0;background:#f9fafb;font-family:Consolas,Menlo,monospace;font-size:12.5px;}',
      '.bdoc-setenv{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;}',
      '.bdoc-setdot{width:8px;height:8px;border-radius:50%;background:#f59e0b;flex:none;}',
      '.bdoc-setdot.is-ok{background:#10b981;}',
      '.bdoc-setbtn{height:32px;padding:0 12px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#374151;font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;}',
      '.bdoc-setbtn:hover{background:#f9fafb;}',
      '.bdoc-setbtn:disabled{background:#f9fafb;color:#9ca3af;cursor:default;}',
      '.bdoc-setbtn.is-primary{border-color:#2563eb;background:#2563eb;color:#fff;}',
      '.bdoc-setbtn.is-primary:hover{background:#1d4ed8;}',
      '.bdoc-setbtn.is-danger{border-color:#fecaca;background:#fef2f2;color:#dc2626;}',
      '.bdoc-setfoot{height:52px;display:flex;align-items:center;gap:8px;padding:0 32px;border-top:1px solid #eef0f4;flex:none;}',
      '.bdoc-setdirty{font-size:12px;color:#d97706;}',
      '.bdoc-setdirty.is-hidden{visibility:hidden;}',
      '.bdoc-setbrand{display:flex;align-items:center;gap:10px;margin-bottom:16px;font-size:15px;}',
      '.bdoc-setbrand span{padding:2px 8px;border-radius:999px;background:#f3f4f6;color:#4b5563;font-size:11.5px;font-family:Consolas,Menlo,monospace;}',
      '.bdoc-switch{position:relative;width:36px;height:20px;flex:none;}',
      '.bdoc-switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;}',
      '.bdoc-switch i{display:block;width:36px;height:20px;border-radius:999px;background:#d1d5db;}',
      '.bdoc-switch i:after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .15s;}',
      '.bdoc-switch input:checked+i{background:#2563eb;}',
      '.bdoc-switch input:checked+i:after{transform:translateX(16px);}',
      '.bdoc-envreport{font-size:10px;font-family:Consolas,Menlo,monospace;color:#334155;background:var(--dsw-alias-bg-layer-1,#f8fafc);border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:8px;padding:8px;white-space:pre-wrap;word-break:break-all;margin-top:8px;max-height:180px;overflow:auto;}',
      '.bdoc-setpane .bdoc-envreport{margin-top:12px;}',
      '.bdoc-spacer{flex:1;}',
      '.bdoc-btn{height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:9px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;}',
      '.bdoc-translate{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f2329);font-size:13px;font-weight:500;box-shadow:none;}',
      '.bdoc-translate:hover{background:var(--dsw-alias-bg-layer-2,#f4f6f8);}',
      '.bdoc-translate svg{color:var(--dsw-alias-label-secondary,#64748b);flex:none;}',
      '.bdoc-btn-primary{background:#3b63f3;border-color:#3b63f3;color:#fff;}',
      '.bdoc-btn-primary:hover{opacity:.92;}',
      '.bdoc-btn-danger{border-color:#fecaca;color:#dc2626;background:#fff;}',
      '.bdoc-btn:disabled{opacity:.5;cursor:default;}',
      '.bdoc-iconbtn{width:34px;height:34px;border:none;border-radius:8px;background:transparent;color:inherit;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;}',
      '.bdoc-iconbtn:hover{background:var(--dsw-alias-bg-layer-2,#f4f6f8);color:#3b63f3;}',
      '.bdoc-iconbtn.is-on{background:transparent;color:#3b63f3;}',
      '.bdoc-iconbtn:disabled{opacity:.35;cursor:default;}',
      '.bdoc-jobpill{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 9px;border-radius:999px;background:#eef4ff;color:#3b63f3;font-size:11px;font-weight:700;white-space:nowrap;}',
      '.bdoc-main{position:relative;flex:1;display:flex;gap:0;padding:0;min-height:0;}',
      '.bdoc-main.is-stack{flex-direction:column;}',
      '.bdoc-main.is-stack .bdoc-reader{flex-direction:column;}',
      '.bdoc-main.is-stack .bdoc-pane,.bdoc-main.is-single .bdoc-pane{flex:1 1 0;min-height:0;}',
      '.bdoc-navmask{position:absolute;inset:0;z-index:21;background:rgba(15,23,42,.12);}',
      '.bdoc-navdrawer{position:absolute;top:0;left:0;bottom:0;z-index:22;box-sizing:border-box;width:min(320px,52%);display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-1,#fff);border-right:1px solid var(--dsw-alias-border-l2,#e2e8f0);box-shadow:8px 0 24px rgba(15,23,42,.12);animation:bdoc-drawer-in .16s ease-out;}',
      '@keyframes bdoc-drawer-in{from{transform:translateX(-100%);}to{transform:none;}}',
      '.bdoc-navdrawer-head{display:flex;align-items:center;gap:8px;min-height:36px;padding:2px 8px;border-bottom:1px solid var(--dsw-alias-border-l2,#e5eaf1);flex:none;}',
      '.bdoc-navdrawer-head .bdoc-iconbtn{width:28px;height:28px;}',
      '.bdoc-navtabs{display:flex;align-items:center;gap:14px;flex:1;}',
      '.bdoc-navtab{height:28px;padding:0;border:none;background:transparent;color:var(--dsw-alias-label-tertiary,#94a3b8);font-size:13px;font-weight:500;cursor:pointer;}',
      '.bdoc-navtab.is-on{color:var(--dsw-alias-label-primary,#111827);font-weight:700;}',
      '.bdoc-navtab:disabled{opacity:.35;cursor:default;}',
      '.bdoc-navlist,.bdoc-thumblist{flex:1;min-height:0;overflow:auto;padding:8px;}',
      '.bdoc-navempty{margin:12px 8px;font-size:12px;color:var(--dsw-alias-label-secondary,#64748b);}',
      '.bdoc-outline{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:6px 8px;border:none;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;}',
      '.bdoc-outline.is-on{background:#eef4ff;color:#3b63f3;}',
      '.bdoc-outline-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;}',
      '.bdoc-outline-page{flex:none;font-size:12px;color:var(--dsw-alias-label-secondary,#64748b);}',
      '.bdoc-thumblist{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:10px 8px;align-content:start;}',
      '.bdoc-thumb{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;padding:0;border:none;background:transparent;cursor:pointer;}',
      '.bdoc-thumb-frame{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1/1.35;background:#fff;border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:4px;box-shadow:0 1px 2px rgba(15,23,42,.06);overflow:hidden;}',
      '.bdoc-thumb-frame canvas{display:block;max-width:100%;max-height:100%;width:auto;height:auto;}',
      '.bdoc-thumb.is-on .bdoc-thumb-frame{border-color:#3b63f3;box-shadow:0 0 0 1px #3b63f3;}',
      '.bdoc-thumb-no{font-size:11px;line-height:1.2;color:var(--dsw-alias-label-secondary,#64748b);}',
      '.bdoc-thumb.is-on .bdoc-thumb-no{color:#3b63f3;font-weight:600;}',
      '.bdoc-thumb-dot{position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%;background:#3b63f3;}',
      '.bdoc-layout{position:relative;flex:none;}',
      '.bdoc-layout-backdrop{position:fixed;inset:0;z-index:40;}',
      '.bdoc-layout-pop{position:absolute;top:calc(100% + 6px);left:0;z-index:41;display:flex;gap:4px;padding:6px;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.16);}',
      '.bdoc-layout-item{width:32px;height:32px;border:1px solid transparent;border-radius:8px;background:transparent;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
      '.bdoc-layout-item:hover{background:var(--dsw-alias-bg-layer-2,#f1f5f9);}',
      '.bdoc-layout-item.is-on{border-color:#3b63f3;background:#eef4ff;}',
      '.bdoc-reader{flex:1;min-width:0;min-height:0;display:flex;gap:0;padding:0;}',
      '.bdoc-welcome{flex:1;position:relative;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;min-height:0;padding:28px 32px 40px;overflow:auto;}',
      '.bdoc-home{width:100%;max-width:1120px;margin:0 auto;display:flex;flex-direction:column;gap:28px;}',
      '.bdoc-home-bar{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;}',
      '.bdoc-home-copy{min-width:0;display:flex;flex-direction:column;gap:6px;}',
      '.bdoc-hero-title{margin:0;font-size:22px;line-height:1.3;font-weight:600;}',
      '.bdoc-hero-hint{margin:0;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-secondary,#64748b);}',
      '.bdoc-recent{min-width:0;display:flex;flex-direction:column;gap:12px;}',
      '.bdoc-recent-head{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#111827);}',
      '.bdoc-filegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;align-items:stretch;}',
      '.bdoc-file{display:flex;flex-direction:column;align-items:stretch;min-width:0;height:100%;padding:0;overflow:hidden;border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:8px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;text-align:left;cursor:pointer;}',
      '.bdoc-file:hover{border-color:var(--dsw-alias-border-l1,#cbd5e1);}',
      '.bdoc-file-preview{display:flex;align-items:center;justify-content:center;height:148px;overflow:hidden;background:var(--dsw-alias-bg-layer-2,#f4f6f8);border-bottom:1px solid var(--dsw-alias-border-l2,#e5eaf1);}',
      '.bdoc-file-preview canvas{width:100%;height:100%;object-fit:cover;object-position:top center;background:var(--dsw-alias-bg-layer-1,#fff);}',
      '.bdoc-file-body{display:flex;flex-direction:column;gap:2px;min-width:0;padding:8px 10px 10px;}',
      '.bdoc-file-mark{width:22px;height:28px;border:1px solid var(--dsw-alias-border-l2,#d6dee9);border-radius:3px;background:var(--dsw-alias-bg-layer-1,#fff);position:relative;}',
      '.bdoc-file-mark:before{content:"";position:absolute;top:6px;left:4px;right:4px;height:1px;background:var(--dsw-alias-border-l2,#d6dee9);box-shadow:0 4px 0 var(--dsw-alias-border-l2,#d6dee9),0 8px 0 var(--dsw-alias-border-l2,#d6dee9);}',
      '.bdoc-file-name{max-width:100%;height:2.7em;font-size:13px;font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}',
      '.bdoc-file-meta{font-size:12px;color:var(--dsw-alias-label-secondary,#64748b);}',
      '.bdoc-page-missing.is-busy{color:#3b63f3;background:repeating-linear-gradient(45deg,#f5f8ff,#f5f8ff 10px,#eef3ff 10px,#eef3ff 20px);}',
      '.bdoc-spinner{width:26px;height:26px;border-radius:50%;border:3px solid #c7d4f5;border-top-color:#3b63f3;animation:bdoc-spin .8s linear infinite;}',
      '@keyframes bdoc-spin{to{transform:rotate(360deg);}}',
      '.bdoc-dropmask{position:absolute;inset:14px;border:2px dashed #3b63f3;border-radius:16px;background:rgba(59,99,243,.06);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#3b63f3;pointer-events:none;}',
      '.bdoc-top{display:flex;align-items:center;flex-wrap:nowrap;gap:8px;padding:1px 10px;min-height:35px;border-bottom:1px solid var(--dsw-alias-border-l2,#e5eaf1);flex:none;background:var(--dsw-alias-bg-layer-1,#fff);}',
      '.bdoc-top .bdoc-btn{height:28px;padding:0 10px;font-size:13px;border-radius:8px;flex:none;}',
      '.bdoc-top .bdoc-translate{font-weight:500;}',
      '.bdoc-top .bdoc-iconbtn{width:28px;height:28px;font-size:13px;flex:none;}',
      '.bdoc-top .bdoc-jobpill{flex:none;max-width:88px;overflow:hidden;text-overflow:ellipsis;}',
      '.bdoc-topname{font-size:14px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0;max-width:280px;}',
      '.bdoc-doctabs{display:flex;align-items:center;height:36px;flex:none;background:#fff;border-bottom:1px solid #e8eaef;}',
      '.bdoc-doctabs-scroll{display:flex;align-items:center;gap:4px;min-width:0;flex:1;padding:0 8px;overflow-x:auto;}',
      '.bdoc-doctab{display:inline-flex;align-items:center;gap:4px;max-width:220px;height:26px;padding:0 8px;border:none;border-radius:7px;background:transparent;color:#374151;font:inherit;font-size:12.5px;cursor:pointer;flex:none;}',
      '.bdoc-doctab:hover{background:#f3f4f6;}',
      '.bdoc-doctab span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.bdoc-doctab.is-on,.bdoc-doctab.is-on:hover{background:#e7e9ee;color:#111827;font-weight:500;}',
      '.bdoc-doctab-x{width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;color:#6b7280;font-size:13px;line-height:1;}',
      '.bdoc-doctab-x:hover{background:#e5e7eb;color:#111827;}',
      '.bdoc-doctab-add{width:18px;height:18px;margin-left:2px;padding:0;border:none;border-radius:4px;background:transparent;color:#9ca3af;font-size:16px;font-weight:400;line-height:16px;cursor:pointer;flex:none;}',
      '.bdoc-doctab-add:hover{color:#4b5563;background:#f3f4f6;}',
      '.bdoc-menu-backdrop{position:absolute;inset:0;z-index:40;}',
      '.bdoc-menu{position:absolute;top:48px;right:10px;z-index:41;min-width:180px;padding:6px;display:flex;flex-direction:column;gap:2px;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#e2e8f0);border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.16);}',
      '.bdoc-menuitem{display:flex;align-items:center;height:40px;padding:0 12px;border:none;background:none;border-radius:8px;font-size:13px;font-weight:600;color:inherit;text-align:left;cursor:pointer;white-space:nowrap;}',
      '.bdoc-menuitem:hover{background:var(--dsw-alias-bg-layer-2,#f1f5f9);}',
      '.bdoc-menuitem:disabled{opacity:.4;cursor:default;}',
      '@media (max-width:900px){',
      '.bdoc-btn{height:34px;padding:0 10px;font-size:12px;}',
      '.bdoc-top{padding:1px 10px;min-height:35px;}',
      '.bdoc-menu{top:46px;right:8px;}',
      '.bdoc-tbtn{height:34px;padding:0 10px;font-size:12px;border-radius:9px;}',
      '.bdoc-pages{padding:0;}',
      '.bdoc-page{max-width:100%;}',
      '.bdoc-setwin.is-max{width:100%;height:100%;max-height:none;border-radius:0;}',
      '.bdoc-setwin.is-max .bdoc-setpane{max-height:none;}',
      '.bdoc-banner{padding:6px 10px;font-size:12px;}',
      '}',
      '@media (max-height:520px){',
      '.bdoc-top{min-height:35px;padding:1px 10px;}',
      '.bdoc-welcome{padding:16px 12px 24px;}',
      '.bdoc-home-bar{align-items:stretch;flex-direction:column;}',
      '.bdoc-hero-title{font-size:18px;}',
      '}',
    ].join('\n')

    function injectStyles(css) {
      const tagId = 'babeldoc-pdf/styles'
      if (typeof document === 'undefined') return () => {}
      let tag = document.querySelector('style[data-plugin-css="' + tagId + '"]')
      if (!tag) {
        tag = document.createElement('style')
        tag.dataset.pluginCss = tagId
        document.head.appendChild(tag)
      }
      tag.textContent = css
      return () => tag.remove()
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'layout', 'uiWorkspace', 'workspaces'],
      apply(ctx) {
        try {
          console.info(CLIENT_TAG, 'client apply start', CLIENT_VERSION)
          ctx.effect(() => injectStyles(CSS), 'babeldoc-pdf: styles')
          ctx.effect(() => ctx.locale.register(NS, DICT), 'babeldoc-pdf: dictionaries')
          t = ctx.locale.bind(NS)
          activeCtx = ctx
          if (!connectTabType() && typeof window.setTimeout === 'function') {
            let left = 8
            const retry = () => {
              left -= 1
              if (!connectTabType() && left > 0) window.setTimeout(retry, 400)
            }
            window.setTimeout(retry, 200)
          }
          ctx.effect(() => {
            const disposers = [
              ctx.slots.inject('sidebar.panellist', () =>
                ctx.slots.register(
                  { name: 'sidebar.panellist', id: PANEL_ID, order: 30, label: () => t('panel'), locale: NS },
                  BabeldocIcon,
                ),
              ),
              ctx.slots.inject('main', () =>
                ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, BabeldocMainPage),
              ),
              ctx.slots.inject('sidebar.right.pane.tab', () =>
                ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS }, BabeldocTabPage),
              ),
              ctx.slots.inject('sidebar.right.pane.tab.title', () =>
                ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS }, BabeldocTitle),
              ),
              ctx.slots.inject('conversation.session.header.utilities', () =>
                ctx.slots.register(
                  {
                    name: 'conversation.session.header.utilities',
                    id: HEADER_ID,
                    order: 8,
                    label: () => t('openTab'),
                    locale: NS,
                  },
                  OpenTabButton,
                ),
              ),
            ]
            return () => {
              for (const dispose of disposers) dispose()
            }
          }, 'babeldoc-pdf: seats')
          ctx.effect(
            () => () => {
              if (typeof tabTypeDispose !== 'function') return
              try {
                tabTypeDispose()
              } catch (error) {
                console.warn(CLIENT_TAG, 'tab type dispose failed', error)
              }
              tabTypeDispose = undefined
            },
            'babeldoc-pdf: tab type',
          )
          console.info(CLIENT_TAG, 'client applied', CLIENT_VERSION)
        } catch (error) {
          console.error(CLIENT_TAG, 'client apply failed', error)
          throw error
        }
      },
    }
  },
})
