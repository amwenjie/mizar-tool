import fs from "fs-extra";
import path from "node:path";
import NativeModule from "node:module";

function evalModuleCode(code) {
    const reg = /([^}]+\})/;
    const match = reg.exec(code);
    if (match) {
        const fileId = Date.now().toString() + ".js";
        const m = new NativeModule(fileId);
        // module.paths = NativeModule._nodeModulePaths({ context: __dirname });
        m.filename = fileId;
        // @ts-expect-error @typescript-eslint/ban-ts-comment
        m._compile(match[1], fileId);
        return m.exports;
    }
    return null;
}
function getTypingFilePath(filename) {
    const dirName = path.dirname(filename);
    const baseName = path.basename(filename);
    return path.join(dirName, `${baseName}.d.ts`);
}
function getExportedKeys(content) {
    const keys = [];
    try {
        const exportContent = evalModuleCode(content);
        if (exportContent) {
            return Object.keys(exportContent);
        }
    }
    catch (e) {
        console.error("css-module-typing-loader: can't parse mini-css-extract-plugin export.");
        console.error(e);
    }
    return keys;
}
function generateInterface(content) {
    const keys = getExportedKeys(content);
    if (keys.length) {
        const interfaceContent = keys.map(k => `        ${k}: string;`).join("\n");
        return `declare namespace ModuleStyleNamespace {
    export interface IModuleStyle {
${interfaceContent}
    }
}
declare const StyleModule: ModuleStyleNamespace.IModuleStyle;
export = StyleModule;`;
    }
    return "";
}
export default function loader(source) {
    // @ts-expect-error 2683
    const callback = this.async();
    // @ts-expect-error 2683
    if (/[\\/]node_modules[\\/]/i.test(this.resourcePath)) {
        callback(null, source);
        return;
    }
    const icontent = generateInterface(source);
    if (icontent) {
        // @ts-expect-error 2683
        const typingFilePath = getTypingFilePath(this.resourcePath);
        if (!fs.existsSync(typingFilePath)) {
            try {
                fs.writeFileSync(typingFilePath, icontent, { encoding: "utf8" });
            } catch (e) {
                callback(e, source);
                return;
            }
        }
    }
    callback(null, source);
}
