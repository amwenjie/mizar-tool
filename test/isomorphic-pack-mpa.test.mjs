import assert from "node:assert/strict";
import { IsomorphicPack } from "../dist/tools/task/IsomorphicPack.js";

function entriesFor(files, renders) {
    const task = Object.create(IsomorphicPack.prototype);
    task.getIsomorphicEntryFiles = () => files;
    task.getEntryRender = (file) => renders[file] || "hydrate";
    return task.getEntries();
}

const mpa = entriesFor(
    { mpa: "src/isomorphic/mpa.ts" },
    { "src/isomorphic/mpa.ts": "server" },
);
assert.deepEqual(mpa, {}, "a pure MPA render:server entry must produce no client entry");

const mixed = entriesFor(
    { app: "src/isomorphic/app.ts", admin: "src/isomorphic/admin.ts" },
    { "src/isomorphic/app.ts": "hydrate", "src/isomorphic/admin.ts": "server" },
);
assert.deepEqual(mixed, { app: "src/isomorphic/app.ts" }, "server entry must be skipped, client entry kept");

console.log("mpa-client-skip: ok");
