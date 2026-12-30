import { CLIENT_TAG, KEYS, TAB_ID, TAB_KIND } from './constants.js'
import { readStored, writeStored } from './data.js'
import { t } from './i18n.js'
import { BabeldocIcon } from './icons.js'
import { h, useEffect, useState } from './react.js'

export let activeCtx

export function setActiveCtx(ctx) {
  activeCtx = ctx
}

export function service(name) {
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

export let tabTypeDispose

export let openSerial = 0

export let openState = { phase: 'idle', detail: '' }

export const openListeners = new Set()

export const chipTitles = new Map()

export const chipListeners = new Set()

export function setChipTitle(sessionId, text) {
  const key = sessionId || 'default'
  const next = text || ''
  if (chipTitles.get(key) === next) return
  chipTitles.set(key, next)
  chipListeners.forEach((listener) => listener())
}

export function useChipTitle(sessionId) {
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

export function tabDefinition() {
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

export function connectTabType() {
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

export function setOpenState(phase, detail) {
  openState = { phase, detail: detail || '' }
  openListeners.forEach((listener) => listener())
}

export function useOpenState() {
  const [state, setState] = useState(openState)
  useEffect(() => {
    const listener = () => setState(openState)
    openListeners.add(listener)
    listener()
    return () => openListeners.delete(listener)
  }, [])
  return state
}

export function sessionOnScreen() {
  const sidebar = service('sidebarRight')
  if (!sidebar || !sidebar.mounted || typeof sidebar.mounted.getSnapshot !== 'function') return undefined
  try {
    return sidebar.mounted.getSnapshot()
  } catch (error) {
    return undefined
  }
}

export function panelCoveringConversation() {
  const layout = service('layout')
  if (!layout || !layout.panelInfo || typeof layout.panelInfo.getSnapshot !== 'function') return false
  try {
    return layout.panelInfo.getSnapshot().activePanelId != null
  } catch (error) {
    return false
  }
}

export function failOpen(token, cameFromPanel, error) {
  if (token !== openSerial) return
  console.warn(CLIENT_TAG, 'right tab did not open', error || '')
  setOpenState('failed', t('openTabFailed'))
  void cameFromPanel
}

export function openBabeldocTab() {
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

export function BabeldocTitle(props) {
  const name = useChipTitle(props && props.sessionId)
  return h('span', { className: 'bdoc-tabtitle' }, name || t('panel'))
}

export function OpenTabButton() {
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

export function disposeTabType() {
  if (typeof tabTypeDispose !== 'function') return
  try {
    tabTypeDispose()
  } catch (error) {
    console.warn(CLIENT_TAG, 'tab type dispose failed', error)
  }
  tabTypeDispose = undefined
}

export const WORKSPACE_KEY = KEYS.workspace

export function readWorkspaceBinding() {
  try {
    const raw = JSON.parse(readStored(WORKSPACE_KEY, 'null'))
    if (!raw || !raw.id || !raw.path) return null
    return { id: String(raw.id), path: String(raw.path) }
  } catch (error) {
    return null
  }
}

export function writeWorkspaceBinding(value) {
  writeStored(WORKSPACE_KEY, JSON.stringify({ id: value.id, path: value.path }))
}

export async function chooseWorkspace() {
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
