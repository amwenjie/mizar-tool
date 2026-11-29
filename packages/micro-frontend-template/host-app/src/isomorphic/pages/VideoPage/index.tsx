import { defineStateful } from "mizar/iso/defineStateful";
import { useModuleState } from "mizar/iso/hooks";
import React from "react";
import Page from "../../common/components/Page/index";

function VideoPage() {
    const title = useModuleState((state: any) => state && state.title);
    return (
        <Page>
            <h1>{title}</h1>
            <p>这是 spa2，URL 前缀是 /admin。</p>
        </Page>
    );
}

export default defineStateful(VideoPage);
