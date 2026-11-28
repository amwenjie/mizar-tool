import React from "react";
import { connectGlobal } from "mizar/iso/connect";

/**
 * 微应用跨页面组件示例：
 * host 中的 key 为 __global.<remoteName>.GlobalTip，跨页面保留。
 */
function GlobalTip(props) {
    return (
        <span style={{ marginLeft: 12 }}>
            global tip: {props.count}
            <button type="button" onClick={() => props.dispatch({ type: "globalTipAdd" })}>+</button>
        </span>
    );
}

GlobalTip.getInitialData = async function getInitialData() {
    return { count: 0 };
};

export default connectGlobal()(GlobalTip);
