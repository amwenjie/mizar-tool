import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState, useModuleDispatch } from "mizar/iso/hooks";
import React from "react";

function Counting() {
    const count = useModuleState((state: any) => state && state.count);
    const dispatch = useModuleDispatch();
    return (
        <div>
            <span>micro counting: {count}</span>
            <button type="button" onClick={() => dispatch({ type: "countingAdd" })}>+</button>
            <button type="button" onClick={() => dispatch({ type: "countingMinus" })}>-</button>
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

export default defineStateful(Counting);
