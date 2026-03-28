/**
 * scripts/interact-achievement.ts
 * Interactive CLI — DolphintutorAchievement contract
 *
 * Cách chạy:
 *   npx hardhat run scripts/interact-achievement.ts --network cronosTestnet
 *   
 */

import { network } from "hardhat";
import inquirer from "inquirer";

// ─── ABI (JSON format — tránh lỗi decode) ─────────────────────────────────────
// Bao gồm cả hàm của contract cũ lẫn mới

const ABI = [
  // ── Admin ──
  { name: "owner",               type: "function", stateMutability: "view",       inputs: [],                                     outputs: [{ type: "address" }] },
  { name: "authorizedIssuer",    type: "function", stateMutability: "view",       inputs: [],                                     outputs: [{ type: "address" }] },
  { name: "setAuthorizedIssuer", type: "function", stateMutability: "nonpayable", inputs: [{ name: "_issuer", type: "address" }],  outputs: [] },

  // ── Counters ──
  { name: "totalSupply",   type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "grindCount",    type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "unbrokenCount", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "voyageCount",   type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },

  // ── Mint ──
  {
    name: "issueGrind", type: "function", stateMutability: "nonpayable",
    inputs: [
      { name: "learner",      type: "address" },
      { name: "learnerName",  type: "string"  },
      { name: "learnerEmail", type: "string"  },
      { name: "periodType",   type: "uint8"   },
      { name: "periodLabel",  type: "string"  },
      { name: "studyHours",   type: "uint256" },
      { name: "rank",         type: "uint256" },
    ],
    outputs: [{ name: "tokenId", type: "uint256" }],
  },
  {
    name: "issueUnbroken", type: "function", stateMutability: "nonpayable",
    inputs: [
      { name: "learner",       type: "address" },
      { name: "learnerName",   type: "string"  },
      { name: "learnerEmail",  type: "string"  },
      { name: "startDate",     type: "uint256" },
      { name: "endDate",       type: "uint256" },
      { name: "streakDays",    type: "uint256" },
    ],
    outputs: [{ name: "tokenId", type: "uint256" }],
  },
  {
    name: "issueVoyage", type: "function", stateMutability: "nonpayable",
    inputs: [
      { name: "learner",       type: "address" },
      { name: "learnerName",   type: "string"  },
      { name: "learnerEmail",  type: "string"  },
      { name: "courseName",    type: "string"  },
      { name: "completedAt",   type: "uint256" },
    ],
    outputs: [{ name: "tokenId", type: "uint256" }],
  },

  // ── Flat view getters (contract mới) ──
  {
    name: "getAchievementBase", type: "function", stateMutability: "view",
    inputs:  [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "learner",      type: "address" },
      { name: "learnerName",  type: "string"  },
      { name: "learnerEmail", type: "string"  },
      { name: "certType",     type: "uint8"   },
      { name: "certId",       type: "string"  },
      { name: "issuedAt",     type: "uint256" },
    ],
  },
  {
    name: "getGrindData", type: "function", stateMutability: "view",
    inputs:  [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "periodType",  type: "uint8"   },
      { name: "periodLabel", type: "string"  },
      { name: "studyHours",  type: "uint256" },
      { name: "rank",        type: "uint256" },
    ],
  },
  {
    name: "getUnbrokenData", type: "function", stateMutability: "view",
    inputs:  [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "startDate",  type: "uint256" },
      { name: "endDate",    type: "uint256" },
      { name: "streakDays", type: "uint256" },
    ],
  },
  {
    name: "getVoyageData", type: "function", stateMutability: "view",
    inputs:  [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "courseName",  type: "string"  },
      { name: "completedAt", type: "uint256" },
    ],
  },

  // ── View chung ──
  {
    name: "getLearnerAchievements", type: "function", stateMutability: "view",
    inputs:  [{ name: "learner", type: "address" }],
    outputs: [{ type: "uint256[]" }],
  },
  {
    name: "tokenURI", type: "function", stateMutability: "view",
    inputs:  [{ name: "tokenId", type: "uint256" }],
    outputs: [{ type: "string" }],
  },
  {
    name: "transferFrom", type: "function", stateMutability: "pure",
    inputs: [
      { name: "from",    type: "address" },
      { name: "to",      type: "address" },
      { name: "tokenId", type: "uint256" },
    ],
    outputs: [],
  },

  // ── Events ──
  {
    name: "AchievementIssued", type: "event",
    inputs: [
      { name: "tokenId",     type: "uint256", indexed: true  },
      { name: "learner",     type: "address", indexed: true  },
      { name: "certType",    type: "uint8",   indexed: false },
      { name: "certId",      type: "string",  indexed: false },
      { name: "learnerName", type: "string",  indexed: false },
    ],
  },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const CONTRACT_ADDRESS = "____"

