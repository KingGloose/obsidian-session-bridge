import { execFile } from "child_process";
import * as crypto from "crypto";
import * as fs from "fs";
import { promisify } from "util";
import { BrowserDef } from "./browsers";

const execFileP = promisify(execFile);

/** 平台无关的解密器接口:输入 encrypted_value,返回明文 cookie 值(失败返回 null) */
export interface CookieDecryptor {
	decrypt(encryptedValue: Buffer): string | null;
}

// ─────────────────────────────────────────────
// macOS:Keychain + PBKDF2 + AES-128-CBC
// ─────────────────────────────────────────────

/**
 * 从 macOS Keychain 取浏览器的 Safe Storage key。
 * 首次调用会弹系统授权对话框。
 */
async function getKeychainKey(browser: BrowserDef): Promise<string> {
	try {
		const { stdout } = await execFileP("security", [
			"find-generic-password",
			"-w",
			"-s",
			browser.keychainService,
			"-a",
			browser.keychainAccount,
		]);
		const key = stdout.trim();
		if (key) return key;
		throw new Error(`Keychain 返回空 key(service=${browser.keychainService})`);
	} catch (e) {
		// 有些浏览器 account 名不同,退一步只按 service 查
		try {
			const { stdout } = await execFileP("security", [
				"find-generic-password",
				"-w",
				"-s",
				browser.keychainService,
			]);
			const key = stdout.trim();
			if (key) return key;
		} catch {
			/* fall through */
		}
		const msg = e instanceof Error ? e.message : String(e);
		throw new Error(
			`无法从 Keychain 取得 ${browser.label} 的 Safe Storage key:${msg}`
		);
	}
}

/**
 * 解密 macOS 的 encrypted_value。
 * - 前 3 字节是版本标记("v10"),跳过
 * - AES-128-CBC,IV = 16 个空格(0x20)
 * - 明文前 32 字节是 host_key 的 SHA-256(integrity check),需 strip
 */
function decryptDarwin(encryptedValue: Buffer, derivedKey: Buffer): string | null {
	if (encryptedValue.length === 0) return null;
	const prefix = encryptedValue.subarray(0, 3).toString("latin1");
	if (prefix !== "v10") {
		// 未加密(极少数)或不支持的 v20
		return null;
	}
	try {
		const iv = Buffer.alloc(16, 0x20);
		const ciphertext = encryptedValue.subarray(3);
		const decipher = crypto.createDecipheriv("aes-128-cbc", derivedKey, iv);
		decipher.setAutoPadding(true);
		const plaintext = Buffer.concat([
			decipher.update(ciphertext),
			decipher.final(),
		]);
		if (plaintext.length < 32) return plaintext.toString("utf8");
		return plaintext.subarray(32).toString("utf8");
	} catch {
		return null;
	}
}

async function createDarwinDecryptor(
	browser: BrowserDef
): Promise<CookieDecryptor> {
	const keychainKey = await getKeychainKey(browser);
	const derivedKey = crypto.pbkdf2Sync(keychainKey, "saltysalt", 1003, 16, "sha1");
	return {
		decrypt: (ev: Buffer) => decryptDarwin(ev, derivedKey),
	};
}

// ─────────────────────────────────────────────
// Windows:Local State (DPAPI) + AES-256-GCM (v10)
// ─────────────────────────────────────────────

/**
 * 读 Local State 里的 encrypted_key,用 DPAPI 解开得到 32 字节 AES key。
 * DPAPI 解密通过 PowerShell 调 System.Security.Cryptography.ProtectedData 实现,
 * 无需任何原生模块。
 */
