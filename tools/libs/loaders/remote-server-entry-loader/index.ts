/**
 * Replaces the placeholder remote-server entry with the generated factory
 * source. The source is built in memory by RemoteServerPack from
 * federation.exposes; nothing is written to the user's project.
 */
export default function remoteServerEntryLoader(this: any, source: string) {
    const options = this.getOptions ? this.getOptions() : {};
    if (options && typeof options.source === "string") {
        if (this.cacheable) {
            this.cacheable(true);
        }
        return options.source;
    }
    return source;
}
