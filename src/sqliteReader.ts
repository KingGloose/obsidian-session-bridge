/**
 * 极简 SQLite 只读表扫描器,零依赖(纯 JS)。
 *
 * 只实现读取一个表全部行所需的最小子集:
 *  - 解析文件头(page size)
 *  - 遍历 sqlite_master 找到目标表的 root page
 *  - 遍历表 B-tree(interior + leaf table pages)
 *  - 解析 record format(varint / serial types)
 *  - 处理 overflow page
 *
 * 不支持索引、WAL、加密。Chromium 的 Cookies 库是标准未加密 SQLite,足够用。
 * 读取前调用方应先把库 cp 到临时文件(避免读到被浏览器锁定/写一半的库)。
 */
import * as fs from "fs";

export type SqliteValue = number | bigint | string | Buffer | null;
export type SqliteRow = SqliteValue[];

interface Header {
	pageSize: number;
	usableSize: number;
}

function readHeader(buf: Buffer): Header {
	if (buf.length < 100 || buf.toString("latin1", 0, 16) !== "SQLite format 3\0") {
		throw new Error("不是合法的 SQLite 文件");
	}
	let pageSize = buf.readUInt16BE(16);
	// page size 为 1 表示 65536
	if (pageSize === 1) pageSize = 65536;
	const reserved = buf.readUInt8(20);
	return { pageSize, usableSize: pageSize - reserved };
}

/** 读一个 varint(1~9 字节大端 base-128),返回 [值, 消耗字节数] */
function readVarint(buf: Buffer, offset: number): [bigint, number] {
	let result = 0n;
	let i = 0;
	for (; i < 8; i++) {
		const byte = buf[offset + i] ?? 0;
		result = (result << 7n) | BigInt(byte & 0x7f);
		if ((byte & 0x80) === 0) {
			return [result, i + 1];
		}
	}
	// 第 9 字节用满 8 位
	const byte = buf[offset + 8] ?? 0;
	result = (result << 8n) | BigInt(byte);
	return [result, 9];
}

function pageOffset(pageNum: number, pageSize: number): number {
	return (pageNum - 1) * pageSize;
}

/** 解析一条 record payload(可能已拼接 overflow)成一行值 */
function parseRecord(payload: Buffer): SqliteRow {
	const [headerLen, hlBytes] = readVarint(payload, 0);
	const headerLength = Number(headerLen);
	const serialTypes: bigint[] = [];
	let p = hlBytes;
	while (p < headerLength) {
		const [st, n] = readVarint(payload, p);
		serialTypes.push(st);
		p += n;
	}

	const row: SqliteRow = [];
	let body = headerLength;
	for (const stBig of serialTypes) {
		const st = Number(stBig);
		if (st === 0) {
			row.push(null);
		} else if (st === 1) {
			row.push(payload.readInt8(body));
			body += 1;
		} else if (st === 2) {
			row.push(payload.readInt16BE(body));
			body += 2;
		} else if (st === 3) {
			const v =
				((payload[body] ?? 0) << 16) |
				((payload[body + 1] ?? 0) << 8) |
				(payload[body + 2] ?? 0);
			// 处理符号位(24-bit)
			row.push(v & 0x800000 ? v - 0x1000000 : v);
			body += 3;
		} else if (st === 4) {
			row.push(payload.readInt32BE(body));
			body += 4;
		} else if (st === 5) {
			// 48-bit signed
			const hi = payload.readUInt16BE(body);
			const lo = payload.readUInt32BE(body + 2);
			let v = BigInt(hi) * 0x100000000n + BigInt(lo);
			if (hi & 0x8000) v -= 0x1000000000000n;
			row.push(v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : v);
			body += 6;
		} else if (st === 6) {
			const v = payload.readBigInt64BE(body);
			row.push(v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : v);
			body += 8;
		} else if (st === 7) {
			row.push(payload.readDoubleBE(body));
			body += 8;
		} else if (st === 8) {
			row.push(0);
		} else if (st === 9) {
			row.push(1);
		} else if (st >= 12 && st % 2 === 0) {
			const len = (st - 12) / 2;
			row.push(Buffer.from(payload.subarray(body, body + len)));
			body += len;
		} else if (st >= 13 && st % 2 === 1) {
			const len = (st - 13) / 2;
			row.push(payload.toString("utf8", body, body + len));
			body += len;
		} else {
			// st 10/11 保留,视为 null
			row.push(null);
		}
	}
	return row;
}

/**
 * 收集完整 payload:leaf cell 的 payload 可能溢出到 overflow page 链。
 * payloadLen = 完整 payload 字节数;inline = 页内那段;firstOverflow = 首个溢出页号(0=无)。
 */
function collectPayload(
	fd: number,
	buf: Buffer | null,
	inline: Buffer,
	payloadLen: number,
	firstOverflow: number,
	pageSize: number,
	usableSize: number
): Buffer {
	if (inline.length >= payloadLen || firstOverflow === 0) {
		return inline.subarray(0, payloadLen);
	}
	const parts: Buffer[] = [inline];
	let collected = inline.length;
	let nextPage = firstOverflow;
	const overflowUsable = usableSize - 4; // 每个 overflow page 前 4 字节是下一页指针
	while (nextPage !== 0 && collected < payloadLen) {
		const page = readPage(fd, buf, nextPage, pageSize);
		nextPage = page.readUInt32BE(0);
		const take = Math.min(overflowUsable, payloadLen - collected);
		parts.push(page.subarray(4, 4 + take));
		collected += take;
	}
	return Buffer.concat(parts).subarray(0, payloadLen);
}

