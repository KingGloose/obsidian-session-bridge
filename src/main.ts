import { Notice, Plugin } from "obsidian";
import { BROWSERS, localStatePath } from "./browsers";
import { readCookies, resolveCookieDb } from "./cookieReader";
import { createDecryptor } from "./decrypt";
import { getElectronRemote, ElectronSession } from "./electronTypes";
import { getStrings } from "./i18n";
import { injectCookies } from "./injector";
import {
	SessionBridgeSettings,
	SessionBridgeSettingTab,
	DEFAULT_SETTINGS,
} from "./settings";

export default class SessionBridgePlugin extends Plugin {
	settings!: SessionBridgeSettings;

	async onload() {
		await this.loadSettings();

		this.addCommand({
			id: "sync-login-state-from-browser",
			name: getStrings(this.settings.language).commandSync,
			callback: () => this.syncNow(),
		});

		this.addSettingTab(new SessionBridgeSettingTab(this.app, this));
	}

	onunload() {}

	async loadSettings() {
		const data = (await this.loadData()) as Partial<SessionBridgeSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	/** 取 web viewer 用的持久 partition */
	private getWebviewPartition(): string {
		const appId = (this.app as unknown as { appId: string }).appId;
		return "persist:vault-" + appId;
	}

	/** 通过 @electron/remote 拿到 web viewer 的 session */
	private getWebviewSession(): ElectronSession {
		const remote = getElectronRemote();
		return remote.session.fromPartition(this.getWebviewPartition());
	}

	async syncNow(): Promise<void> {
		const s = this.settings;
		const browser = BROWSERS[s.browser];
		const t = getStrings(s.language);

		// 平台检查
		if (process.platform !== "darwin" && process.platform !== "win32") {
			new Notice(t.unsupportedPlatform(process.platform));
			return;
		}

		// 1. 定位 cookie 库
		const dbPath = resolveCookieDb(s.browser, s.profile);
		if (!dbPath) {
			new Notice(t.dbNotFound(browser.label, s.profile));
			return;
		}

		try {
			// 2. 创建解密器(macOS: Keychain / Windows: DPAPI)
			const lsPath =
				process.platform === "win32" ? localStatePath(s.browser) : undefined;
			const decryptor = await createDecryptor(browser, lsPath);

			// 3. 读 cookie 库(纯 JS,跨平台)
			const rows = readCookies(dbPath);
			if (rows.length === 0) {
				new Notice(t.dbEmpty(browser.label));
				return;
			}

			// 4. 注入 web viewer session(黑名单过滤在内部)
			const session = this.getWebviewSession();
			const result = await injectCookies(
				session,
				rows,
				decryptor,
				s.domainBlacklist
			);

			// 5. 可选 UA 对齐
			if (s.alignUserAgent) {
				try {
					const ua = session.getUserAgent();
					const cleaned = ua
						.split(" ")
						.filter((p) => !/^(obsidian|electron)/i.test(p))
						.join(" ");
					session.setUserAgent(cleaned);
				} catch {
					/* 忽略 UA 设置失败 */
				}
			}

			// 6. 记录 & 反馈
			s.lastSync = { time: Date.now(), count: result.success };
			await this.saveSettings();

			new Notice(t.syncResult(result), 8000);

			if (result.errors.length > 0) {
				console.warn("[session-bridge] inject errors:", result.errors);
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			console.error("[session-bridge] sync failed:", e);
			new Notice(t.syncFailed(msg), 10000);
		}
	}
}
