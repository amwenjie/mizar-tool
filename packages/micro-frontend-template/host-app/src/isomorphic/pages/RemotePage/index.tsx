import React from "react";
import { connect } from "mizar/iso/connect";
import { RemoteBoundary } from "mizar/iso/components/RemoteBoundary";
import Page from "../../common/components/Page/index";

/**
 * 第二个使用同一个 remote expose 的页面：
 * slice 为 RemotePage.micro_demo.Counting，和 Home.micro_demo.Counting 独立。
 */
function RemotePage(props) {
    return (
        <Page>
            <h1>{props.title}</h1>
            <RemoteBoundary module="micro_demo/counting" name="micro_demo" />
        </Page>
    );
}

export default connect()(RemotePage);
