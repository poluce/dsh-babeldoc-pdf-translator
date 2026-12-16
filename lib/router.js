/**
 * 极简路由表：固定段 + `:param` 参数段 + 末尾 `*` 通配。
 *
 * `/babeldoc/api` 只有十几条同源路由，不需要引入 Web 框架；这个文件只负责
 * 「方法 + 路径 → handler + params」的匹配，handler 本身在 api.js 里。
 */

/**
 * @param {string[]} methods
 * @param {string} pattern 例如 `/docs/:id/page/:page/pdf`
 * @param {(context: any) => any} handler
 */
export function defineRoute(methods, pattern, handler) {
  return { methods: new Set(methods), parts: pattern.split('/').filter(Boolean), handler }
}

/**
 * 按定义顺序返回第一条匹配的路由。
 *
 * @param {Array<ReturnType<typeof defineRoute>>} routes
 * @param {string} method
 * @param {string[]} segments
 * @returns {{ route: ReturnType<typeof defineRoute>, params: Record<string, any> } | null}
 */
export function matchRoute(routes, method, segments) {
  for (const route of routes) {
    if (!route.methods.has(method)) continue
    const params = matchParts(route.parts, segments)
    if (params) return { route, params }
  }
  return null
}

/**
 * @param {string[]} parts
 * @param {string[]} segments
 */
function matchParts(parts, segments) {
  /** @type {Record<string, any>} */
  const params = {}
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]
    if (part === '*') {
      params.wildcard = segments.slice(index)
      return params
    }
    if (index >= segments.length) return null
    if (part.startsWith(':')) {
      params[part.slice(1)] = segments[index]
      continue
    }
    if (part !== segments[index]) return null
  }
  return parts.length === segments.length ? params : null
}
