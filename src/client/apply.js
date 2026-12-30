import { CLIENT_TAG, CLIENT_VERSION, HEADER_ID, NS, PANEL_ID, TAB_ID } from './constants.js'
import { DICT, setTranslator, t } from './i18n.js'
import { BabeldocIcon } from './icons.js'
import { BabeldocMainPage, BabeldocTabPage } from './reader.js'
import { BabeldocTitle, OpenTabButton, connectTabType, disposeTabType, setActiveCtx } from './shell.js'
import { CLIENT_CSS, injectStyles } from './styles.js'

export const clientPlugin = {
  inject: ['slots', 'locale', 'sidebarRightTabs', 'layout', 'uiWorkspace', 'workspaces'],
  apply(ctx) {
    try {
      console.info(CLIENT_TAG, 'client apply start', CLIENT_VERSION)
      ctx.effect(() => injectStyles(CLIENT_CSS), 'babeldoc-pdf: styles')
      ctx.effect(() => ctx.locale.register(NS, DICT), 'babeldoc-pdf: dictionaries')
      setTranslator(ctx.locale.bind(NS))
      setActiveCtx(ctx)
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
      ctx.effect(() => disposeTabType, 'babeldoc-pdf: tab type')
      console.info(CLIENT_TAG, 'client applied', CLIENT_VERSION)
    } catch (error) {
      console.error(CLIENT_TAG, 'client apply failed', error)
      throw error
    }
  },
}

export default clientPlugin
