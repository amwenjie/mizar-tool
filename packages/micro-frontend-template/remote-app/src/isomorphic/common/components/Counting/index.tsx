import React from "react";
import { connect } from "mizar/iso/connect";

/**
 * 微应用组件示例（页面作用域）：
 * - host 在 ArticleDetail 中使用时 slice 为 ArticleDetail.micro_demo.Counting；
 * - host 在另一个页面使用时是另一份 slice；
 * - getInitialData 的请求会由 host 绑定到远程 apiBase。
 */
function Counting(props) {
    return (
        <div>
            <span>micro counting: {props.count}</span>
            <button type="button" onClick={() => props.dispatch({ type: "countingAdd" })}>+</button>
            <button type="button" onClick={() => props.dispatch({ type: "countingMinus" })}>-</button>
        </div>
    );
}

Counting.getInitialData = async function getInitialData(initFetch) {
    const response = await initFetch({ method: "GET", url: "/api/count" });
    return {
        count: response?.data?.count ?? 100,
        source: "micro-demo",
    };
};

export default connect()(Counting);