const CERT_TYPES   = ["🔥 THE GRIND", "⚡ UNBROKEN", "🌊 VOYAGE COMPLETE"];
const PERIOD_NAMES = ["Ngày", "Tuần", "Tháng", "Custom"];

const PERIOD_OPTIONS = [
  { name: "📅 DAILY   — Ngày",       value: 0 },
  { name: "📅 WEEKLY  — Tuần",       value: 1 },
  { name: "🗓️  MONTHLY — Tháng",     value: 2 },
  { name: "✏️  CUSTOM  — Tùy chỉnh", value: 3 },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function _extractRevert(e: any): string {
  // Thử lấy revert reason chi tiết nhất có thể
  if (e?.reason)                   return `revert: ${e.reason}`;
  if (e?.data?.message)            return `revert: ${e.data.message}`;
  if (e?.error?.message)           return e.error.message;
  if (e?.message?.includes("revert")) return e.message;
  return e?.message ?? "unknown error";
}

function tsToDate(ts: bigint | number | string): string {
  const n = Number(ts);
  if (!n) return "N/A";
  return new Date(n * 1000).toLocaleDateString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}

function dateToTs(dateStr: string): bigint {
  let d: Date;
  if (dateStr.includes("/")) {
    const parts = dateStr.split("/");
    // Hỗ trợ cả DD/MM/YYYY và tháng dạng "Tháng 03/2026"
    if (parts.length === 2) {
      // format MM/YYYY → lấy ngày 1
      d = new Date(`${parts[1]}-${parts[0].padStart(2, "0")}-01`);
    } else {
      const [day, month, year] = parts;
      d = new Date(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
    }
  } else {
    d = new Date(dateStr);
  }
  if (isNaN(d.getTime())) throw new Error(`Ngày không hợp lệ: "${dateStr}"`);
  return BigInt(Math.floor(d.getTime() / 1000));
}

function defaultPeriodLabel(t: number): string {
  const now  = new Date();
  const week = Math.ceil(now.getDate() / 7);
  if (t === 0) return `${now.getDate().toString().padStart(2,"0")}/${(now.getMonth()+1).toString().padStart(2,"0")}/${now.getFullYear()}`;
  if (t === 1) return `Tuần ${week}/${now.getFullYear()}`;
  if (t === 2) return `Tháng ${(now.getMonth()+1).toString().padStart(2,"0")}/${now.getFullYear()}`;
  return "";
}

function printBox(lines: string[]) {
  const visLen = (s: string) => s.replace(/\x1B\[[0-9;]*m/g, "").length;
  const width  = Math.max(...lines.map(visLen)) + 4;
  console.log(`\n┌${"─".repeat(width)}┐`);
  for (const l of lines)
    console.log(`│  ${l}${" ".repeat(Math.max(0, width - 2 - visLen(l)))}  │`);
  console.log(`└${"─".repeat(width)}┘`);
}

function sep() { console.log("\n" + "═".repeat(60)); }

// ─── Probe: kiểm tra contract có phải version mới không ──────────────────────

async function probeContractVersion(contract: any): Promise<"new" | "old" | "unknown"> {
  try {
    await contract.grindCount();
    return "new";
  } catch {
    try {
      await contract.totalSupply();
      return "old";
    } catch {
      return "unknown";
    }
  }
}

// ─── Action: Thông tin contract ───────────────────────────────────────────────

async function actionContractInfo(contract: any, signerAddress: string) {
  console.log("\n⏳ Đang tải thông tin...\n");

  const safe = async (fn: () => Promise<any>, fallback = "N/A") => {
    try { return String(await fn()); } catch { return fallback; }
  };

  const version  = await probeContractVersion(contract);
  const owner    = await safe(() => contract.owner());
  const issuer   = await safe(() => contract.authorizedIssuer());
  const total    = await safe(() => contract.totalSupply());
  const grind    = version === "new" ? await safe(() => contract.grindCount())    : "—";
  const unbroken = version === "new" ? await safe(() => contract.unbrokenCount()) : "—";
  const voyage   = version === "new" ? await safe(() => contract.voyageCount())   : "—";

  const isAuthorized =
    owner !== "N/A" && (
      signerAddress.toLowerCase() === issuer.toLowerCase() ||
      signerAddress.toLowerCase() === owner.toLowerCase()
    );

  printBox([
    `🐬  Dolphintutor Achievement Contract`,
    ``,
    `Address           : ${CONTRACT_ADDRESS}`,
    `Signer (bạn)      : ${signerAddress}`,
    `Owner             : ${owner}`,
    `Authorized Issuer : ${issuer}`,
    `Contract version  : ${version === "new" ? "✅ Mới (có flat getters)" : version === "old" ? "⚠️  Cũ (cần redeploy)" : "❌ Không kết nối được"}`,
    ``,
    `Total minted      : ${total}`,
    `  🔥 The Grind    : ${grind}`,
    `  ⚡ Unbroken     : ${unbroken}`,
    `  🌊 Voyage       : ${voyage}`,
    ``,
    `Quyền cấp         : ${isAuthorized ? "✅ Có (signer = issuer/owner)" : "❌ KHÔNG — cần set issuer"}`,
  ]);

  if (version === "old") {
    console.log("\n💡 Tip: Contract đang dùng version cũ.");
    console.log("   Redeploy với contract mới (có flat getters) rồi cập nhật .env:");
    console.log("   ACHIEVEMENT_CONTRACT_ADDRESS=<địa chỉ mới>");
  }

  if (!isAuthorized) {
    console.log("\n💡 Để fix lỗi 'execution reverted' khi cấp:");
    console.log("   1. Dùng menu ⚙️  Set Authorized Issuer");
    console.log(`   2. Nhập địa chỉ signer: ${signerAddress}`);
  }
}

// ─── Action: THE GRIND ────────────────────────────────────────────────────────

async function actionIssueGrind(contract: any) {
  console.log("\n🔥  CẤP CHỨNG NHẬN — THE GRIND\n");

  const { learner } = await inquirer.prompt([{
    type: "input", name: "learner",
    message: "Địa chỉ học viên:",
    validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
  }]);

  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input", name: "learnerName",
      message: "Tên học viên:",
      validate: (v: string) => v.trim().length > 0 || "Không được để trống",
    },
    {
      type: "input", name: "learnerEmail",
      message: "Email học viên:",
      validate: (v: string) => v.includes("@") || "Email không hợp lệ",
    },
  ]);

  const { periodType } = await inquirer.prompt([{
    type: "select", name: "periodType",
    message: "Chọn loại thời gian:",
    choices: PERIOD_OPTIONS,
  }]);

  const { periodLabel } = await inquirer.prompt([{
    type: "input", name: "periodLabel",
    message: "Nhãn kỳ:",
    default: defaultPeriodLabel(periodType),
    validate: (v: string) => v.trim().length > 0 || "Không được để trống",
  }]);

  const { studyHours } = await inquirer.prompt([{
    type: "input", name: "studyHours",
    message: "Số giờ học đạt được:",
    validate: (v: string) => (Number(v) > 0 && !isNaN(Number(v))) || "Phải > 0",
  }]);

  const { hasRank } = await inquirer.prompt([{
    type: "select", name: "hasRank",
    message: "Có xếp hạng không?",
    choices: [
      { name: "✅ Có — nhập hạng", value: true  },
      { name: "❌ Không",          value: false },
    ],
  }]);

  let rank = 0;
  if (hasRank) {
    const r = await inquirer.prompt([{
      type: "input", name: "rank",
      message: "Hạng (1 = Top 1, 2 = Top 2 ...):",
      validate: (v: string) => (Number(v) >= 1 && !isNaN(Number(v))) || "Phải >= 1",
    }]);
    rank = Number(r.rank);
  }

  printBox([
    `Loại     : 🔥 THE GRIND`,
    `Học viên : ${learner}`,
    `Kỳ       : ${periodLabel}  (${PERIOD_NAMES[periodType]})`,
    `Giờ học  : ${studyHours}h`,
    `Hạng     : ${rank > 0 ? `#${rank}` : "Không"}`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm", name: "ok",
    message: "Xác nhận cấp?", default: true,
  }]);
  if (!ok) { console.log("❌ Đã hủy."); return; }

  await _sendTx(
    () => contract.issueGrind(learner, learnerName, learnerEmail, periodType, periodLabel, BigInt(studyHours), BigInt(rank)),
    contract
  );
}

