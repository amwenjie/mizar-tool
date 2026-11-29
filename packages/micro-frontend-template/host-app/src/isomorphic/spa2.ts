import { defineEntry } from "mizar/iso/entry";
import routers from "./routers/spa2";

export default defineEntry({ basePath: "/admin", routes: routers });
