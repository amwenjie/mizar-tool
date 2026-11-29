import { defineGlobalStateful } from "mizar/iso/defineStateful";
import { useModuleState, useModuleDispatch } from "mizar/iso/hooks";
import React from "react";

function GlobalTip() {
    const count = useModuleState((state: any) => state && state.count);
    const dispatch = useModuleDispatch();
    return (
        <span>
            global tip: {count}
            <button type="button" onClick={() => dispatch({ type: "globalTipAdd" })}>+</button>
        </span>
    );
}

GlobalTip.getInitialData = async function getInitialData() {
    return { count: 0 };
};

export default defineGlobalStateful(GlobalTip);
