/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import fs = require("fs");
import { commands, Disposable, l10n, MessageItem, QuickInputButton, QuickPickItem, QuickPickItemKind, ThemeIcon, window, workspace } from "vscode";
import { ThemeIcons } from "vscode-ext-codicons";
import { CustomProjectLocator } from "../autodetect/abstractLocator";
import { Locators } from "../autodetect/locators";
import { Container } from "../core/container";
import { Project } from "../core/project";
import { ProjectStorage } from "../storage/storage";
import { PathUtils } from "../utils/path";
import { isRemotePath } from "../utils/remote";
import { buildProjectUri } from "../utils/uri";
import { markOpening } from "../core/openWindows";
import { getGitBranch } from "../utils/git";
import { CommandLocation, ConfirmSwitchOnActiveWindowMode, OpenInCurrentWindowIfEmptyMode } from "../core/constants";

function getProjects(itemsSorted: any[]): Promise<any[]> {

    return new Promise((resolve) => {

        resolve(itemsSorted);

    });
}

function folderNotFound(name: string, projectStorage: ProjectStorage) {

    const optionUpdateProject = <MessageItem>{
        title: l10n.t("Update Project")
    };
    const optionDeleteProject = <MessageItem>{
        title: l10n.t("Delete Project")
    };

    window.showErrorMessage(l10n.t("The project has an invalid path. What would you like to do?"), optionUpdateProject, optionDeleteProject).then(option => {
        // nothing selected
        if (typeof option === "undefined") {
            return;
        }

        if (option.title === l10n.t("Update Project")) {
            commands.executeCommand("lemari.editProjects");
        } else { // Update Project
            projectStorage.pop(name);
            projectStorage.save();
            return;
        }
    });
}

// items of the project list keep the raw project path next to the displayed one
type ProjectPickItem = QuickPickItem & { path?: string };

function canPickSelectedProject(item: ProjectPickItem, projectStorage: ProjectStorage): boolean {
    // the list shows the path on the detail line and keeps the raw value in `path`
    const projectPath: string = item.path ?? item.description;

    if (isRemotePath(projectPath)) {
        return true;
    }

    if (fs.existsSync(projectPath.toString())) {
        return true;
    }

    if (item.label.substr(0, 2) === "$(") {
        window.showErrorMessage(l10n.t("Path does not exist or is unavailable."));
        return false;
    }

    folderNotFound(item.label, projectStorage);
}

function getProjectsFromLocator(folders: any, locators: Locators, locatorToFilter: CustomProjectLocator, locatorToGetFrom: CustomProjectLocator) {
    if (locatorToFilter && locatorToFilter !== locatorToGetFrom) {
        return folders;
    }

    if (!locators) {
        return folders;
    }

    return locators.getLocatorProjects(<any[]>folders, locatorToGetFrom);
}

class OpenInNewWindowButton implements QuickInputButton {
    constructor(public iconPath: ThemeIcon, public tooltip: string) { }
}

const openInNewWindowButton = new OpenInNewWindowButton(ThemeIcons.link_external, l10n.t('Open in New Window'));

export interface Picked<T> {
    item: T;
    button: QuickInputButton | undefined
}

