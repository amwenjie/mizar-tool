# alcor v3.0.0

alcor 是 mizar 的配套编译/打包 CLI。它读取 `config/`，把 `src/` 编译为 `dist/`。

要求：Node `>= 26.13.1`，构建基于 webpack 5 + TypeScript + Babel（`@loadable/babel-plugin`）。


## 1. 命令

```bash
alcor build                 # 生产构建
alcor build -d              # development 模式
alcor build -d -s           # development + 本地服务
alcor build -d -s -h        # 上述 + hot reload
alcor create <name>         # 创建项目
alcor pack                  # 构建可发布包
```

项目内通常封装为：

```json
{
  "scripts": {
    "build": "alcor build",
    "dev": "alcor build -d -s -h"
  }
}
```

## 2. 目录

```txt
src/
  isomorphic/
    index.ts                 # 单 SPA Entry
    spa1.ts / spa2.ts        # 多 SPA Entry
    pages/
      Home/
        index.tsx            # defineStateful 组件
        reducer.ts
        initialState.ts
    common/components/
      Counter/
        index.tsx
        reducer.ts
  server/
    index.ts                 # WebServer + bootstrap
    apis/                    # 服务端 API
    meta.ts
    routes.tsx               # 可选 ServerRoutes
  standalone/                # 可选独立页面
config/
  app.json
  configure.json
```

## 3. config/app.json

```json
{
  "name": "hosted",
  "port": 8891,
  "assetsPathPrefix": "/static",
  "cdn": ""
}
```

| 字段 | 说明 |
| --- | --- |
| `name` | 构建名，也是 remote container 名 |
| `port` | dev server 端口 |
| `assetsPathPrefix` | 静态资源前缀，默认 `/static` |
| `cdn` | 可选 CDN 前缀 |

## 4. config/configure.json

```json
{
  "federation": {
    "name": "micro_1",
    "exposes": {
      "./counting": "./src/isomorphic/common/components/Counting",
      "./selfData": "./src/isomorphic/common/components/SelfData"
    }
  }
}
```

宿主：

```json
{
  "federation": {
    "remotes": {
      "micro_1": {
        "entry": "http://localhost:8899/static/client/federate/micro_1_remote.js",
        "apiBase": "http://localhost:8899",
        "manifest": "http://localhost:8899/static/client/federate/micro_1_remote.manifest.json"
      }
    }
  }
}
```

`exposes` 的 key 是 expose 名，value 是 `src` 下的模块路径。远程组件必须由 mizar 的 `defineStateful` / hooks 编写，不能打包 React/Redux 等基础依赖。

## 5. defineStateful 注入

alcor 对 `src/isomorphic/**/Xxx/index.tsx` 运行 `stateful-param-inject-loader`：

```ts
// 源码
defineStateful(Counter);

// 编译后
defineStateful(Counter, alcorInjectedReducer, "pages/Counter");
```

- 同目录必须有 `reducer.ts`；
- 支持 default reducer 或 `<componentName>Reducer` 命名导出；
- ModuleId 由 `src/isomorphic` 下的路径派生（`pages/Home`、`common/components/Counter`）；
- 页面、组件、远程组件使用同一套注入规则。

## 6. 构建产物

```txt
dist/
  index.js                     # 服务端入口（ESM）
  static/
    client/
      <entry>_<hash>.js        # 每个客户端 Entry
      <entry>_<hash>.css
      federate/
        <remote>_remote.js     # 浏览器 Module Federation container
        manifest.json
        <expose chunks>
    server-chunks/             # 可选的服务端分块
  loadable-stats.json
```

- 客户端 Entry 来自 `src/isomorphic/<entry>.ts(x)`，`defineEntry` 在浏览器自动挂载。
- 服务端 Entry 由 `src/server/index.ts` 构造 `WebServer` 并 `bootstrap(server)(entries, meta)`。
- `render: "server"` 的 Entry 不产出客户端 bundle。
- 纯 MPA（没有 client Entry）时跳过 client build，只产出服务端产物。

## 7. Module Federation

### 7.1 浏览器

`ModuleFederatePack` 使用 webpack `ModuleFederationPlugin`：

- 每个 remote 生成 `<name>_remote.js`；
- `exposes` 生成异步 expose chunk；
- 生成 `manifest.json`，宿主按运行时配置加载；
- React/Redux/React Router 作为 shared 基础依赖。

这是完整的浏览器 Module Federation。

### 7.2 服务端

`RemoteServerPack` 生成单文件标准 container：

```js
module.exports = { init(shareScope) { ... }, get(name) { ... } };
```

- 符合 MF container 的 `init/get` 协议；
- 单文件，不需要宿主再远程加载 async chunk；
- 在 mizar 的受限 VM 中执行；
- React 等基础依赖通过宿主 `require`/externals 提供，不重复打包。

远程 server 产物与浏览器产物来自同一份 exposes 源码，但服务端不引入 webpack runtime。

## 8. ServerRoutes 与 client 边界

`ServerRoutes` 的页面从 `src/server` 导入：

```tsx
// src/server/routes.tsx
import ServerOnly from "./pages/ServerOnly";

export default [
    { path: "/server-only", element: <ServerOnly /> },
];
```

```ts
await bootstrap(server)(entries, meta, { serverRoutes });
```

这些页面不进入客户端 Entry。`render: "server"` 的 Entry 同样不产出 client bundle。

## 9. 样式与静态资源

- `.less` / `.css`：client 使用 CSS Modules + MiniCssExtract；server 使用 `exportOnlyLocals`。
- `.png/.jpg/.gif/.svg`：asset/resource，按 `assetsPathPrefix` 输出。
- 远程组件的 CSS 由宿主在加载 remote 时注入。

## 10. 类型检查

```bash
tsc -p tsconfig.json --noEmit
```

## 11. 开发约定

- `src/isomorphic` 可以同时被浏览器与服务端导入，不能出现服务端密钥、数据库、`fs` 等。
- `src/server` 只被服务端构建导入。
- 页面/组件状态用 `defineStateful` 声明，hooks 访问；不通过 props 注入 state/dispatch。
- 页面数据用静态 `getInitialData`；不要在各处手写 `fetch` 分支。
- 远程应用只暴露组件/页面，不复制宿主的基础依赖。
