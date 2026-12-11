import js from '@eslint/js'
import globals from 'globals'

/**
 * 扁平配置（ESLint 10）。
 *
 * 定位：P0 只做「能挡住新问题」的底座，不追求一次清空历史欠账。
 * 规则取值原则：
 *  - 打开能在提交前抓出真错误的规则（未定义变量、重复声明、无效正则、未使用变量）。
 *  - 暂时关闭与既有代码风格冲突、且改起来需要重构的规则，并逐条注明原因，
 *    这些是 P1/P3 的清理目标，不是「无所谓」。
 */
export default [
  {
    ignores: ['node_modules/**', '_test/**', '_old_python/**', 'logs/**', 'python/**', 'dist/**'],
  },

  js.configs.recommended,

  // Host 一半：Node ESM
  {
    files: ['lib/**/*.js', 'test/**/*.js', '*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // 允许以 `_` 开头显式表示「已知不用」的参数/变量
      'no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      // 空 catch 在 Host 里是刻意的「best effort」写法（每处都有注释说明），
      // 统一要求 allowEmptyCatch。P1 清理错误体系时再逐处收紧。
      'no-empty': ['error', { allowEmptyCatch: true }],
      // 与既有代码一致：不使用 == 的宽松比较会牵动大量位置判定逻辑，P3 再开
      eqeqeq: 'off',
    },
  },

  // 浏览器一半：lib/client.js 是注入到页面的普通脚本（不是 ESM，没有 import/export）
  {
    files: ['lib/client.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser, React: 'readonly' },
    },
    rules: {
      // client.js 用 window.__ModuleLoader__ 注入，顶层 await 与 import 都不允许出现
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportDeclaration',
          message: 'lib/client.js 由 DSH 以普通脚本注入，不能使用 import；需要依赖请走 factory(require)。',
        },
      ],
      'no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },

  // 测试文件：node:test 允许 assert 未使用等
  {
    files: ['test/**/*.js'],
    rules: {
      'no-console': 'off',
    },
  },
]
