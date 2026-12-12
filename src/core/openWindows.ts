/*---------------------------------------------------------------------------------------------
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import fs = require("fs");
import path = require("path");
import { Disposable, env, Uri, workspace } from "vscode";

// The extension API only sees this window's folder, so every window publishes its own as one file in a shared folder.
// globalState is not used: it is separate per VS Code profile, and windows with other profiles must see each other.
// A heartbeat keeps the files fresh; files of crashed windows go stale.
// shortcut: a crashed window counts as open for up to STALE_MS; a false hit only opens a new window instead of asking.
// shortcut: windows whose extension host runs remotely (WSL/SSH) use another disk and are not seen from local windows.
const HEARTBEAT_MS = 60_000;
export const STALE_MS = 150_000;

export interface OpenWindow {
    uri: string;
    at: number;
}

export type OpenWhere = "this" | "other";

// the authority (e.g. `wsl+Ubuntu`) is case-insensitive
export function uriKey(uri: Uri): string {
    return uri.with({ authority: uri.authority.toLowerCase() }).toString().replace(/\/+$/, "");
}

export function findOpenWindow(others: OpenWindow[], target: string, self: string | undefined, now: number): OpenWhere | undefined {
    if (self === target) {
        return "this";
    }
    return others.some(w => w.uri === target && now - w.at < STALE_MS) ? "other" : undefined;
}

const windowFile = (dir: string, id: string) => path.join(dir, `${id}.json`);

export function publishWindow(dir: string, id: string, uri: string | undefined, now: number) {
    try {
        if (uri) {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(windowFile(dir, id), JSON.stringify({ uri, at: now }));
        } else {
            fs.rmSync(windowFile(dir, id), { force: true });
        }
    } catch (error) {
        console.error("publishWindow - EXCEPTION CAUGHT | could not write " + windowFile(dir, id), error);
    }
}

// other windows' entries; stale files are removed on the way
export function readOtherWindows(dir: string, id: string, now: number): OpenWindow[] {
    let files: string[];
    try {
        files = fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== `${id}.json`);
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("readOtherWindows - EXCEPTION CAUGHT | could not list " + dir, error);
        }
        return [];
    }
    const windows: OpenWindow[] = [];
    for (const f of files) {
        const file = path.join(dir, f);
        try {
            const w = JSON.parse(fs.readFileSync(file, "utf8")) as OpenWindow;
            if (now - w.at >= STALE_MS) {
                fs.rmSync(file, { force: true });
            } else {
                windows.push(w);
            }
        } catch (error) {
            // another window may be deleting or rewriting it right now
            if (error.code !== "ENOENT") {
                console.error("readOtherWindows - EXCEPTION CAUGHT | could not read " + file, error);
            }
        }
    }
    return windows;
}

function currentWindowKey(): string | undefined {
    const file = workspace.workspaceFile;
    const uri = file && file.scheme !== "untitled" ? file : workspace.workspaceFolders?.[0]?.uri;
    return uri ? uriKey(uri) : undefined;
}

export function whereIsOpen(dir: string, projectUri: Uri): OpenWhere | undefined {
    const now = Date.now();
    return findOpenWindow(readOtherWindows(dir, env.sessionId, now), uriKey(projectUri), currentWindowKey(), now);
}

let sharedDir: string | undefined;

// the opened window only publishes itself once it activates (a WSL window takes a while), so the opener publishes it
// right away; the entry expires like a crashed window's
export function markOpening(uri: Uri, dir = sharedDir) {
    if (dir) {
        publishWindow(dir, `opening-${Date.now()}-${Math.random().toString(36).slice(2)}`, uriKey(uri), Date.now());
    }
}

// dir: a folder shared by all profiles, e.g. the extension's globalStorageUri
export function trackOpenWindow(dir: string): Disposable {
    sharedDir = dir;
    const publish = () => publishWindow(dir, env.sessionId, currentWindowKey(), Date.now());
    publish();
    const timer = setInterval(publish, HEARTBEAT_MS);
    const folders = workspace.onDidChangeWorkspaceFolders(publish);
    return {
        dispose: () => {
            clearInterval(timer);
            folders.dispose();
            publishWindow(dir, env.sessionId, undefined, Date.now());
        }
    };
}
