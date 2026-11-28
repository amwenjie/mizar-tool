# alcor packages

| 包 | 说明 |
| --- | --- |
| `template-typescript` | 单 SPA 模板（`alcor create` 使用）：connect、页面作用域组件、getInitialData、loadable、connectGlobal、server API、standalone |
| `micro-frontend-template/remote-app` | 微应用：暴露 `counting`（页面作用域）和 `globalTip`（跨页面） |
| `micro-frontend-template/host-app` | 多 SPA host + 远程组件：`spa1` / `spa2`、`RemoteBoundary`、本地 `connectGlobal`、initialData |

所有包版本为 2.1.0，依赖 mizar / alcor `~2.1.0`。各自运行方式见包内 README。
