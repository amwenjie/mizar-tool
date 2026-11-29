import WebServer from "mizar/server/index";
import { bootstrap } from "mizar/server/bootstrap";
import spa1 from "../isomorphic/spa1";
import spa2 from "../isomorphic/spa2";
import meta from "./meta";

(async () => {
    try {
        const server = new WebServer({ compress: true });
        await bootstrap(server)([spa1, spa2], meta);
    } catch (error) {
        console.error("host server start error", error);
    }
})();
