import React from "react";
import { connectGlobal } from "mizar/iso/connect";

/**
 * 跨页面公共组件示例：key = __global.GlobalCart。
 * 首页和 LazyPage 之间切换时，购物车数量保持。
 */
function GlobalCart(props) {
    return (
        <span style={{ marginLeft: 12 }}>
            cart: {props.count}
            <button type="button" onClick={() => props.dispatch({ type: "globalCartAdd" })}>+</button>
        </span>
    );
}

GlobalCart.getInitialData = async function getInitialData() {
    return { count: 0 };
};

export default connectGlobal()(GlobalCart);
