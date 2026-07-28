import { getLanguage } from "obsidian";

/**
 * 极简 i18n:内置中/英两套文案,支持跟随 Obsidian 或手动指定。
 * 无第三方依赖。
 */

export type Lang = "en" | "zh";
export type LangSetting = "auto" | "en" | "zh";

export interface Strings {
	// 设置页 - 顶部说明
	noticeTitle: string;
	noticeBody1: string;
	noticeBody2: string;
	// 设置项
	languageName: string;
	languageDesc: string;
	langAuto: string;
	langEn: string;
	langZh: string;
	browserName: string;
	browserDesc: string;
	profileName: string;
	profileDesc: string;
	blacklistName: string;
	blacklistDesc: string;
	blacklistPlaceholder: string;
	uaName: string;
	uaDesc: string;
	syncName: string;
	syncDesc: string;
	syncButton: string;
	syncingButton: string;
	lastSync: (time: string, count: number) => string;
	repoName: string;
	repoDesc: string;
	repoLink: string;
	// 命令
	commandSync: string;
	// 同步过程的 Notice
	unsupportedPlatform: (platform: string) => string;
	dbNotFound: (browser: string, profile: string) => string;
	dbEmpty: (browser: string) => string;
	syncResult: (r: {
		total: number;
		success: number;
		blocked: number;
		skippedDecrypt: number;
		failed: number;
	}) => string;
	syncFailed: (msg: string) => string;
}

const en: Strings = {
	noticeTitle: "About login session sync",
	noticeBody1:
		"Injects cookies from a locally logged-in browser into the Obsidian Web Viewer, on demand. The Web Viewer cookie store is unencrypted on disk — any program that can read your home directory can read these sessions.",
	noticeBody2:
		"Use the blacklist below to exclude sensitive sites (banking, payment, etc.). Accounts with device binding (e.g. Google) usually cannot be logged in by copying cookies.",
	languageName: "Language",
	languageDesc: "Interface language. Auto follows Obsidian's language.",
	langAuto: "Auto (follow Obsidian)",
	langEn: "English",
	langZh: "中文",
	browserName: "Source browser",
	browserDesc: "Which browser to read the login session from",
	profileName: "Profile",
	profileDesc:
		'Browser profile name, "Default" by default. May be "Profile 1" etc. with multiple accounts.',
	blacklistName: "Domain blacklist",
	blacklistDesc:
		"One domain per line, e.g. .bank.com or alipay.com. Cookies of that domain and its subdomains will NOT be imported. Empty means import everything.",
	blacklistPlaceholder: ".alipay.com\n.icbc.com.cn",
	uaName: "Align User-Agent",
	uaDesc:
		"Set the Web Viewer's UA to match the selected browser, improving success on sites like Cloudflare.",
	syncName: "Sync now",
	syncDesc:
		"Read browser cookies and inject them into the Web Viewer. The first run triggers an OS permission prompt.",
	syncButton: "Sync now",
	syncingButton: "Syncing…",
	lastSync: (time, count) =>
		`Last sync: ${time}, ${count} cookies injected.`,
	repoName: "Source code",
	repoDesc: "Open source on GitHub — issues and contributions welcome.",
	repoLink: "GitHub repository",
	commandSync: "Sync login state from browser",
	unsupportedPlatform: (platform) =>
		`Session Bridge: platform ${platform} is not supported (macOS and Windows only).`,
	dbNotFound: (browser, profile) =>
		`Cookie database for ${browser} not found (profile=${profile}). Check the browser is installed and the profile name is correct.`,
	dbEmpty: (browser) => `${browser} cookie database is empty or unreadable.`,
	syncResult: (r) => {
		let msg = `Session Bridge: ${r.total} candidates, ${r.success} injected`;
		if (r.blocked > 0) msg += `, ${r.blocked} blocked`;
		if (r.skippedDecrypt > 0) msg += `, ${r.skippedDecrypt} undecryptable`;
		if (r.failed > 0) msg += `, ${r.failed} failed`;
		msg += ". Reopen a Web Viewer tab to take effect.";
		return msg;
	},
	syncFailed: (msg) => `Session Bridge failed: ${msg}`,
};

const zh: Strings = {
	noticeTitle: "关于登录态同步",
	noticeBody1:
		"按需把本机浏览器已登录站点的 cookie 注入 Obsidian Web Viewer。Web Viewer 的 cookie 库以明文存储,任何能读你 home 目录的程序都能读到这些登录态。",
	noticeBody2:
		"建议用下方黑名单排除敏感站点(银行、支付等)。Google 等有设备绑定校验的账号通常无法通过搬运 cookie 登录。",
	languageName: "语言",
	languageDesc: "界面语言。自动 = 跟随 Obsidian 的语言设置。",
	langAuto: "自动(跟随 Obsidian)",
	langEn: "English",
	langZh: "中文",
	browserName: "源浏览器",
	browserDesc: "从哪个浏览器读取登录态",
	profileName: "Profile 目录",
	profileDesc:
		'浏览器 profile 名,默认 "Default"。多账号时可能是 "Profile 1" 等。',
	blacklistName: "域名黑名单",
	blacklistDesc:
		"每行一个域名,如 .bank.com 或 alipay.com。命中该域及其所有子域的 cookie 不会导入。留空则导入全部。",
	blacklistPlaceholder: ".alipay.com\n.icbc.com.cn",
	uaName: "对齐 User-Agent",
	uaDesc:
		"把 Web Viewer 的 UA 设成所选浏览器的 UA,提升 Cloudflare 等站点的成功率。",
	syncName: "立即同步",
	syncDesc:
		"读取浏览器 cookie 并注入 Web Viewer。首次运行会弹系统授权。",
	syncButton: "立即同步",
	syncingButton: "同步中…",
	lastSync: (time, count) => `上次同步:${time},成功注入 ${count} 条 cookie。`,
	repoName: "开源地址",
	repoDesc: "项目在 GitHub 开源,欢迎提 issue 与贡献。",
	repoLink: "GitHub 仓库",
	commandSync: "从浏览器同步登录态",
	unsupportedPlatform: (platform) =>
		`Session Bridge:暂不支持当前平台(${platform}),目前仅 macOS 与 Windows。`,
	dbNotFound: (browser, profile) =>
		`未找到 ${browser} 的 cookie 库(profile=${profile})。请确认浏览器已安装、profile 名正确。`,
	dbEmpty: (browser) => `${browser} cookie 库为空或读取失败。`,
	syncResult: (r) => {
		let msg = `Session Bridge:候选 ${r.total} 条,成功注入 ${r.success} 条`;
		if (r.blocked > 0) msg += `,黑名单拦截 ${r.blocked} 条`;
		if (r.skippedDecrypt > 0) msg += `,解密跳过 ${r.skippedDecrypt} 条`;
		if (r.failed > 0) msg += `,失败 ${r.failed} 条`;
		msg += "。重新打开 Web Viewer 标签生效。";
		return msg;
	},
	syncFailed: (msg) => `Session Bridge 失败:${msg}`,
};

const TABLE: Record<Lang, Strings> = { en, zh };

/** 解析实际生效语言:auto 时读 Obsidian 的界面语言 */
export function resolveLang(setting: LangSetting): Lang {
	if (setting === "en" || setting === "zh") return setting;
	// auto:跟随 Obsidian 界面语言
	try {
		if (getLanguage().toLowerCase().startsWith("zh")) return "zh";
	} catch {
		/* ignore */
	}
	return "en";
}

export function getStrings(setting: LangSetting): Strings {
	return TABLE[resolveLang(setting)];
}
