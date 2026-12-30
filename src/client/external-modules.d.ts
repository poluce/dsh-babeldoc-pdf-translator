// DSH 的浏览器模块表提供 react；这里只声明模块存在，避免 checkJs 报「找不到模块 react」。
// 真正的 React 类型不在本插件依赖里，先按 any 处理；其余模块统一从 ./react.js 取 h 和 hooks。
declare module 'react' {
  const React: any
  export default React
}
