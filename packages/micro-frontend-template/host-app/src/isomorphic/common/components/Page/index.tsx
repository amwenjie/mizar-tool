import React from "react";
import { AppLink } from "mizar/iso/components/AppLink";
import GlobalCart from "../GlobalCart/index";

export default function Page(props) {
    return (
        <div>
            <header>
                <AppLink to="/">首页</AppLink>
                {" | "}
                <AppLink to="/remote">远程组件页</AppLink>
                {" | "}
                <AppLink to="/admin/video/1">spa2 视频页</AppLink>
                <GlobalCart />
            </header>
            <main>{props.children}</main>
        </div>
    );
}
