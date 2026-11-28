import React from "react";
import { connect } from "mizar/iso/connect";
import { RemoteBoundary } from "mizar/iso/components/RemoteBoundary";
import Page from "../../common/components/Page/index";

function Home(props) {
    return (
        <Page>
            <h1>host / spa1 首页</h1>
            <p>{props.message}</p>
            <RemoteBoundary module="micro_demo/counting" name="micro_demo" />
            <RemoteBoundary module="micro_demo/globalTip" name="micro_demo" />
        </Page>
    );
}

Home.getInitialData = async function getInitialData(initFetch) {
    const response = await initFetch({ method: "GET", url: "/api/hello" });
    return { message: response?.data?.message || "hello from host" };
};

export default connect()(Home);
