/*---------------------------------------------------------------------------------------------
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import { Disposable, env, Memento, Uri, workspace } from "vscode";

// The extension API only sees this window's folder, so every window publishes its own in globalState
// (shared and synced across windows). A heartbeat keeps entries fresh; entries of crashed windows go stale.
// shortcut: a crashed window counts as open for up to STALE_MS; a false hit only opens a new window instead of asking.
const KEY_PREFIX = "openWindow.";
const HEARTBEAT_MS = 60_000;
export const STALE_MS = 150_000;

export interface OpenWindow {
    uri: string;
    at: number;
}

export type OpenWhere = "this" | "other";

export function uriKey(uri: Uri): string {
    return uri.toString().replace(/\/+$/, "");
}

export function findOpenWindow(others: OpenWindow[], target: string, self: string | undefined, now: number): OpenWhere | undefined {
    if (self === target) {
        return "this";
    }
    return others.some(w => w.uri === target && now - w.at < STALE_MS) ? "other" : undefined;
}

function currentWindowKey(): string | undefined {
    const file = workspace.workspaceFile;
    const uri = file && file.scheme !== "untitled" ? file : workspace.workspaceFolders?.[0]?.uri;
    return uri ? uriKey(uri) : undefined;
}

const ownKey = () => KEY_PREFIX + env.sessionId;

function otherWindowKeys(state: Memento): string[] {
    return state.keys().filter(k => k.startsWith(KEY_PREFIX) && k !== ownKey());
}

export function whereIsOpen(state: Memento, projectUri: Uri): OpenWhere | undefined {
    const others = otherWindowKeys(state).map(k => state.get<OpenWindow>(k)).filter(w => !!w);
    return findOpenWindow(others, uriKey(projectUri), currentWindowKey(), Date.now());
}

export function trackOpenWindow(state: Memento): Disposable {
    const publish = () => {
        const now = Date.now();
        for (const k of otherWindowKeys(state)) {
            const w = state.get<OpenWindow>(k);
            if (!w || now - w.at >= STALE_MS) {
                state.update(k, undefined);
            }
        }
        const uri = currentWindowKey();
        state.update(ownKey(), uri ? { uri, at: now } : undefined);
    };
    publish();
    const timer = setInterval(publish, HEARTBEAT_MS);
    const folders = workspace.onDidChangeWorkspaceFolders(publish);
    return {
        dispose: () => {
            clearInterval(timer);
            folders.dispose();
            state.update(ownKey(), undefined);
        }
    };
}
