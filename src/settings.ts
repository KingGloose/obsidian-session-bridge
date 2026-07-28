import { App, PluginSettingTab, Setting } from "obsidian";
import { BROWSERS, BrowserId } from "./browsers";
import { getStrings, LangSetting } from "./i18n";
import type SessionBridgePlugin from "./main";

export const REPO_URL = "https://github.com/KingGloose/obsidian-session-bridge";

export interface SessionBridgeSettings {
	language: LangSetting;
	browser: BrowserId;
	profile: string;
	/** 域名黑名单：命中这些域及其子域的 cookie 不导入 */
	domainBlacklist: string[];
	alignUserAgent: boolean;
	lastSync?: { time: number; count: number };
}

export const DEFAULT_SETTINGS: SessionBridgeSettings = {
	language: "auto",
	browser: "chrome",
	profile: "Default",
	domainBlacklist: [],
	alignUserAgent: true,
	lastSync: undefined,
};

export class SessionBridgeSettingTab extends PluginSettingTab {
	plugin: SessionBridgePlugin;

	constructor(app: App, plugin: SessionBridgePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		const t = getStrings(this.plugin.settings.language);

		// 安全提示置顶(callout 样式)
		const notice = containerEl.createDiv({ cls: "bcs-notice" });
		notice.createEl("strong", { text: t.noticeTitle });
		notice.createEl("p", { text: t.noticeBody1 });
		notice.createEl("p", { text: t.noticeBody2 });

		// 语言
		new Setting(containerEl)
			.setName(t.languageName)
			.setDesc(t.languageDesc)
			.addDropdown((dd) => {
				dd.addOption("auto", t.langAuto);
				dd.addOption("en", t.langEn);
				dd.addOption("zh", t.langZh);
				dd.setValue(this.plugin.settings.language).onChange(async (v) => {
					this.plugin.settings.language = v as LangSetting;
					await this.plugin.saveSettings();
					this.display(); // 立即用新语言重绘
				});
			});

		// 源浏览器
		new Setting(containerEl)
			.setName(t.browserName)
			.setDesc(t.browserDesc)
			.addDropdown((dd) => {
				(Object.keys(BROWSERS) as BrowserId[]).forEach((id) => {
					dd.addOption(id, BROWSERS[id].label);
				});
				dd.setValue(this.plugin.settings.browser).onChange(async (v) => {
					this.plugin.settings.browser = v as BrowserId;
					await this.plugin.saveSettings();
				});
			});

		// Profile
		new Setting(containerEl)
			.setName(t.profileName)
			.setDesc(t.profileDesc)
			.addText((txt) => {
				txt
					.setPlaceholder("Default")
					.setValue(this.plugin.settings.profile)
					.onChange(async (v) => {
						this.plugin.settings.profile = v.trim() || "Default";
						await this.plugin.saveSettings();
					});
			});

		// 域名黑名单
		new Setting(containerEl)
			.setName(t.blacklistName)
			.setDesc(t.blacklistDesc)
			.addTextArea((ta) => {
				ta
					.setPlaceholder(t.blacklistPlaceholder)
					.setValue(this.plugin.settings.domainBlacklist.join("\n"))
					.onChange(async (v) => {
						this.plugin.settings.domainBlacklist = v
							.split("\n")
							.map((s) => s.trim())
							.filter((s) => s.length > 0);
						await this.plugin.saveSettings();
					});
				ta.inputEl.rows = 6;
				ta.inputEl.addClass("bcs-blacklist-input");
			});

		// UA 对齐
		new Setting(containerEl)
			.setName(t.uaName)
			.setDesc(t.uaDesc)
			.addToggle((tg) => {
				tg.setValue(this.plugin.settings.alignUserAgent).onChange(
					async (v) => {
						this.plugin.settings.alignUserAgent = v;
						await this.plugin.saveSettings();
					}
				);
			});

		// 立即同步
		new Setting(containerEl)
			.setName(t.syncName)
			.setDesc(t.syncDesc)
			.addButton((btn) => {
				btn
					.setButtonText(t.syncButton)
					.setCta()
					.onClick(async () => {
						btn.setDisabled(true);
						btn.setButtonText(t.syncingButton);
						try {
							await this.plugin.syncNow();
						} finally {
							btn.setDisabled(false);
							btn.setButtonText(t.syncButton);
							this.display();
						}
					});
			});

		// 上次同步信息
		const last = this.plugin.settings.lastSync;
		if (last) {
			containerEl.createEl("p", {
				text: t.lastSync(new Date(last.time).toLocaleString(), last.count),
				cls: "setting-item-description",
			});
		}

		// 开源地址
		new Setting(containerEl)
			.setName(t.repoName)
			.setDesc(t.repoDesc)
			.addButton((btn) => {
				btn.setButtonText(t.repoLink).onClick(() => {
					window.open(REPO_URL, "_blank");
				});
			});
	}
}
