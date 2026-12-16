/**
 * 路由表匹配的纯函数测试。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { defineRoute, matchRoute } from '../lib/router.js'

const routes = [
  defineRoute(['GET', 'HEAD'], '/pdfjs/*', () => 'static'),
  defineRoute(['GET'], '/docs', () => 'list'),
  defineRoute(['POST'], '/docs', () => 'upload'),
  defineRoute(['GET'], '/docs/:id', () => 'doc'),
  defineRoute(['GET', 'HEAD'], '/docs/:id/page/:page/pdf', () => 'page-pdf'),
  defineRoute(['POST'], '/llm/:provider/:model/v1/chat/completions', () => 'llm'),
]

test('固定路径与参数段都能匹配并取出参数', () => {
  const matched = matchRoute(routes, 'GET', ['docs', 'abc', 'page', '3', 'pdf'])
  assert.ok(matched)
  assert.equal(matched.route.handler({}), 'page-pdf')
  assert.deepEqual(matched.params, { id: 'abc', page: '3' })
})

test('通配符匹配剩余路径段', () => {
  const matched = matchRoute(routes, 'HEAD', ['pdfjs', 'build', 'pdf.mjs'])
  assert.ok(matched)
  assert.equal(matched.route.handler({}), 'static')
  assert.deepEqual(matched.params.wildcard, ['build', 'pdf.mjs'])
})

test('路径段数量决定优先级：/docs 与 /docs/:id 不混淆', () => {
  assert.equal(matchRoute(routes, 'GET', ['docs']).route.handler({}), 'list')
  assert.equal(matchRoute(routes, 'GET', ['docs', 'abc']).route.handler({}), 'doc')
  assert.equal(matchRoute(routes, 'GET', ['docs', 'abc', 'extra']), null)
})

test('方法不匹配返回 null（由上层回 404）', () => {
  assert.equal(matchRoute(routes, 'DELETE', ['docs', 'abc']), null)
  assert.equal(matchRoute(routes, 'POST', ['docs', 'abc', 'page', '1', 'pdf']), null)
})

test('带编码字符的模型名作为单段参数', () => {
  const matched = matchRoute(routes, 'POST', ['llm', 'openai', 'gpt-4o', 'v1', 'chat', 'completions'])
  assert.ok(matched)
  assert.equal(matched.route.handler({}), 'llm')
  assert.deepEqual(matched.params, { provider: 'openai', model: 'gpt-4o' })
})
