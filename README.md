# alcor

> mizar 的配套编译 / 打包 CLI。读取 `config/`，把 `src/` 编译为 `dist/`。
> 当前版本 **2.1.0**。要求 Node `>= 26.13.1`，构建基于 webpack 5 + TypeScript + Babel（`@loadable/babel-plugin`）。

alcor 负责：

- 多入口（单 SPA / 多 SPA）、`@loadable/component` 按需加载；
- Module Federation：远程容器、远程 server bundle、manifest；
- `connect()` / `connectGlobal()` 的 reducer 自动注入；
- standalone 三种产物模式；
- `loadable-stats.json`、静态资源、public 目录拷贝；
- 类型检查、ESLint、Stylelint、secret 扫描、source map 策略。

运行时能力（Redux、路由、SSR、远程加载）在 [mizar](../mizar/README.md)。

---

## 1. CLI

```bash
alcor create <project-directory>   # 从 template-typescript 创建应用
alcor build [options]              # 编译应用 -> dist/
alcor pack  [options]              # 把 ./src 当作库编译（tsc）
```

### `alcor build`

| 选项 | 说明 |
| --- | --- |
| `-d, --debug` | development 构建（source map；lint 失败不阻断） |
| `-w, --watch` | 监听文件变化重新编译 |
| `-s, --server` | debug 构建后启动开发服务器（node inspector） |
| `-h, --hotReload` | 配合 `--debug` 启用浏览器热更新 |
| `--ost` | 只编译 `src/standalone`（要求配置了 `standalone`） |
| `--analyz` | 产出 stats；debug 下启动分析服务器 |
| `--notify` | 编译关键信息弹系统通知 |
| `--verbose` | 详细日志 |

短选项可组合，如 `alcor build -ds`。

### `alcor pack`

| 选项 | 说明 |
| --- | --- |
| `-d, --debug` | source map |
| `-w, --watch` | watch |
| `-p, --publish` | 编译后 `npm publish` |
| `--verbose` | 详细日志 |

`pack` 用于发布 mizar 这类库；应用构建使用 `build`。

---

## 2. 工程目录

```
-config
  -app.json              # 部署实例：name / port / cdn / assetsPathPrefix / isPrefixProjectName?
  -apps.json             # 多 SPA 清单（可选）
  -configure.json        # 编译配置 + federation
-src
  -isomorphic
    -index.ts            # 单 SPA 入口（本级目录每个 .ts/.tsx 都是入口）
    -spa1.ts             # 多 SPA：每个文件 = 一个 app
    -spa2.ts
    -routers
      -index.tsx
    -pages
      -Home
        -index.tsx
        -reducer.ts
        -initialState.ts
        -index.less
    -common
    -public              # 原样拷贝到静态目录
  -server
    -apis                # 文件路径 = URL（express 风格）
    -index.ts
    -meta.ts
  -standalone            # standalone 产物入口（可选）
  -federate
    -index.ts            # 远程容器空入口（仅作为 remote 时）
-typings
-webpack.config          # 可选：自定义 webpack 配置
-package.json
-tsconfig.json
```

### 入口约定

- `src/isomorphic` **本级目录**的每个 `.ts/.tsx` = 一个 SPA 入口，文件名 = app/entry 名。
- 子目录（`pages`/`routers`/`common`）永远不是入口。
- `client: false` 的 app 不构建浏览器入口。

---

## 3. 配置

### 3.1 `config/app.json`

```json
{
  "name": "my-app",
  "port": 8889,
  "cdn": "/",
  "assetsPathPrefix": "static/"
}
```

| 字段 | 说明 |
| --- | --- |
| `name` | 应用名；也可用于 CSS Modules 前缀（配合 `isPrefixProjectName`） |
| `port` | mizar `WebServer` 默认端口 |
| `assetsPathPrefix` | 静态资源路径前缀，默认 `""`；决定 `dist/static/...` 与公开前缀 |
| `cdn` | CDN 域名 + 根目录；生产客户端 publicPath 前缀 |
| `isPrefixProjectName` | 是否给 CSS Module 类名加项目名前缀 |

### 3.2 `config/apps.json`

单 SPA 可省略；多 SPA 时声明每个 app：

```json
{
  "apps": [
    { "name": "spa1" },
    { "name": "spa2", "basePath": "/admin" },
    { "name": "serverOnly", "client": false }
  ]
}
```

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `name` | 必填 | app 名 = 入口文件名 |
| `basePath` | `"/"` | URL 前缀，只拼本 app 路由 |
| `ssr` | `true` | 是否 SSR |
| `client` | `true` | `false` = server-only，无浏览器入口 |
| `entry` | `name` | 自定义入口名 |
| `cacheControl` | server-only 默认 `private, no-store` | 响应头 |

