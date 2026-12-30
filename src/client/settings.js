import { TARGET_LANGS } from './constants.js'
import { t } from './i18n.js'
import { h, useEffect, useRef, useState } from './react.js'

export function SettingsDrawer(props) {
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
            max: 16,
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

export function settingsSnapshot(prefs) {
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
