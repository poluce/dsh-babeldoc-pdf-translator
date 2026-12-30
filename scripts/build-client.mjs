#!/usr/bin/env node
/**
 * 用 esbuild 把 src/client/ 的 ES 模块打包成 DSH 加载的单文件客户端 lib/client.js。
 *
 * 入口是 src/client/apply.js；模块之间的依赖与执行顺序由 import 图决定，不再维护手工顺序。
 * 产物是 CJS 包体，外面套 DSH 的 factory(require) 包装；react 保持 external，由 DSH 的模块表提供。
 * 用法：
 *   node scripts/build-client.mjs          重新生成 lib/client.js
 *   node scripts/build-client.mjs --check  只校验生成物是否与源码一致
 */

import { buildSync } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = path.join(root, 'src', 'client')
const entryFile = path.join(sourceDir, 'apply.js')
const outputFile = path.join(root, 'lib', 'client.js')

/** src/client 下的模块文件（不含 .d.ts）。 */
export function listSourceFiles() {
  return fs
    .readdirSync(sourceDir)
    .filter((name) => name.endsWith('.js'))
    .sort()
}

export function buildClient() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const result = buildSync({
    absWorkingDir: root,
    entryPoints: [entryFile],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'neutral',
    target: 'es2022',
    external: ['react'],
    charset: 'utf8',
    legalComments: 'none',
    metafile: true,
    logLevel: 'silent',
  })
  const bundled = result.outputFiles[0].text.replace(/\n+$/, '')

  const included = new Set(
    Object.keys(result.metafile.inputs)
      .map((key) => path.relative(sourceDir, path.resolve(root, key)))
      .filter((rel) => !rel.startsWith('..') && rel.endsWith('.js')),
  )
  const orphans = listSourceFiles().filter((name) => !included.has(name))
  if (orphans.length > 0) {
    throw new Error('src/client 下有没有被入口引用的模块：' + orphans.join(', '))
  }

  // 打包结果是顶层代码；放进 factory(require) { ... } 后整体缩进 4 格。
  const body = bundled
    .split('\n')
    .map((line) => (line ? '    ' + line : line))
    .join('\n')
  const source = [
    '// 由 scripts/build-client.mjs 用 esbuild 从 src/client/ 打包生成，不要直接修改本文件。',
    'window.__ModuleLoader__.load({',
    "  id: '" + pkg.name + "',",
    '  factory(require) {',
    '    const module = { exports: {} }',
    '    const exports = module.exports',
    body,
    '    return module.exports.default',
    '  },',
    '})',
    '',
  ].join('\n')
  return { source, inputs: [...included].sort() }
}

export function buildClientSource() {
  return buildClient().source
}

function main() {
  const check = process.argv.includes('--check')
  const expected = buildClientSource()
  if (check) {
    const current = fs.existsSync(outputFile) ? fs.readFileSync(outputFile, 'utf8') : ''
    if (current !== expected) {
      console.error('lib/client.js 与 src/client/ 不一致，请运行：npm run build:client')
      process.exitCode = 1
      return
    }
    console.log('lib/client.js 与 src/client/ 一致')
    return
  }
  fs.writeFileSync(outputFile, expected)
  console.log('已生成 lib/client.js')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
