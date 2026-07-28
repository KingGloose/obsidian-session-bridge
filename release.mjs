/**
 * 一键发版脚本。
 *
 * 用法:
 *   npm run release -- <version> ["commit message"]
 * 例:
 *   npm run release -- 0.2.0
 *   npm run release -- 0.2.0 "feat: add Brave support"
 *
 * 做的事(按顺序):
 *   1. 校验版本号格式(x.y.z)
 *   2. 写入 manifest.json / versions.json(复用官方 version-bump 逻辑)
 *   3. 更新 package.json 的 version
 *   4. git add -A && commit
 *   5. 打 tag(tag 名 = 版本号,不带 v 前缀,符合 Obsidian 规范)
 *   6. push 分支 + push tag
 *
 * push tag 会触发 .github/workflows/release.yml:
 *   自动 build 并在 GitHub 上创建 release(草稿),附带 main.js / manifest.json / styles.css,
 *   其他用户即可从 release 下载安装。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

function run(cmd, args) {
	execFileSync(cmd, args, { stdio: "inherit" });
}
function capture(cmd, args) {
	return execFileSync(cmd, args).toString().trim();
}
function fail(msg) {
	console.error(`\n✗ ${msg}\n`);
	process.exit(1);
}

const version = process.argv[2];
const commitMsg = process.argv[3] || `release: ${version}`;

if (!version) {
	fail('缺少版本号。用法:npm run release -- <version> ["commit message"]');
}
if (!/^\d+\.\d+\.\d+$/.test(version)) {
	fail(`版本号格式应为 x.y.z(不带 v 前缀),收到:${version}`);
}

// 必须在 git 仓库、且有 origin
try {
	capture("git", ["rev-parse", "--is-inside-work-tree"]);
} catch {
	fail("当前目录不是 git 仓库。");
}
let hasOrigin = true;
try {
	capture("git", ["remote", "get-url", "origin"]);
} catch {
	hasOrigin = false;
}

// tag 不能已存在
const tags = capture("git", ["tag", "--list"]).split("\n");
if (tags.includes(version)) {
	fail(`tag ${version} 已存在。请换一个版本号,或先删除旧 tag。`);
}

console.log(`\n▶ 发版 ${version}\n`);

// 1. manifest.json
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const { minAppVersion } = manifest;
manifest.version = version;
writeFileSync("manifest.json", JSON.stringify(manifest, null, "\t") + "\n");
console.log(`  ✓ manifest.json → ${version}`);

// 2. versions.json
const versions = JSON.parse(readFileSync("versions.json", "utf8"));
if (!(version in versions)) {
	versions[version] = minAppVersion;
	writeFileSync("versions.json", JSON.stringify(versions, null, "\t") + "\n");
}
console.log(`  ✓ versions.json (minAppVersion=${minAppVersion})`);

// 3. package.json
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
pkg.version = version;
writeFileSync("package.json", JSON.stringify(pkg, null, "\t") + "\n");
console.log(`  ✓ package.json → ${version}`);

// 4. commit
run("git", ["add", "-A"]);
run("git", ["commit", "-m", commitMsg]);
console.log(`  ✓ commit: ${commitMsg}`);

// 5. tag
run("git", ["tag", version]);
console.log(`  ✓ tag: ${version}`);

// 6. push
if (hasOrigin) {
	const branch = capture("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
	run("git", ["push", "origin", branch]);
	run("git", ["push", "origin", version]);
	console.log(`  ✓ 已推送分支 ${branch} 与 tag ${version} 到 origin`);
	console.log(
		`\n✅ 完成。GitHub Action 将自动构建并创建 release(草稿),稍后到仓库 Releases 页确认并发布。`
	);
} else {
	console.log(
		`\n⚠ 未配置 origin remote。已在本地完成 commit 和 tag,请手动:\n  git remote add origin <url>\n  git push -u origin <branch>\n  git push origin ${version}`
	);
}