### 3.3 `config/configure.json`

```json
{
  "debugPort": 9026,
  "stylelint": true,
  "eslint": true,
  "serverapi": true,
  "hotReload": { "port": 9911 },
  "standalone": {
    "mode": "external",
    "externals": { "react": "React", "react-dom": "ReactDOM" }
  },
  "federation": {
    "name": "micro_1",
    "filename": "micro_1_remote.js",
    "exposes": {
      "./counting": "./src/isomorphic/common/components/Counting",
      "./globalTip": "./src/isomorphic/common/components/GlobalTip"
    }
  }
}
```

| 字段 | 说明 |
| --- | --- |
| `debugPort` | debug server inspector 端口 |
| `eslint` / `stylelint` | `true`、`false` 或插件配置对象；只跑一次（client 编译） |
| `postcss-loader` / `less-loader` / `sass-loader` | loader 选项 |
| `hotReload` | `webpack-dev-server` 配置 |
| `serverapi` | `true` 时编译 `src/server/apis`；目录不存在会报错 |
| `standalone` | standalone 配置，见第 6 节 |
| `federation` | Module Federation 配置，见第 5 节 |
| `proxy` | 开发服务器代理配置 |
| `productionSourceMap` | 是否产出 `hidden-source-map`（默认 false） |
| `secretScan` | 客户端产物密钥扫描；默认 warn，可设 `error` 阻断 |
| `isPrefixProjectName` | 同 app.json |

---

## 4. 构建产物

```
dist/
  loadable-stats.json
  index.js                         # server 入口（src/server/index.ts）
  server-chunks/                   # 页面 loadable 的服务端 chunk
  server/remotes/<name>/<name>-ssr_server.js
  apis/                            # src/server/apis 编译产物（entry 名 apis/*）
  static/
    client/
      public/                      # src/public 原样拷贝
      <app>_<hash>.js              # 每个 SPA 入口
      *_chunk.js
      *_<hash>.css
      assets/                      # 图片等 asset/resource
      federate/                    # 远程容器、manifest、按 expose 的 CSS
    standalone/                    # standalone 产物（需配置 standalone）
```

- 客户端产物是 CDN 同步根 `dist/static/client`；
- 远程 server bundle 只在 `dist/server/remotes`，不会误进 CDN；
- 生产默认不产出 `.map`；`productionSourceMap` 使用 `hidden-source-map`。

---

## 5. Module Federation

### 5.1 作为 remote

`configure.json`

```json
{
  "federation": {
    "name": "micro_1",
    "filename": "micro_1_remote.js",
    "format": "classic",
    "contractVersion": "1.0.0",
    "exposes": {
      "./counting": "./src/isomorphic/common/components/Counting"
    }
  }
}
```

构建行为：

- 浏览器容器：`dist/static/client/federate/micro_1_remote.js`；
- manifest：`micro_1_remote.manifest.json`（exposes、CSS、publicPath、server 入口、checksum、peerVersions、contractVersion）；
- 服务端 bundle：`dist/server/remotes/micro_1/micro_1-ssr_server.js`（webpack CJS，外部 react/react-dom/react-redux/redux/react-router(-dom)）；
- `src/federate/index.ts` 是空入口，容器内容由 exposes 生成。

expose 组件的写法与普通组件一致：

```tsx
export default connect()(Counting);       // 页面作用域
export default connectGlobal()(GlobalTip); // 跨页面
// 同目录 reducer.ts 由 alcor 注入
```

`RemoteServerPack` 对远程 server bundle 同样执行 `connect-param-inject-loader` 与 `__MIZAR_REMOTE_NAME__`，所以 SSR 也能拿到 reducer/id/owner。

### 5.2 作为 host

```json
{
  "federation": {
    "name": "hostapp",
    "remotes": {
      "micro_1": {
        "client": "micro_1@http://localhost:8899/static/client/federate/micro_1_remote.js"
      }
    }
  }
}
```

- `remotes` 只在运行时由 mizar 读取；host 构建不会把远程 import 编进客户端；
- host 只需要远程浏览器入口（manifest 会补 server 入口/CSS/publicPath）；
- 页面用 `<RemoteBoundary module="micro_1/counting" />`。

### 5.3 自动 shared

