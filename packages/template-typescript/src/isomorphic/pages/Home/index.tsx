import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState } from "mizar/iso/hooks";
import React from "react";
import Page from "../../common/components/Page/index";
import Counter from "../../common/components/Counter/index";

function Home() {
    const title = useModuleState((state: any) => state && state.title);
    const message = useModuleState((state: any) => state && state.message);
    return (
        <Page>
            <h1>{title}</h1>
            <p>{message}</p>
            <Counter />
            <p><a href="/lazy">去按需加载页面</a></p>
        </Page>
    );
}

Home.getInitialData = async function getInitialData(initFetch) {
    const response = await initFetch({ method: "GET", url: "/api/hello" });
    return {
        title: "单 SPA 示例",
        message: response?.data?.message || "hello",
    };
};

export default defineStateful(Home);
