import React from "react";
import Demo from "../pages/Demo/index";
import NotFound from "../pages/NotFound/index";

export default [
    { path: "/", element: <Demo />, name: "Demo" },
    { path: "*", element: <NotFound />, name: "NotFound" },
];
