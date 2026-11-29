import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState } from "mizar/iso/hooks";
import { RemoteBoundary } from "mizar/iso/components/RemoteBoundary";
import React from "react";
import Page from "../../common/components/Page/index";

function RemotePage() {
    const title = useModuleState((state: any) => state && state.title);
    return (
        <Page>
            <h1>{title}</h1>
            <RemoteBoundary module="micro_demo/counting" name="micro_demo" />
        </Page>
    );
}

export default defineStateful(RemotePage);
