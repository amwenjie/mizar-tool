import { bootstrap } from "mizar/iso/bootstrap";
import routers from "./routers/spa2";

bootstrap(routers, { appId: "spa2" })();
