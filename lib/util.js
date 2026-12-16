/**
 * 跨模块的纯工具函数。
 *
 * 只收「与插件业务无关、且被两个以上模块用到」的东西；只有单一使用方的辅助
 * 留在各自模块里，避免这里变成杂物间。
 */

/** 从子进程 stdout 里截出 JSON 对象：取第一个 `{` 到最后一个 `}`。 */
export function extractJson(text) {
  const value = String(text || '')
  const start = value.indexOf('{')
  const end = value.lastIndexOf('}')
  return start >= 0 && end > start ? value.slice(start, end + 1) : value
}

/** 取字符串尾部；用于日志与错误摘要，避免把整段子进程输出塞给前端。 */
export function tail(text, limit = 1200) {
  const value = String(text || '')
  return value.length > limit ? value.slice(-limit) : value
}
