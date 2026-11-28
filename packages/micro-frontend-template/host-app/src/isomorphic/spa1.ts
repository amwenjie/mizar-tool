import { bootstrap } from "mizar/iso/bootstrap";
import routers from "./routers/spa1";

bootstrap(routers, { appId: "spa1" })();
