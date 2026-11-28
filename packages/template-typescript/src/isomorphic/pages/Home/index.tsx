import React from "react";
import { connect } from "mizar/iso/connect";
import Page from "../../common/components/Page/index";
import Counter from "../../common/components/Counter/index";

function Home(props) {
    return (
        <Page>
            <h1>{props.title}</h1>
            <p>{props.message}</p>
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

export default connect()(Home);
