import React from "react";
import { connect } from "mizar/iso/connect";
import Page from "../../common/components/Page/index";

/** spa2：basePath /admin，跨 SPA 跳转是整页请求，store 全新。 */
function VideoPage(props) {
    return (
        <Page>
            <h1>{props.title}</h1>
            <p>这是 spa2，URL 前缀是 /admin。</p>
        </Page>
    );
}

export default connect()(VideoPage);
