import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState } from "mizar/iso/hooks";
import { RemoteBoundary } from "mizar/iso/components/RemoteBoundary";
import React from "react";
import Page from "../../common/components/Page/index";

function Home() {
    const message = useModuleState((state: any) => state && state.message);
    return (
        <Page>
            <h1>host / spa1 首页</h1>
            <p>{message}</p>
            <RemoteBoundary module="micro_demo/counting" name="micro_demo" />
            <RemoteBoundary module="micro_demo/globalTip" name="micro_demo" />
        </Page>
    );
}

Home.getInitialData = async function getInitialData(initFetch) {
    const response = await initFetch({ method: "GET", url: "/api/hello" });
    return { message: response?.data?.message || "hello from host" };
};

export default defineStateful(Home);
