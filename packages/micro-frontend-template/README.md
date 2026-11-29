# micro-frontend-template

mizar + alcor 2.1 的微前端示例。

## remote-app

端口 8899，暴露：

- `micro_demo/counting`：页面作用域组件，带 reducer + `/api/count` 初始数据；
- `micro_demo/globalTip`：`defineGlobalStateful` 跨页面组件。

## host-app

端口 8891，演示：

- 多 SPA：`spa1`（`/`）和 `spa2`（`/admin`），入口 `src/isomorphic/spa1.ts` / `spa2.ts`，没有 apps.json；
- 远程组件：`<RemoteBoundary module="micro_demo/counting" />` / `globalTip`；
- 本地跨页面组件：`GlobalCart`（`defineGlobalStateful`）；
- 页面 initialData：`Home.getInitialData` 调 `/api/hello`；
- 页面作用域：`Home.micro_demo.Counting` 与 `RemotePage.micro_demo.Counting` 独立。

```bash
# 1. remote
cd remote-app
npm install
npm run build
node dist/index.js

# 2. host
cd ../host-app
npm install
npm run build
node dist/index.js
```

打开 `http://localhost:8891/` 和 `http://localhost:8891/admin/video/1`。