async function getWindowsMasterKey(localStatePath: string): Promise<Buffer> {
	if (!fs.existsSync(localStatePath)) {
		throw new Error(`未找到 Local State 文件:${localStatePath}`);
	}
	const raw = fs.readFileSync(localStatePath, "utf8");
	let b64: string | undefined;
	try {
		const localState = JSON.parse(raw) as {
			os_crypt?: { encrypted_key?: string };
		};
		b64 = localState.os_crypt?.encrypted_key;
	} catch {
		throw new Error("Local State 解析失败(非合法 JSON)");
	}
	if (!b64) {
		throw new Error("Local State 中缺少 os_crypt.encrypted_key");
	}
	// encrypted_key 是 base64;解 base64 后前 5 字节是 "DPAPI" 前缀,去掉
	const encryptedKey = Buffer.from(b64, "base64");
	if (encryptedKey.subarray(0, 5).toString("latin1") !== "DPAPI") {
		throw new Error("encrypted_key 缺少 DPAPI 前缀,可能是 v20 app-bound(暂不支持)");
	}
	const dpapiBlob = encryptedKey.subarray(5);

	// 通过 PowerShell 调 ProtectedData.Unprotect 解 DPAPI blob
	const blobB64 = dpapiBlob.toString("base64");
	const ps = [
		"$ErrorActionPreference='Stop';",
		"Add-Type -AssemblyName System.Security;",
		`$blob=[Convert]::FromBase64String('${blobB64}');`,
		"$key=[System.Security.Cryptography.ProtectedData]::Unprotect($blob,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser);",
		"[Convert]::ToBase64String($key)",
	].join(" ");

	try {
		const { stdout } = await execFileP(
			"powershell.exe",
			["-NoProfile", "-NonInteractive", "-Command", ps],
			{ windowsHide: true, maxBuffer: 1024 * 1024 }
		);
		const key = Buffer.from(stdout.trim(), "base64");
		if (key.length !== 32) {
			throw new Error(`DPAPI 解出的 key 长度异常:${key.length}(期望 32)`);
		}
		return key;
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		throw new Error(`DPAPI 解密 master key 失败:${msg}`);
	}
}

/**
 * 解密 Windows 的 encrypted_value。
 * v10 格式:"v10"(3B) + nonce(12B) + ciphertext + tag(16B),AES-256-GCM。
 * 明文前 32 字节同样是 host hash,需 strip。
 * v20(app-bound)不支持,返回 null。
 */
function decryptWindows(encryptedValue: Buffer, masterKey: Buffer): string | null {
	if (encryptedValue.length < 3 + 12 + 16) return null;
	const prefix = encryptedValue.subarray(0, 3).toString("latin1");
	if (prefix !== "v10") {
		// v20 app-bound 或旧 DPAPI blob,均不支持
		return null;
	}
	try {
		const nonce = encryptedValue.subarray(3, 15);
		const tag = encryptedValue.subarray(encryptedValue.length - 16);
		const ciphertext = encryptedValue.subarray(15, encryptedValue.length - 16);
		const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey, nonce);
		decipher.setAuthTag(tag);
		const plaintext = Buffer.concat([
			decipher.update(ciphertext),
			decipher.final(),
		]);
		if (plaintext.length < 32) return plaintext.toString("utf8");
		return plaintext.subarray(32).toString("utf8");
	} catch {
		return null;
	}
}

async function createWindowsDecryptor(
	localStatePath: string
): Promise<CookieDecryptor> {
	const masterKey = await getWindowsMasterKey(localStatePath);
	return {
		decrypt: (ev: Buffer) => decryptWindows(ev, masterKey),
	};
}

// ─────────────────────────────────────────────
// 平台分派
// ─────────────────────────────────────────────

/**
 * 按当前平台创建解密器。
 * @param browser 浏览器定义(macOS 用其 keychain 信息)
 * @param localStatePath Windows 的 Local State 路径(macOS 忽略)
 */
export async function createDecryptor(
	browser: BrowserDef,
	localStatePath?: string
): Promise<CookieDecryptor> {
	if (process.platform === "darwin") {
		return createDarwinDecryptor(browser);
	}
	if (process.platform === "win32") {
		if (!localStatePath) {
			throw new Error("Windows 需要提供 Local State 路径");
		}
		return createWindowsDecryptor(localStatePath);
	}
	throw new Error(
		`暂不支持的平台:${process.platform}(目前仅 macOS 与 Windows)`
	);
}
