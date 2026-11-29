import React from "react";
import { AppLink } from "mizar/iso/components/AppLink";
import GlobalCart from "../GlobalCart/index";

/**
 * 全站布局：
 * - GlobalCart 用 defineGlobalStateful，跨页面共享一份状态；
 * - 页面内容通过 children 渲染。
 */
export default function Page(props) {
    return (
        <div>
            <header>
                <AppLink to="/">首页</AppLink>
                {" | "}
                <AppLink to="/lazy">按需加载页面</AppLink>
                <GlobalCart />
            </header>
            <main>{props.children}</main>
        </div>
    );
}
