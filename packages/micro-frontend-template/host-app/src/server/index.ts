import WebServer from "mizar/server/index";
import { bootstrap } from "mizar/server/bootstrap";
import spa1Router from "../isomorphic/routers/spa1";
import spa2Router from "../isomorphic/routers/spa2";
import meta from "./meta";

(async () => {
    try {
        const server = new WebServer({ compress: true });
        await bootstrap(server)([
            { name: "spa1", router: spa1Router },
            { name: "spa2", router: spa2Router },
        ], meta);
    } catch (error) {
        console.error("host server start error", error);
    }
})();
