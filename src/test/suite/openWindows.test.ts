import * as assert from "assert";
import fs = require("fs");
import os = require("os");
import path = require("path");
import { findOpenWindow, OpenWindow, publishWindow, readOtherWindows, STALE_MS, uriKey } from "../../core/openWindows";
import { Uri } from "vscode";

suite("openWindows", () => {
    const now = 1_000_000;
    const a = "file:///home/me/a";
    const b = "file:///home/me/b";

    test("this window wins when its own folder is the target", () => {
        const others: OpenWindow[] = [{ uri: a, at: now }];
        assert.strictEqual(findOpenWindow(others, a, a, now), "this");
    });

    test("another live window is found", () => {
        assert.strictEqual(findOpenWindow([{ uri: a, at: now - 1000 }], a, b, now), "other");
    });

    test("stale entries from a crashed window are ignored", () => {
        assert.strictEqual(findOpenWindow([{ uri: a, at: now - STALE_MS - 1 }], a, b, now), undefined);
    });

    test("not open anywhere", () => {
        assert.strictEqual(findOpenWindow([{ uri: b, at: now }], a, undefined, now), undefined);
    });

    test("uriKey ignores a trailing slash", () => {
        assert.strictEqual(uriKey(Uri.parse("file:///home/me/a/")), uriKey(Uri.file("/home/me/a")));
    });

    test("uriKey ignores the case of the WSL distro", () => {
        const fromProject = Uri.from({ scheme: "vscode-remote", authority: "wsl+Ubuntu", path: "/home/me/auth-service" });
        const fromWindow = Uri.parse("vscode-remote://wsl%2Bubuntu/home/me/auth-service");
        assert.strictEqual(uriKey(fromProject), uriKey(fromWindow));
    });

    // windows with different VS Code profiles do not share globalState, so they meet in a shared folder
    test("a window sees what another window published in the shared folder", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lemari-open-windows-"));
        try {
            publishWindow(dir, "window-a", a, now);
            publishWindow(dir, "window-b", b, now);
            assert.deepStrictEqual(readOtherWindows(dir, "window-b", now).map(w => w.uri), [a]);

            publishWindow(dir, "window-a", undefined, now);
            assert.deepStrictEqual(readOtherWindows(dir, "window-b", now), []);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    test("stale window files are removed", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lemari-open-windows-"));
        try {
            publishWindow(dir, "crashed", a, now - STALE_MS - 1);
            assert.deepStrictEqual(readOtherWindows(dir, "me", now), []);
            assert.deepStrictEqual(fs.readdirSync(dir), []);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    test("missing shared folder means no other windows", () => {
        assert.deepStrictEqual(readOtherWindows(path.join(os.tmpdir(), "lemari-missing-" + Date.now()), "me", now), []);
    });
});
