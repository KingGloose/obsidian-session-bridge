import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { BrowserId, cookieDbCandidates } from "./browsers";
import { readTable, SqliteRow } from "./sqliteReader";

/** 从 cookies 表读出的、注入需要的字段 */
export interface RawCookieRow {
	host_key: string;
	name: string;
	path: string;
	is_secure: number;
	is_httponly: number;
	samesite: number; // -1 unspecified, 0 none, 1 lax, 2 strict
	expires_utc: number; // Chromium epoch: microseconds since 1601-01-01
	has_expires: number;
	is_persistent: number;
	source_scheme: number; // 1 http, 2 https
	source_port: number;
	encrypted_value: Buffer;
}

/**
 * cookies 表列顺序(与 Chromium CREATE TABLE 一致)。
 * 用固定下标读,避免依赖 sqlite_master 里的列名解析。
 * schema:
 * 0 creation_utc, 1 host_key, 2 top_frame_site_key, 3 name, 4 value,
 * 5 encrypted_value, 6 path, 7 expires_utc, 8 is_secure, 9 is_httponly,
 * 10 last_access_utc, 11 has_expires, 12 is_persistent, 13 priority,
 * 14 samesite, 15 source_scheme, 16 source_port, 17 last_update_utc,
 * 18 source_type, 19 has_cross_site_ancestor
 */
const COL = {
	host_key: 1,
	name: 3,
	encrypted_value: 5,
	path: 6,
	expires_utc: 7,
	is_secure: 8,
	is_httponly: 9,
	has_expires: 11,
	is_persistent: 12,
	samesite: 14,
	source_scheme: 15,
	source_port: 16,
};

function num(v: unknown): number {
	if (typeof v === "number") return v;
	if (typeof v === "bigint") return Number(v);
	return 0;
}

function str(v: unknown): string {
	return typeof v === "string" ? v : "";
}

function buf(v: unknown): Buffer {
	return Buffer.isBuffer(v) ? v : Buffer.alloc(0);
}

/** 找到第一个存在的 cookie 库文件 */
export function resolveCookieDb(id: BrowserId, profile: string): string | null {
	for (const p of cookieDbCandidates(id, profile)) {
		if (fs.existsSync(p)) return p;
	}
	return null;
}

/**
 * 读取 cookie 库。
 * 浏览器运行时会锁库,所以先 cp 到临时文件再用纯 JS reader 解析(跨平台,零依赖)。
 */
export function readCookies(dbPath: string): RawCookieRow[] {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bcs-"));
	const tmpDb = path.join(tmpDir, "Cookies");
	try {
		fs.copyFileSync(dbPath, tmpDb);
		// WAL 里可能有未 checkpoint 的新数据。简单起见只读主库;
		// 绝大多数登录态 cookie 是持久的、已落主库。如需更强一致性可在此合并 WAL。

		const rows: SqliteRow[] = readTable(tmpDb, "cookies");
		const out: RawCookieRow[] = [];
		for (const r of rows) {
			out.push({
				host_key: str(r[COL.host_key]),
				name: str(r[COL.name]),
				path: str(r[COL.path]),
				is_secure: num(r[COL.is_secure]),
				is_httponly: num(r[COL.is_httponly]),
				samesite: num(r[COL.samesite]),
				expires_utc: num(r[COL.expires_utc]),
				has_expires: num(r[COL.has_expires]),
				is_persistent: num(r[COL.is_persistent]),
				source_scheme: num(r[COL.source_scheme]),
				source_port: num(r[COL.source_port]),
				encrypted_value: buf(r[COL.encrypted_value]),
			});
		}
		return out;
	} finally {
		try {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		} catch {
			/* ignore */
		}
	}
}
