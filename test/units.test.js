/**
 * 工具层与错误层的纯函数测试。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { ERROR_CODES, AppError, errorPayload, errorStatus, httpError } from '../lib/errors.js'
import { detectLanguageByScript } from '../lib/translate.js'
import { validateSubmission } from '../lib/bridge.js'
import { extractJson, tail } from '../lib/util.js'
import { EnvNotReadyError } from '../lib/python.js'

test('extractJson 只截第一个 { 到最后一个 }，容忍前后杂讯', () => {
  assert.equal(extractJson('noise {"a":1} tail'), '{"a":1}')
  assert.equal(extractJson('{"a":{"b":2}}'), '{"a":{"b":2}}')
  assert.equal(extractJson('no json'), 'no json')
})

test('tail 只保留尾部并限制长度', () => {
  assert.equal(tail('abcdef', 3), 'def')
  assert.equal(tail('abc', 10), 'abc')
  assert.equal(tail(null), '')
})

test('错误模型：状态码、业务码、probe 都能映射成响应体', () => {
  const error = httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  assert.ok(error instanceof AppError)
  assert.equal(errorStatus(error), 404)
  assert.deepEqual(errorPayload(error), { ok: false, error: '文档不存在', code: ERROR_CODES.DOC_NOT_FOUND })

  const probeError = new EnvNotReadyError('Python 未就绪', { ready: false })
  assert.equal(probeError.status, 409)
  assert.equal(probeError.code, ERROR_CODES.ENV_NOT_READY)
  assert.deepEqual(errorPayload(probeError).probe, { ready: false })

  assert.equal(errorStatus(new Error('boom')), 500)
  assert.deepEqual(errorPayload(new Error('boom')), { ok: false, error: 'boom' })
})

test('工具提交校验：数量、未知 id、重复 id、类型、顺序', () => {
  const ids = [1, 2]
  assert.equal(validateSubmission({ items: [] }, ids).ok, false)
  assert.equal(validateSubmission({ items: [{ id: 1, output: 'a' }] }, ids).ok, false)
  assert.equal(
    validateSubmission(
      {
        items: [
          { id: 1, output: 'a' },
          { id: 3, output: 'b' },
        ],
      },
      ids,
    ).ok,
    false,
  )
  assert.equal(
    validateSubmission(
      {
        items: [
          { id: 1, output: 'a' },
          { id: 1, output: 'b' },
        ],
      },
      ids,
    ).ok,
    false,
  )
  assert.equal(
    validateSubmission(
      {
        items: [
          { id: 1, output: 'a' },
          { id: 2, output: 3 },
        ],
      },
      ids,
    ).ok,
    false,
  )
  const reversed = validateSubmission(
    {
      items: [
        { id: 2, output: 'b' },
        { id: 1, output: 'a' },
      ],
    },
    ids,
  )
  assert.equal(reversed.ok, true)
  assert.deepEqual(reversed.items, [
    { id: 1, output: 'a' },
    { id: 2, output: 'b' },
  ])
})

test('源语言脚本兜底：日 / 韩 / 中 / 俄 / 英', () => {
  assert.equal(detectLanguageByScript('これは日本語のテストです'), 'ja')
  assert.equal(detectLanguageByScript('이것은 한국어 테스트입니다'), 'ko')
  assert.equal(detectLanguageByScript('这是一段中文测试文本'), 'zh')
  assert.equal(detectLanguageByScript('Это русский текст для проверки'), 'ru')
  assert.equal(detectLanguageByScript('This is an English sentence'), 'en')
})
