import { defineGlobalStateful } from "mizar/iso/defineStateful";
import { useModuleState, useModuleDispatch } from "mizar/iso/hooks";
import React from "react";

function GlobalCart() {
    const count = useModuleState((state: any) => state && state.count);
    const dispatch = useModuleDispatch();
    return (
        <span>
            cart: {count}
            <button type="button" onClick={() => dispatch({ type: "globalCartAdd" })}>+</button>
        </span>
    );
}

GlobalCart.getInitialData = async function getInitialData() {
    return { count: 0 };
};

export default defineGlobalStateful(GlobalCart);
