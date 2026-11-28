import React from "react";
import Home from "../pages/Home/index";
import RemotePage from "../pages/RemotePage/index";

export default [
    { path: "/", element: <Home />, name: "Home" },
    { path: "/remote", element: <RemotePage />, name: "RemotePage" },
];
