/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as assert from "assert";
import { repoNameFromUrl } from "../../utils/gitClone";

suite("repoNameFromUrl", () => {
    test("takes the last path segment of an http url without .git", () => {
        assert.strictEqual(repoNameFromUrl("http://10.3.1.67:8080/BCALifeAppsNew/auth-service.git"), "auth-service");
    });

    test("works for urls without .git and with a trailing slash", () => {
        assert.strictEqual(repoNameFromUrl("https://github.com/exeldtarkus/lemari/"), "lemari");
    });

    test("works for scp-like ssh urls", () => {
        assert.strictEqual(repoNameFromUrl("git@github.com:exeldtarkus/lemari.git"), "lemari");
    });

    test("ignores surrounding whitespace", () => {
        assert.strictEqual(repoNameFromUrl("  https://host/org/repo.git  "), "repo");
    });

    test("returns undefined for blank input or a url without a repository name", () => {
        assert.strictEqual(repoNameFromUrl(""), undefined);
        assert.strictEqual(repoNameFromUrl("   "), undefined);
        assert.strictEqual(repoNameFromUrl("https://host/"), undefined);
        assert.strictEqual(repoNameFromUrl(".git"), undefined);
    });
});
