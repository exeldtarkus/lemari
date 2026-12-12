import * as assert from "assert";
import { findOpenWindow, OpenWindow, STALE_MS, uriKey } from "../../core/openWindows";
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
});
