/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

// Folder name `git clone <url>` would create: last path segment without `.git`.
// The scheme + host (`https://host`) or the scp-like `user@host:` prefix is dropped first,
// so a url without a repository path gives undefined instead of the host name.
export function repoNameFromUrl(url: string): string | undefined {
    const repoPath = url.trim()
        .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "")
        .replace(/^[^/]*:/, "");
    const last = repoPath.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
    const name = last.replace(/\.git$/i, "");
    return name.length > 0 ? name : undefined;
}