function readPage(
	fd: number,
	whole: Buffer | null,
	pageNum: number,
	pageSize: number
): Buffer {
	if (whole) {
		const off = pageOffset(pageNum, pageSize);
		return whole.subarray(off, off + pageSize);
	}
	const out = Buffer.alloc(pageSize);
	fs.readSync(fd, out, 0, pageSize, pageOffset(pageNum, pageSize));
	return out;
}

/** 递归遍历 table B-tree,把每个 leaf cell 的 payload 交给回调 */
function walkTable(
	fd: number,
	whole: Buffer | null,
	pageNum: number,
	pageSize: number,
	usableSize: number,
	onRecord: (payload: Buffer) => void
): void {
	const page = readPage(fd, whole, pageNum, pageSize);
	// page 1 前 100 字节是文件头,btree header 从 100 开始
	const headerStart = pageNum === 1 ? 100 : 0;
	const type = page[headerStart];
	const cellCount = page.readUInt16BE(headerStart + 3);
	const isInterior = type === 0x05;
	const isLeaf = type === 0x0d;
	if (!isInterior && !isLeaf) {
		// 不是 table 页(可能是空页或索引页),跳过
		return;
	}
	const cellPtrStart = headerStart + (isInterior ? 12 : 8);

	if (isInterior) {
		for (let i = 0; i < cellCount; i++) {
			const ptr = page.readUInt16BE(cellPtrStart + i * 2);
			const leftChild = page.readUInt32BE(ptr);
			walkTable(fd, whole, leftChild, pageSize, usableSize, onRecord);
		}
		const rightMost = page.readUInt32BE(headerStart + 8);
		walkTable(fd, whole, rightMost, pageSize, usableSize, onRecord);
		return;
	}

	// leaf table page
	for (let i = 0; i < cellCount; i++) {
		const ptr = page.readUInt16BE(cellPtrStart + i * 2);
		let c = ptr;
		const [payloadLenBig, n1] = readVarint(page, c);
		c += n1;
		const payloadLen = Number(payloadLenBig);
		const [, n2] = readVarint(page, c); // rowid,不需要
		c += n2;

		// 计算页内可存的 payload 上限(是否溢出)
		const X = usableSize - 35;
		let inlineLen: number;
		let firstOverflow = 0;
		if (payloadLen <= X) {
			inlineLen = payloadLen;
		} else {
			const M = Math.floor(((usableSize - 12) * 32) / 255) - 23;
			const K = M + ((payloadLen - M) % (usableSize - 4));
			inlineLen = K <= X ? K : M;
			firstOverflow = page.readUInt32BE(c + inlineLen);
		}
		const inline = page.subarray(c, c + inlineLen);
		const payload = collectPayload(
			fd,
			whole,
			inline,
			payloadLen,
			firstOverflow,
			pageSize,
			usableSize
		);
		onRecord(payload);
	}
}

/** 找到 sqlite_master 里指定表的 root page 号与列定义(列名顺序) */
function findTableRoot(
	fd: number,
	whole: Buffer | null,
	pageSize: number,
	usableSize: number,
	tableName: string
): number {
	let root = 0;
	walkTable(fd, whole, 1, pageSize, usableSize, (payload) => {
		if (root) return;
		const row = parseRecord(payload);
		// sqlite_master: type, name, tbl_name, rootpage, sql
		if (row[0] === "table" && row[1] === tableName) {
			root = Number(row[3]);
		}
	});
	if (!root) throw new Error(`未找到表 ${tableName}`);
	return root;
}

/**
 * 读取整个表,返回所有行(按 CREATE TABLE 的列顺序)。
 * @param dbPath 已 cp 到本地的 SQLite 文件路径
 * @param tableName 表名
 */
export function readTable(dbPath: string, tableName: string): SqliteRow[] {
	const fd = fs.openSync(dbPath, "r");
	try {
		const size = fs.fstatSync(fd).size;
		// 小库(< 64MB)整体读入内存,避免大量 pread
		let whole: Buffer | null = null;
		if (size <= 64 * 1024 * 1024) {
			whole = Buffer.alloc(size);
			fs.readSync(fd, whole, 0, size, 0);
		}
		const header = readHeader(whole ?? readFirst100(fd));
		const root = findTableRoot(fd, whole, header.pageSize, header.usableSize, tableName);
		const rows: SqliteRow[] = [];
		walkTable(fd, whole, root, header.pageSize, header.usableSize, (payload) => {
			rows.push(parseRecord(payload));
		});
		return rows;
	} finally {
		fs.closeSync(fd);
	}
}

function readFirst100(fd: number): Buffer {
	const b = Buffer.alloc(100);
	fs.readSync(fd, b, 0, 100, 0);
	return b;
}
