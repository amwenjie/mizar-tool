import WebServer from "mizar/server/index";
import { bootstrap } from "mizar/server/bootstrap";
import entry from "../isomorphic/index";
import meta from "./meta";

(async () => {
    try {
        const server = new WebServer({ compress: true, corsOptions: {} });
        await bootstrap(server)(entry, meta);
    } catch (error) {
        console.error("remote server start error", error);
    }
})();