export async function pickProjects(projectStorage: ProjectStorage, locators: Locators, showOpenInNewWindowButton: boolean,
    locatorToFilter: CustomProjectLocator): Promise<Picked<Project> | undefined> {
    const disposables: Disposable[] = [];

    try {
        return await new Promise<Picked<Project> | undefined>((resolve) => {
            let items = [];
            const filterByTags = Container.context.globalState.get<string[]>("filterByTags", []);
            if (projectStorage) {
                items = projectStorage.getProjectsByTags(filterByTags);
                if (locators) {
                    items = locators?.sortGroupedList(items);
                }
            }

            getProjects(items)
                .then((folders) => {
                    return getProjectsFromLocator(folders, locators, locatorToFilter, locators?.gitLocator);
                })
                .then((folders) => {
                    return getProjectsFromLocator(folders, locators, locatorToFilter, locators?.vscLocator);
                })
                .then((folders) => {
                    return getProjectsFromLocator(folders, locators, locatorToFilter, locators?.mercurialLocator);
                })
                .then((folders) => {
                    return getProjectsFromLocator(folders, locators, locatorToFilter, locators?.svnLocator);
                })
                .then((folders) => {
                    return getProjectsFromLocator(folders, locators, locatorToFilter, locators?.anyLocator);
                })
                .then((folders) => { // sort
                    if ((<any[]>folders).length === 0) {
                        window.showInformationMessage(l10n.t("No projects saved yet!"));
                        return resolve(undefined);
                    } else {
                        const grouped = workspace.getConfiguration("lemari").get("groupList", true);
                        if (!grouped) {
                            if (locators) {
                                folders = locators?.sortProjectList(folders);
                            }
                        }
                        commands.executeCommand("setContext", "inProjectManagerList", true);

                        //
                        const showGitBranchInCommandPalette = workspace.getConfiguration("lemari").get<string>("git.showBranchName", "never");
                        // two lines per project: name (+ branch or a missing-path warning) on top, the path below
                        const toQuickPickItem = (folder) => {
                            let description: string | undefined = folder.detail; // set by indicateInvalidPaths for missing folders
                            if (!description && (showGitBranchInCommandPalette === "onlyInCommandPalette" || showGitBranchInCommandPalette === "always")) {
                                const gitBranch = getGitBranch(PathUtils.expandHomePath(folder.description));
                                if (gitBranch) {
                                    description = `$(git-branch) ${gitBranch}`;
                                }
                            }
                            return {
                                label: folder.label,
                                description: description,
                                detail: folder.description,
                                path: folder.description,
                                profile: folder.profile,
                                // auto-detected labels already start with `$(git-branch)`, favorites get their own icon or a plain folder
                                iconPath: folder.group ? undefined : new ThemeIcon(folder.icon ?? (isRemotePath(folder.description) ? "remote" : "folder")),
                                buttons: showOpenInNewWindowButton ? [ openInNewWindowButton ] : []
                            };
                        };

                        // one separator per kind (Favorites, Git, ...) when the list is grouped, with the number of projects in it
                        const groupOf = (folder): string => folder.group ?? l10n.t("Favorites");
                        const projects = <any[]>folders;
                        const groupSizes = new Map<string, number>();
                        for (const folder of projects) {
                            groupSizes.set(groupOf(folder), (groupSizes.get(groupOf(folder)) ?? 0) + 1);
                        }
                        const items: any[] = [];
                        let currentGroup: string | undefined;
                        for (const folder of projects) {
                            const group = groupOf(folder);
                            if (grouped && group !== currentGroup) {
                                items.push({ label: `${group} (${groupSizes.get(group)})`, kind: QuickPickItemKind.Separator });
                                currentGroup = group;
                            }
                            items.push(toQuickPickItem(folder));
                        }

                        const input = window.createQuickPick();
                        input.title = l10n.t("Open a Project");
                        input.placeholder = l10n.t("Type a name or part of a path");
                        input.matchOnDescription = false;
                        input.matchOnDetail = workspace.getConfiguration("lemari").get("filterOnFullPath", true);
                        input.items = items;
                        input.onDidChangeSelection(items => {
                            const item = <any>items[ 0 ];
                            if (item) {
                                if (!canPickSelectedProject(item, projectStorage)) {
                                    resolve(undefined);
                                    input.hide();
                                    return;
                                }

                                resolve(<Picked<Project>>{
                                    item: {
                                        name: item.label,
                                        rootPath: PathUtils.normalizePath(item.path),
                                        profile: item.profile,
                                    }, button: undefined
                                });
                                input.hide();
                                return;
                            }
                        }),
                        input.onDidTriggerItemButton(item => {
                            if (item) {
                                if (!canPickSelectedProject(item.item, projectStorage)) {
                                    resolve(undefined);
                                    input.hide();
                                    return;
                                }

                                resolve(<Picked<Project>>{
                                    item: {
                                        name: item.item.label,
                                        rootPath: PathUtils.normalizePath((item.item as ProjectPickItem).path)
                                    }, button: item.button
                                });
                                input.hide();
                                return;
                            }
                        }),
                        input.onDidHide(() => {
                            commands.executeCommand("setContext", "inProjectManagerList", false);
                            resolve(undefined);
                            input.dispose();
                            return;
                        });
                        input.show();

                    }
                });
        });

    } finally {
        disposables.forEach(d => d.dispose());
    }

}

