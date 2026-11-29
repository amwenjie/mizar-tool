import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState } from "mizar/iso/hooks";
import React from "react";
import Page from "../../common/components/Page/index";
import Counter from "../../common/components/Counter/index";

function LazyPage() {
    const loaded = useModuleState((state: any) => state && state.loaded);
    return (
        <Page>
            <h1>按需加载页面</h1>
            <p>loaded: {String(loaded)}</p>
            <Counter />
            <p><a href="/">回首页</a></p>
        </Page>
    );
}

LazyPage.getInitialData = async function getInitialData() {
    return { loaded: true };
};

export default defineStateful(LazyPage);
