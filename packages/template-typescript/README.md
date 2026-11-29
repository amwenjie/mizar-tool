# mizar-app-template

`alcor create` 使用的单 SPA 模板，版本 3.0.0。

演示内容：

- 单 SPA：`src/isomorphic/index.ts` + `routers/index.tsx`；
- 页面 `defineStateful()` + 同目录 `reducer.ts` + `getInitialData`（`Home`）；
- 页面内 defineStateful 组件自动取数、页面作用域隔离（`Counter` 在 `Home` / `LazyPage` 各一份）；
- `@loadable/component` 按需加载（`LazyPage`）；
- `defineGlobalStateful()` 跨页面公共组件（`GlobalCart`，key `__global.GlobalCart`）；
- `src/server/apis/hello.ts` → `/api/hello`；
- standalone external 配置。

```bash
npm install
npm run build
node dist/index.js
# http://localhost:8889/
```

配置说明见 alcor / mizar 的 README。