// ─── Action: UNBROKEN ─────────────────────────────────────────────────────────

async function actionIssueUnbroken(contract: any) {
  console.log("\n⚡  CẤP CHỨNG NHẬN — UNBROKEN\n");

  const { learner } = await inquirer.prompt([{
    type: "input", name: "learner",
    message: "Địa chỉ học viên:",
    validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
  }]);

  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input", name: "learnerName",
      message: "Tên học viên:",
      validate: (v: string) => v.trim().length > 0 || "Không được để trống",
    },
    {
      type: "input", name: "learnerEmail",
      message: "Email học viên:",
      validate: (v: string) => v.includes("@") || "Email không hợp lệ",
    },
  ]);

  const { startStr } = await inquirer.prompt([{
    type: "input", name: "startStr",
    message: "Ngày bắt đầu (DD/MM/YYYY):",
    validate: (v: string) => { try { dateToTs(v); return true; } catch { return "Định dạng: DD/MM/YYYY"; } },
  }]);

  const { endStr } = await inquirer.prompt([{
    type: "input", name: "endStr",
    message: "Ngày kết thúc (DD/MM/YYYY):",
    validate: (v: string) => {
      try {
        const ts = dateToTs(v);
        if (ts < dateToTs(startStr)) return "Phải >= ngày bắt đầu";
        return true;
      } catch { return "Định dạng: DD/MM/YYYY"; }
    },
  }]);

  const startTs  = dateToTs(startStr);
  const endTs    = dateToTs(endStr);
  const autoDays = Number((endTs - startTs) / 86400n) + 1;

  const { streakDays } = await inquirer.prompt([{
    type: "input", name: "streakDays",
    message: `Số ngày chuỗi (tự tính: ${autoDays}):`,
    default: String(autoDays),
    validate: (v: string) => (Number(v) > 0 && !isNaN(Number(v))) || "Phải > 0",
  }]);

  printBox([
    `Loại     : ⚡ UNBROKEN`,
    `Học viên : ${learnerName}`,
    `Email    : ${learnerEmail}`,
    `Địa chỉ  : ${learner}`,
    `Bắt đầu  : ${startStr}`,
    `Kết thúc : ${endStr}`,
    `Số ngày  : ${streakDays} ngày`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm", name: "ok",
    message: "Xác nhận cấp?", default: true,
  }]);
  if (!ok) { console.log("❌ Đã hủy."); return; }

  await _sendTx(
    () => contract.issueUnbroken(learner, learnerName, learnerEmail, startTs, endTs, BigInt(streakDays)),
    contract
  );
}

