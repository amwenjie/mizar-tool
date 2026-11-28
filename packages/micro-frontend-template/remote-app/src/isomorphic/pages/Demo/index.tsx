import React from "react";
import Page from "../../common/components/Page/index";
import Counting from "../../common/components/Counting/index";
import GlobalTip from "../../common/components/GlobalTip/index";

/** remote app 自身也能作为单 SPA 启动，方便独立开发/调试。 */
export default function Demo() {
    return (
        <Page>
            <h1>micro demo</h1>
            <Counting />
            <GlobalTip />
        </Page>
    );
}
