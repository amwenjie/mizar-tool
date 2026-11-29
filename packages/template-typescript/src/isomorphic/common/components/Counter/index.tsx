import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState, useModuleDispatch } from "mizar/iso/hooks";
import React from "react";

function Counter() {
    const count = useModuleState((state: any) => state && state.count);
    const dispatch = useModuleDispatch();
    return (
        <span>
            counter: {count}
            <button type="button" onClick={() => dispatch({ type: "counterAdd" })}>+</button>
            <button type="button" onClick={() => dispatch({ type: "counterMinus" })}>-</button>
        </span>
    );
}

Counter.getInitialData = async function getInitialData() {
    return { count: 1 };
};

export default defineStateful(Counter);