// ─── Action: VOYAGE COMPLETE ──────────────────────────────────────────────────

async function actionIssueVoyage(contract: any) {
  console.log("\n🌊  CẤP CHỨNG NHẬN — VOYAGE COMPLETE\n");

  const { learner } = await inquirer.prompt([{
    type: "input", name: "learner",
    message: "Địa chỉ học viên:",
    validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
  }]);

  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input", name: "learnerName",
      message: "Tên học viên:",
      validate: (v: string) => v.trim().length > 0 || "Không được để trống",
    },
    {
      type: "input", name: "learnerEmail",
      message: "Email học viên:",
      validate: (v: string) => v.includes("@") || "Email không hợp lệ",
    },
  ]);

  const { courseName } = await inquirer.prompt([{
    type: "input", name: "courseName",
    message: "Tên khoá học:",
    validate: (v: string) => v.trim().length > 0 || "Không được để trống",
  }]);

  const { completedStr } = await inquirer.prompt([{
    type: "input", name: "completedStr",
    message: "Ngày hoàn thành DD/MM/YYYY (Enter = hôm nay):",
    default: "",
  }]);

  let completedAt = 0n;
  if (completedStr.trim()) {
    try { completedAt = dateToTs(completedStr); }
    catch { console.log("⚠️  Ngày không hợp lệ — dùng block.timestamp."); }
  }

  printBox([
    `Loại        : 🌊 VOYAGE COMPLETE`,
    `Học viên    : ${learnerName}`,
    `Email       : ${learnerEmail}`,
    `Địa chỉ     : ${learner}`,
    `Khoá học    : ${courseName}`,
    `Hoàn thành  : ${completedAt > 0n ? completedStr : "Hôm nay (block.timestamp)"}`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm", name: "ok",
    message: "Xác nhận cấp?", default: true,
  }]);
  if (!ok) { console.log("❌ Đã hủy."); return; }

  await _sendTx(
    () => contract.issueVoyage(learner, learnerName, learnerEmail, courseName, completedAt),
    contract
  );
}

