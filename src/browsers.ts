import * as os from "os";
import * as path from "path";

export type BrowserId = "chrome" | "edge" | "brave" | "arc";

export interface BrowserDef {
	id: BrowserId;
	label: string;
	/** macOS: ~/Library/Application Support 下的相对目录 */
	macSubdir: string;
	/** Windows: %LOCALAPPDATA% 下的相对目录(到 User Data 一级) */
	winSubdir: string;
	/** macOS Keychain 中 Safe Storage 的 service 名 */
	keychainService: string;
	/** Keychain account 名(macOS 上通常等于浏览器展示名) */
	keychainAccount: string;
}

const HOME = os.homedir();
const MAC_APP_SUPPORT = path.join(HOME, "Library", "Application Support");
const WIN_LOCALAPPDATA =
	process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local");

export const BROWSERS: Record<BrowserId, BrowserDef> = {
	chrome: {
		id: "chrome",
		label: "Google Chrome",
		macSubdir: "Google/Chrome",
		winSubdir: "Google/Chrome/User Data",
		keychainService: "Chrome Safe Storage",
		keychainAccount: "Chrome",
	},
	edge: {
		id: "edge",
		label: "Microsoft Edge",
		macSubdir: "Microsoft Edge",
		winSubdir: "Microsoft/Edge/User Data",
		keychainService: "Microsoft Edge Safe Storage",
		keychainAccount: "Microsoft Edge",
	},
	brave: {
		id: "brave",
		label: "Brave",
		macSubdir: "BraveSoftware/Brave-Browser",
		winSubdir: "BraveSoftware/Brave-Browser/User Data",
		keychainService: "Brave Safe Storage",
		keychainAccount: "Brave",
	},
	arc: {
		id: "arc",
		label: "Arc",
		macSubdir: "Arc/User Data",
		// Arc on Windows 仍在早期,路径可能变动
		winSubdir: "Packages/TheBrowserCompany.Arc/User Data",
		keychainService: "Arc Safe Storage",
		keychainAccount: "Arc",
	},
};

/** 浏览器用户数据根目录(内含各 profile 与 Local State) */
export function userDataDir(id: BrowserId): string {
	const def = BROWSERS[id];
	if (process.platform === "win32") {
		// Edge 的 User Data 在 LOCALAPPDATA,Chrome/Brave 也是
		return path.join(WIN_LOCALAPPDATA, def.winSubdir);
	}
	return path.join(MAC_APP_SUPPORT, def.macSubdir);
}

/** Local State 文件路径(Windows 解密 master key 用;macOS 也存在但用不到) */
export function localStatePath(id: BrowserId): string {
	return path.join(userDataDir(id), "Local State");
}

/**
 * cookie 库路径候选。新版 Chromium 把 Cookies 放在 <profile>/Network/Cookies,
 * 老版本直接在 <profile>/Cookies。两个都返回,读取时挑存在的那个。
 */
export function cookieDbCandidates(id: BrowserId, profile: string): string[] {
	const base = path.join(userDataDir(id), profile);
	return [
		path.join(base, "Network", "Cookies"),
		path.join(base, "Cookies"),
	];
}
