import loadable from "@loadable/component";
import React from "react";
import Home from "../pages/Home/index";
import NotFound from "../pages/NotFound/index";

const AsyncLazyPage = loadable(() => import("../pages/LazyPage/index"));

/**
 * 单 SPA 路由示例：
 * - 首页有页面 getInitialData / reducer；
 * - LazyPage 按需加载；
 * - NotFound 是 app 内 404。
 */
export default [
    {
        path: "/",
        element: <Home />,
        name: "Home",
    },
    {
        path: "/lazy",
        element: <AsyncLazyPage />,
        name: "LazyPage",
    },
    {
        path: "*",
        element: <NotFound />,
        name: "NotFound",
    },
];