// ─── Action: Xem thành tích học viên ─────────────────────────────────────────

async function actionGetLearnerAchievements(contract: any) {
  const { learner } = await inquirer.prompt([{
    type: "input", name: "learner",
    message: "Địa chỉ học viên:",
    validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
  }]);

  console.log("\n⏳ Đang tải...");

  const version  = await probeContractVersion(contract);
  const tokenIds: bigint[] = await contract.getLearnerAchievements(learner);

  if (tokenIds.length === 0) {
    console.log("\n📭 Học viên chưa có chứng nhận nào."); return;
  }

  console.log(`\n🐬 ${tokenIds.length} chứng nhận:\n`);

  for (const tokenId of tokenIds) {
    if (version === "new") {
      // Dùng flat getters
      const [, learnerName, learnerEmail, certType, certId, issuedAt] = await contract.getAchievementBase(tokenId);
      const typeIdx = Number(certType);
      console.log(`  ┌─ Token #${tokenId}  ${CERT_TYPES[typeIdx]}`);
      console.log(`  │  Cert ID   : ${certId}`);
      console.log(`  │  Học viên  : ${learnerName}`);
      console.log(`  │  Email     : ${learnerEmail}`);
      console.log(`  │  Issued    : ${tsToDate(issuedAt)}`);

      if (typeIdx === 0) {
        const [periodType, periodLabel, studyHours, rank] = await contract.getGrindData(tokenId);
        console.log(`  │  Kỳ        : ${periodLabel}  (${PERIOD_NAMES[Number(periodType)]})`);
        console.log(`  │  Giờ học   : ${studyHours}h`);
        if (Number(rank) > 0) console.log(`  │  Xếp hạng  : #${rank}`);
      } else if (typeIdx === 1) {
        const [startDate, endDate, streakDays] = await contract.getUnbrokenData(tokenId);
        console.log(`  │  Chuỗi     : ${streakDays} ngày`);
        console.log(`  │  Từ        : ${tsToDate(startDate)}`);
        console.log(`  │  Đến       : ${tsToDate(endDate)}`);
      } else {
        const [courseName, completedAt] = await contract.getVoyageData(tokenId);
        console.log(`  │  Khoá học  : ${courseName}`);
        console.log(`  │  Hoàn thành: ${tsToDate(completedAt)}`);
      }
    } else {
      // Contract cũ — chỉ show tokenURI
      console.log(`  ┌─ Token #${tokenId}`);
      console.log(`  │  (Contract cũ — dùng "Xem metadata" để xem chi tiết)`);
    }
    console.log("  └─\n");
  }
}

// ─── Action: Xem Token URI ────────────────────────────────────────────────────

