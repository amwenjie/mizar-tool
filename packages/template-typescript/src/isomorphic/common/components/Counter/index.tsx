import React from "react";
import { connect } from "mizar/iso/connect";

/**
 * 页面作用域组件示例：
 * Home 中使用时 key = Home.Counter，LazyPage 中使用时 key = LazyPage.Counter。
 * 两个页面的计数互不影响。
 */
function Counter(props) {
    return (
        <span>
            counter: {props.count}
            <button type="button" onClick={() => props.dispatch({ type: "counterAdd" })}>+</button>
            <button type="button" onClick={() => props.dispatch({ type: "counterMinus" })}>-</button>
        </span>
    );
}

Counter.getInitialData = async function getInitialData() {
    return { count: 1 };
};

export default connect()(Counter);