export function shouldOpenInNewWindow(openInNewWindow: boolean, calledFrom: CommandLocation): boolean {
    if (!openInNewWindow) {
        return false;
    }

    if (workspace.workspaceFolders || window.activeTextEditor) {
        return openInNewWindow;
    }

    // Check for setting name before and after typo was corrected
    const oldValue = workspace.getConfiguration("lemari").inspect("openInCurrenWindowIfEmpty");
    const newValue = workspace.getConfiguration("lemari").inspect("openInCurrentWindowIfEmpty");

    let config: string | unknown;
    if (oldValue.globalValue) {
        config = newValue.globalValue === undefined ? oldValue.globalValue : newValue.globalValue;
    } else {
        config = workspace.getConfiguration("lemari").get<string>("openInCurrentWindowIfEmpty");
    }

    if (config === OpenInCurrentWindowIfEmptyMode.always) {
        return false;
    }
    if (config === OpenInCurrentWindowIfEmptyMode.never) {
        return openInNewWindow;
    }

    switch (config) {
        case OpenInCurrentWindowIfEmptyMode.always:
            return false;
        case OpenInCurrentWindowIfEmptyMode.never:
            return openInNewWindow;
        case OpenInCurrentWindowIfEmptyMode.onlyUsingCommandPalette:
            return calledFrom !== CommandLocation.CommandPalette;
        case OpenInCurrentWindowIfEmptyMode.onlyUsingSideBar:
            return calledFrom !== CommandLocation.SideBar;
    }
}

function shouldConfirmSwitchOnActiveWindow(calledFrom: CommandLocation): boolean {
    if (!workspace.workspaceFolders || !window.activeTextEditor) {
        return false;
    }

    const config = workspace.getConfiguration("lemari").get<string>("confirmSwitchOnActiveWindow", ConfirmSwitchOnActiveWindowMode.never);

    switch (config) {
        case ConfirmSwitchOnActiveWindowMode.never:
            return false;
        case ConfirmSwitchOnActiveWindowMode.onlyUsingCommandPalette:
            return calledFrom === CommandLocation.CommandPalette;
        case ConfirmSwitchOnActiveWindowMode.onlyUsingSideBar:
            return calledFrom === CommandLocation.SideBar;
        case ConfirmSwitchOnActiveWindowMode.always:
            return true;
    }
}

export async function canSwitchOnActiveWindow(calledFrom: CommandLocation): Promise<boolean> {
    const showConfirmation = shouldConfirmSwitchOnActiveWindow(calledFrom);
    if (!showConfirmation) {
        return true;
    }

    const optionOpenProject = <MessageItem>{
        title: l10n.t("Open Project")
    };
    const answer = await window.showWarningMessage(l10n.t("Do you want to open the project in the active window?"), { modal: true }, optionOpenProject);
    return answer === optionOpenProject;
}

// second step after picking a project: undefined when the user cancels
export async function pickOpenInNewWindow(projectName: string): Promise<boolean | undefined> {
    const items = [
        { label: `$(window) ${l10n.t("Open in This Window")}`, newWindow: false },
        { label: `$(link-external) ${l10n.t("Open in New Window")}`, newWindow: true }
    ];
    const picked = await window.showQuickPick(items, { placeHolder: l10n.t("Where do you want to open \"{0}\"?", projectName) });
    return picked?.newWindow;
}

export async function openPickedProject(picked: Picked<Project>, forceNewWindow: boolean, calledFrom: CommandLocation, chosenNewWindow?: boolean) {
    if (!picked) { return; }

    // an explicit window choice already answers the "switch active window" confirmation
    if (!picked.button && chosenNewWindow === undefined) {
        if (!forceNewWindow && !await canSwitchOnActiveWindow(calledFrom)) {
            return;
        }
    }

    Container.stack.push(picked.item.name);
    Container.context.globalState.update("recent", Container.stack.toString());

    const openInNewWindow = chosenNewWindow ?? shouldOpenInNewWindow(forceNewWindow || !!picked.button, calledFrom);
    const uri = buildProjectUri(picked.item.rootPath);
    // an explicit "This Window" must win over `window.openFoldersInNewWindow: on`
    markOpening(uri);
    commands.executeCommand("vscode.openFolder", uri, { forceProfile: picked.item.profile, forceNewWindow: openInNewWindow, forceReuseWindow: chosenNewWindow === false })
        .then(
            () => ({}),  // done
            () => window.showInformationMessage(l10n.t("Could not open the project!")));
}