async function actionViewTokenURI(contract: any) {
  const { tokenId } = await inquirer.prompt([{
    type: "input", name: "tokenId",
    message: "Token ID:",
    validate: (v: string) => (!isNaN(Number(v)) && Number(v) > 0) || "Phải là số > 0",
  }]);

  console.log("\n⏳ Đang tải metadata...");
  try {
    const uri: string = await contract.tokenURI(BigInt(tokenId));
    if (!uri.startsWith("data:application/json;base64,")) {
      console.log("\n🔗 URI:", uri); return;
    }
    const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
    printBox([
      `📄  Metadata Token #${tokenId}`,
      ``,
      `name        : ${json.name}`,
      `cert_id     : ${json.cert_id ?? "N/A"}`,
      `description : ${json.description}`,
    ]);
    console.log("\n  Attributes:");
    const DATE_FIELDS = ["Issued At", "Start Date", "End Date", "Completed At"];
    for (const attr of json.attributes ?? []) {
      const val = DATE_FIELDS.includes(attr.trait_type)
        ? tsToDate(BigInt(attr.value)) : attr.value;
      console.log(`    ${String(attr.trait_type).padEnd(16)}: ${val}`);
    }
    console.log("\n  SVG Image (paste vào browser để xem visual):");
    console.log("  " + json.image.slice(0, 100) + "...");
  } catch (e: any) {
    console.log(`❌ ${_extractRevert(e)}`);
  }
}

// ─── Action: Set Issuer ───────────────────────────────────────────────────────

async function actionSetIssuer(contract: any, signerAddress: string) {
  console.log(`\n  Signer hiện tại: ${signerAddress}`);

  const { useMe } = await inquirer.prompt([{
    type: "select", name: "useMe",
    message: "Set issuer thành:",
    choices: [
      { name: `✅ Địa chỉ signer hiện tại (${signerAddress.slice(0,10)}...)`, value: true  },
      { name: "✏️  Nhập địa chỉ khác", value: false },
    ],
  }]);

  let address = signerAddress;
  if (!useMe) {
    const r = await inquirer.prompt([{
      type: "input", name: "address",
      message: "Địa chỉ issuer mới:",
      validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
    }]);
    address = r.address;
  }

  console.log("\n⏳ Đang gửi transaction...");
  try {
    const tx = await contract.setAuthorizedIssuer(address);
    console.log(`📤 TX: ${tx.hash}`);
    await tx.wait();
    console.log(`✅ Đã set issuer = ${address}`);
  } catch (e: any) {
    console.log(`❌ ${_extractRevert(e)}`);
    if (_extractRevert(e).includes("OwnableUnauthorizedAccount") || _extractRevert(e).includes("Ownable")) {
      console.log("💡 Chỉ owner mới set được issuer. Kiểm tra lại ví đang dùng.");
    }
  }
}

// ─── Action: Test Soulbound ───────────────────────────────────────────────────

async function actionTestSoulbound(contract: any, signerAddress: string) {
  const { tokenId, to } = await inquirer.prompt([
    {
      type: "input", name: "tokenId",
      message: "Token ID muốn thử transfer:",
      validate: (v: string) => !isNaN(Number(v)) || "Phải là số",
    },
    {
      type: "input", name: "to",
      message: "Địa chỉ nhận:",
      validate: (v: string) => /^0x[0-9a-fA-F]{40}$/.test(v) || "Địa chỉ không hợp lệ",
    },
  ]);

  console.log("\n⏳ Thử transfer (kỳ vọng: revert)...");
  try {
    const tx = await contract.transferFrom(signerAddress, to, BigInt(tokenId));
    await tx.wait();
    console.log("⚠️  Transfer thành công — kiểm tra lại Soulbound!");
  } catch (e: any) {
    const r = _extractRevert(e);
    console.log(r.includes("non-transferable")
      ? "✅ Revert đúng! NFT là Soulbound."
      : `❌ Revert: ${r}`
    );
  }
}

// ─── TX helper ────────────────────────────────────────────────────────────────

