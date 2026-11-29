# alcor packages

| 包 | 说明 |
| --- | --- |
| `template-typescript` | 单 SPA 模板（`alcor create` 使用）：defineStateful、hooks、getInitialData、loadable、defineGlobalStateful、server API、standalone |
| `micro-frontend-template/remote-app` | 微应用：暴露 `counting`（页面作用域）和 `globalTip`（全局作用域） |
| `micro-frontend-template/host-app` | 多 SPA host + 远程组件：`spa1` / `spa2`、`RemoteBoundary`、本地 `defineGlobalStateful`、initialData |

所有包版本为 3.0.0，依赖 mizar / alcor `~3.0.0`。各自运行方式见包内 README。