只要存在 `federation` 配置，alcor 自动把以下依赖合并为 singleton：

`react`、`react-dom`、`react-redux`、`redux`、`react-router`、`react-router-dom`。

- host 侧 eager，remote expose 侧非 eager；
- 用户显式 `shared` 优先；
- 版本从实际安装包读取；
- 这是远程 `connect()` 看到宿主 store、远程路由 hooks 看到宿主 Router 的前提。

### 5.4 connect 注入

`connect-param-inject-loader` 同时识别：

```tsx
export default connect()(Page);
export default connectGlobal()(GlobalCart);
```

省略 reducer/reducerName 时，从同目录 `reducer.ts` 自动注入。页面/组件必须写在 `.../Xxx/index.tsx`。

---

## 6. standalone

`configure.json`

```json
{
  "standalone": {
    "mode": "external",
    "externals": { "react": "React", "react-dom": "ReactDOM" },
    "page": { "name": "standalonePage" }
  }
}
```

| 模式 | 行为 |
| --- | --- |
| `external` | React/ReactDOM 指向全局变量；入口很小，需要页面先加载 React |
| `independent` | 完全自包含（React 一并打包） |
| `shared` | 额外产出 `shared.js`，入口 `dependOn` 它 |

- 入口扫描 `src/standalone`；`--ost` 只编译 standalone；
- 产物在 `dist/static/standalone/`，附 `standalone-manifest.json`；
- `standalone.externals` 只在 external 模式使用。

---

## 7. 类型、Lint、安全

- 类型检查：`TypeCheckTask` 每次构建一次，`ts-loader` 只 transpile；
- ESLint / Stylelint：默认只在 client 编译跑一次；debug 下失败不阻断；
- server-only 导入拦截：客户端 bundle 禁止导入 `src/server/**`、`config/{app,apps,configure}.json`、`*.server.*`；
- secret 扫描：默认 warn，可设 `error` 阻止私钥/云 key 进入客户端产物；
- 远程 manifest 校验：host 加载时校验 contractVersion / peerVersions / checksum / allowedHosts。

---

## 8. 模板

### `packages/template-typescript`（单 SPA）

`alcor create` 使用的模板，演示：

- 单 SPA 入口、路由、loadable；
- 页面 `connect()` + `reducer.ts` + `getInitialData`；
- 页面内 connected 组件 + 自动取数；
- `connectGlobal()` 全局购物车；
- 服务端 `/api` 示例；
- `serverapi`、standalone external、hotReload 配置。

### `packages/micro-frontend-template`

- `host-app`：多 SPA（`spa1` / `spa2` + `apps.json`）+ 远程组件 + 本地 global 组件；
- `remote-app`：暴露 `counting`（页面作用域）和 `globalTip`（跨页面），两者都有 reducer/initialData。

运行顺序：

```bash
# remote
cd packages/micro-frontend-template/remote-app
npm install && npm run build
node dist/index.js

# host
cd packages/micro-frontend-template/host-app
npm install && npm run build
node dist/index.js
```

host 的 `federation.remotes` 默认指向 `http://localhost:8899/.../micro_demo_remote.js`，按实际端口调整。

---

## 9. 版本与兼容

- 当前 mizar / alcor / 模板版本 **2.1.0**；
- remote 的 `connect`/`connectGlobal` 依赖 host 的 shared 注入，建议 host/remote 同为 2.1+；
- 旧版 host + 新版 remote 的 `connect` 不会自动共享 react-redux，需要升级 host；
- `federation.remotes`、远程 manifest、CSS、server bundle 的契约版本由 manifest 的 `contractVersion` 标识。

---

## 10. 边界

1. `serverapi: true` 时必须存在 `src/server/apis`，否则构建直接报错。
2. host 的 `federation.remotes` 不是 webpack 静态 remote；不能在 host 源码里静态 `import("micro_1/...")`，请用 `<RemoteBoundary />`。
3. 远程组件顶层 expose 的 connected/global 状态完整支持；远程 bundle 内嵌套 connected 子组件自带 `getInitialData` 的 hydration 自动挂载、远程 copy 的 `getStore`/`AppLink` 跨 bundle 状态仍是已知限制。
4. 流式页面如果存在组件数据 Suspense，会回退为缓冲文档（chunked）；纯流式页面不挂带数据的 global/远程组件即可保持渐进输出。
5. 跨 SPA 整页请求会创建新 store；global 状态不会跨 SPA 自动共享。
6. 生产默认不产出 source map；需要时显式开启 `productionSourceMap`。
