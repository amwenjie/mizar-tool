import React from "react";
import { connect } from "mizar/iso/connect";
import Page from "../../common/components/Page/index";
import Counter from "../../common/components/Counter/index";

/**
 * loadable 页面：SSR 时会预加载，客户端 loadableReady 后 hydration。
 * 这里的 Counter 使用 LazyPage.Counter，和首页的 Home.Counter 独立。
 */
function LazyPage(props) {
    return (
        <Page>
            <h1>按需加载页面</h1>
            <p>loaded: {String(props.loaded)}</p>
            <Counter />
            <p><a href="/">回首页</a></p>
        </Page>
    );
}

LazyPage.getInitialData = async function getInitialData() {
    return { loaded: true };
};

export default connect()(LazyPage);