async function _sendTx(fn: () => Promise<any>, contract: any) {
  console.log("\n⏳ Đang gửi transaction...");
  try {
    const tx = await fn();
    console.log(`📤 TX Hash : ${tx.hash}`);
    console.log("⏳ Đang chờ xác nhận...");
    const receipt = await tx.wait();
    console.log(`✅ Block   : ${receipt.blockNumber}`);

    const iface = contract.interface;
    for (const log of receipt.logs) {
      try {
        const parsed = iface.parseLog({ topics: log.topics, data: log.data });
        if (parsed?.name === "AchievementIssued") {
          printBox([
            `🎉 Cấp thành công!`,
            `Token ID : #${parsed.args.tokenId}`,
            `Cert ID  : ${parsed.args.certId}`,
            `Loại     : ${CERT_TYPES[Number(parsed.args.certType)]}`,
            `Tên      : ${parsed.args.learnerName}`,
            `Learner  : ${parsed.args.learner}`,
          ]);
        }
      } catch {}
    }
  } catch (e: any) {
    const reason = _extractRevert(e);
    console.log(`\n❌ Lỗi: ${reason}`);

    // Gợi ý fix theo lỗi
    if (reason.includes("not authorized") || reason.includes("Ownable")) {
      console.log("\n💡 Fix: Vào menu ⚙️  Set Authorized Issuer và nhập địa chỉ signer của bạn.");
    } else if (reason.includes("studyHours")) {
      console.log("\n💡 Fix: studyHours phải > 0.");
    } else if (reason.includes("endDate")) {
      console.log("\n💡 Fix: endDate phải >= startDate.");
    }
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const ethers = (await network.connect()).ethers;

  if (!CONTRACT_ADDRESS || !/^0x[0-9a-fA-F]{40}$/.test(CONTRACT_ADDRESS)) {
    console.error("❌ Thiếu ACHIEVEMENT_CONTRACT_ADDRESS trong .env\n   Thêm: ACHIEVEMENT_CONTRACT_ADDRESS=0x...");
    process.exit(1);
  }

  const [signer]      = await ethers.getSigners();
  const signerAddress = await signer.getAddress();
  const contract      = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

  const printHeader = () => {
    console.clear();
    console.log("╔════════════════════════════════════════════════════════╗");
    console.log("║   🐬  DOLPHINTUTOR ACHIEVEMENT — CLI TOOL             ║");
    console.log("╚════════════════════════════════════════════════════════╝");
    console.log(`Contract : ${CONTRACT_ADDRESS}`);
    console.log(`Signer   : ${signerAddress}`);
  };

  printHeader();

  while (true) {
    sep();

    const { action } = await inquirer.prompt([{
      type: "select",
      name: "action",
      message: "📋  Chọn hành động:",
      pageSize: 14,
      choices: [
        new inquirer.Separator("── Thông tin ──────────────────────────"),
        { name: "📊  Thông tin contract & thống kê",     value: "info"      },
        { name: "🐬  Xem thành tích của học viên",       value: "getAch"    },
        { name: "🖼️   Xem metadata / Token URI",         value: "uri"       },
        new inquirer.Separator("── Cấp chứng nhận ─────────────────────"),
        { name: "🔥  The Grind       — Nỗ lực giờ học",  value: "grind"     },
        { name: "⚡  Unbroken        — Chuỗi liên tiếp", value: "unbroken"  },
        { name: "🌊  Voyage Complete — Hoàn thành khoá", value: "voyage"    },
        new inquirer.Separator("── Quản trị ──────────────────────────"),
        { name: "⚙️   Set Authorized Issuer",             value: "setIssuer" },
        { name: "🔒  Test Soulbound (thử transfer)",      value: "soulbound" },
        new inquirer.Separator("──────────────────────────────────────"),
        { name: "🚪  Thoát",                              value: "exit"      },
      ],
    }]);

    if (action === "exit") { console.log("\n👋 Tạm biệt!\n"); break; }

    sep();

    try {
      switch (action) {
        case "info":      await actionContractInfo(contract, signerAddress);          break;
        case "getAch":    await actionGetLearnerAchievements(contract);               break;
        case "uri":       await actionViewTokenURI(contract);                         break;
        case "grind":     await actionIssueGrind(contract);                           break;
        case "unbroken":  await actionIssueUnbroken(contract);                        break;
        case "voyage":    await actionIssueVoyage(contract);                          break;
        case "setIssuer": await actionSetIssuer(contract, signerAddress);             break;
        case "soulbound": await actionTestSoulbound(contract, signerAddress);         break;
      }
    } catch (e: any) {
      console.error(`\n❌ ${_extractRevert(e)}`);
    }

    await inquirer.prompt([{ type: "input", name: "_", message: "↩  Nhấn Enter để quay menu..." }]);
    printHeader();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
//node scripts/interact-achievement.ts