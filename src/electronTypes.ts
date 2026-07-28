/**
 * 最小化的 Electron / Obsidian 私有 API 类型声明。
 * 只声明我们实际用到的成员,避免 any。
 */

export interface ElectronCookieDetails {
	url: string;
	name: string;
	value: string;
	domain?: string;
	path?: string;
	secure?: boolean;
	httpOnly?: boolean;
	expirationDate?: number;
	sameSite?: "unspecified" | "no_restriction" | "lax" | "strict";
}

export interface ElectronCookies {
	set(details: ElectronCookieDetails): Promise<void>;
}

export interface ElectronSession {
	cookies: ElectronCookies;
	getUserAgent(): string;
	setUserAgent(userAgent: string): void;
}

export interface ElectronRemote {
	session: {
		fromPartition(partition: string): ElectronSession;
	};
}

interface ElectronModule {
	remote?: ElectronRemote;
}

type ElectronRequire = (module: string) => unknown;

/**
 * 通过 require 拿到 electron 及其 remote。
 * Obsidian 桌面端(Electron)运行时提供 electron 与 @electron/remote。
 * 这是 Obsidian 插件访问 Web Viewer session 的既有方式(核心 Web Viewer 亦如此)。
 */
export function getElectronRemote(): ElectronRemote {
	const req = (window as unknown as { require?: ElectronRequire }).require;
	if (typeof req !== "function") {
		throw new Error("当前环境不支持 require(electron);仅桌面端可用。");
	}
	const electron = req("electron") as ElectronModule;
	const remote = electron.remote ?? (req("@electron/remote") as ElectronRemote);
	if (!remote?.session) {
		throw new Error("无法获取 Electron remote session。");
	}
	return remote;
}
