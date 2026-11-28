import React from "react";
import { connectGlobal } from "mizar/iso/connect";

/** key = __global.GlobalCart；spa1 的页面之间共享，spa2 是另一个 SPA/store。 */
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
