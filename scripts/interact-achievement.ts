/**
 * scripts/interact-achievement.ts
 * Interactive CLI — DolphintutorAchievement contract
 *
 * CLI tương tác với contract DolphintutorAchievement trên blockchain
 * Cho phép: xem thông tin, cấp chứng nhận (THE_GRIND / UNBROKEN / VOYAGE),
 * xem thành tích, quản trị issuer, test soulbound
 *
 * Cách chạy:
 *   npx hardhat run scripts/interact-achievement.ts --network cronosTestnet
 *
 * Validation layers:
 *   1. Inquirer validate()   — chặn input không hợp lệ ngay từ đầu (trước khi gửi)
 *   2. Solidity revert       — contract tự revert nếu dữ liệu không hợp lệ
 *   3. _extractRevert()      — parse lỗi blockchain thành message tiếng Việt
 *   4. Gợi ý fix             — hiển thị cách khắc phục khi có lỗi
 *
 * Thiên tai có thể xảy ra nếu KHÔNG validate kỹ:
 *   - address(0) → contract revert ZeroIssuer / ZeroAddress
 *   - studyHours = 0 → contract revert ZeroStudyHours
 *   - streakDays = 0 → contract revert ZeroStreakDays
 *   - endDate < startDate → contract revert InvalidDateRange
 *   - learnerName = "" → contract revert EmptyName
 *   - courseName = "" → contract revert EmptyCourseName
 *   - rank > uint32 max → overflow khi cast xuống uint32
 *   - studyHours > uint32 max → overflow
 *   - streakDays > uint32 max → overflow
 *   - Địa chỉ không hợp lệ → ethers gửi sai transaction
 *   - Email không hợp lệ → chứng nhận có email sai (không thể liên hệ)
 */

import { network } from "hardhat";
import inquirer from "inquirer";

// ─── ABI — Application Binary Interface ───────────────────────────────────────
// ABI là "bản đồ" cho ethers.js hiểu contract có những hàm nào và gọi ra sao
// Mỗi entry = một hàm/event với:
//   name       : tên hàm (phải khớp Solidity)
//   type       : "function" | "event"
//   stateMutability: "view" (chỉ đọc) | "nonpayable" (ghi blockchain) | "pure" (không đọc/ghi)
//   inputs     : tham số ĐẦU VÀO (caller → contract)
//   outputs    : giá trị TRẢ VỀ (contract → caller)

const ABI = [
  // ── Admin ────────────────────────────────────────────────────────────────
  { name: "owner",               type: "function", stateMutability: "view",       inputs: [],                                     outputs: [{ type: "address" }] },
  { name: "authorizedIssuer",    type: "function", stateMutability: "view",       inputs: [],                                     outputs: [{ type: "address" }] },
  { name: "setAuthorizedIssuer", type: "function", stateMutability: "nonpayable", inputs: [{ name: "_issuer", type: "address" }],  outputs: [] },

  // ── Counters ─────────────────────────────────────────────────────────────
  { name: "totalSupply",   type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "grindCount",    type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "unbrokenCount", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "voyageCount",   type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },

  // ── Mint ─────────────────────────────────────────────────────────────────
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
      { name: "learnerEmail", type: "string"  },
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

  // ── Flat view getters (contract mới) ────────────────────────────────────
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

  // ── View chung ───────────────────────────────────────────────────────────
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

  // ── Events ───────────────────────────────────────────────────────────────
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

// CONTRACT_ADDRESS — Địa chỉ contract đã deploy trên blockchain
// ⚠️  PHẢI cập nhật đúng địa chỉ trước khi chạy
// Nếu sai → ethers gửi transaction đến contract không đúng → mất gas
const CONTRACT_ADDRESS = "0x5FB42fE0D3982ae26FA34CDc35F94Cb51304d6c3";

// CERT_TYPES — Mapping từ index → tên hiển thị
// CertType enum: THE_GRIND=0, UNBROKEN=1, VOYAGE_COMPLETE=2
const CERT_TYPES   = ["🔥 THE GRIND", "⚡ UNBROKEN", "🌊 VOYAGE COMPLETE"];
const PERIOD_NAMES = ["Ngày (DAILY)", "Tuần (WEEKLY)", "Tháng (MONTHLY)", "Tùy chỉnh (CUSTOM)"];

const PERIOD_OPTIONS = [
  { name: "📅 DAILY   — Ngày",         value: 0 },
  { name: "📅 WEEKLY  — Tuần",         value: 1 },
  { name: "🗓️  MONTHLY — Tháng",       value: 2 },
  { name: "✏️  CUSTOM  — Tùy chỉnh",   value: 3 },
];

// ─── Validation Constants ─────────────────────────────────────────────────────
// Các hằng số giới hạn để validate input từ user

// uint32.MAX = 4,294,967,295 — giới hạn max của uint32 (Solidity)
// Dùng để check overflow trước khi gửi transaction
const UINT32_MAX = 4_294_967_295n;

// Các address đặc biệt cần loại trừ:
// address(0)          = null address — giao dịch sẽ thất bại
// 0xffffffffffffffffffffffffffffffffffffffff = burn address — token gửi vào không ai nhận lại được
// 0x0000000000000000000000000000000000000001 = placeholder trong deploy script
const BURN_ADDRESS = "0xffffffffffffffffffffffffffffffffffffffff";
const PLACEHOLDER_ADDRESS = "0x0000000000000000000000000000000000000001";

// Giới hạn độ dài chuỗi:
// Solidity storage: string không có giới hạn cứng, nhưng:
const MAX_NAME_LENGTH = 100;         // Tên người — hiển thị đẹp, không quá 100 ký tự
const MAX_EMAIL_LENGTH = 254;        // RFC 5321 — email max 254 ký tự
const MAX_COURSE_LENGTH = 200;       // Tên khoá học — hiển thị SVG, không quá dài
const MAX_PERIOD_LABEL = 50;         // Nhãn kỳ — SVG hiển thị, giới hạn pixel
const MAX_CERT_BATCH = 50;           // Max batch size (khớp MAX_BATCH trong contract)

// Giới hạn thời gian:
const MAX_FUTURE_DAYS = 365;          // Không chọn ngày trong tương lai xa hơn 1 năm
const MAX_PAST_YEARS = 50;            // Không chọn ngày quá 50 năm trước
const MAX_STREAK_DAYS = 3650;        // Tối đa 10 năm streak — nếu > thì có vấn đề logic
const MAX_STUDY_HOURS = 100_000;     // Tối đa 100k giờ học (~11 năm học liên tục)

// ─── VALIDATORS — Hàm kiểm tra đầu vào ───────────────────────────────────────

/**
 * validateAddress — Kiểm tra địa chỉ EVM (Ethereum Virtual Machine)
 *
 * Kiểm tra 4 tầng:
 *   1. Format: bắt đầu 0x, 40 ký tự hex tiếp theo
 *   2. Không phải address(0) — null address
 *   3. Không phải burn address — địa chỉ đốt token
 *   4. Không phải placeholder address — địa chỉ test từ deploy script
 *
 * Tại sao cần kiểm tra kỹ?
 *   - address(0): gọi contract sẽ revert ZeroIssuer/ZeroAddress
 *   - burn address: NFT gửi vào sẽ không ai nhận → mất NFT vĩnh viễn
 *   - placeholder: dùng trong deploy script, không phải địa chỉ thật
 */
function validateAddress(raw: string): true | string {
  const v = raw.trim();
  // Tầng 1: Format
  if (!/^0x[0-9a-fA-F]{40}$/.test(v))
    return "Địa chỉ phải bắt đầu 0x và có đúng 40 ký tự hex (VD: 0x1E4DF28868336dD893608e660E624fc53853cA7d)";

  // Tầng 2: Không phải address(0)
  if (v.toLowerCase() === "0x0000000000000000000000000000000000000000")
    return "Địa chỉ không được là address(0) (null). Nhập địa chỉ ví EVM thật.";

  // Tầng 3: Không phải burn address
  if (v.toLowerCase() === BURN_ADDRESS)
    return "Địa chỉ không được là burn address (0xf...f). Token gửi vào sẽ bị mất vĩnh viễn.";

  // Tầng 4: Không phải placeholder
  if (v.toLowerCase() === PLACEHOLDER_ADDRESS)
    return "Địa chỉ không được là placeholder (0x00...01). Cập nhật địa chỉ ví thật.";

  return true;
}

/**
 * validateEmail — Kiểm tra email theo chuẩn thực tế
 *
 * Regex đơn giản nhưng bao phủ 99% email hợp lệ:
 *   - Có @
 *   - Có domain (phải có . và ít nhất 2 ký tự sau .)
 *   - Local part (trước @): chữ, số, ., _, +, -
 *   - Không có khoảng trắng
 *
 * Tại sao cần kiểm tra?
 *   - Email sai → không liên hệ được học viên khi cần
 *   - Email trống → revert EmptyName (contract check theo cách khác)
 *   - Regex nghiêm ngặt hơn Solidity: contract chỉ check bytes().length > 0
 */
function validateEmail(raw: string): true | string {
  const v = raw.trim();
  // Tầng 1: Không rỗng
  if (!v) return "Email không được để trống.";
  // Tầng 2: Có @
  if (!v.includes("@")) return "Email phải có ký tự @";
  // Tầng 3: @ không ở đầu/cuối
  if (v.indexOf("@") === 0) return "Phần trước @ không được rỗng.";
  if (v.indexOf("@") === v.length - 1) return "Phần sau @ không được rỗng.";
  // Tầng 4: Có domain với dot
  const [local, domain] = v.split("@");
  if (!local || !domain) return "Email không hợp lệ.";
  if (!domain.includes(".")) return "Email phải có domain (VD: gmail.com).";
  const dotIdx = domain.lastIndexOf(".");
  const tld = domain.substring(dotIdx + 1);
  if (tld.length < 2) return "Phần sau dấu chấm phải có ít nhất 2 ký tự (VD: .com, .vn).";
  // Tầng 5: Không có khoảng trắng
  if (/\s/.test(v)) return "Email không được có khoảng trắng.";
  // Tầng 6: Không có ký tự nguy hiểm
  if (/[<>"\']/.test(v)) return "Email không được chứa ký tự < > \" '.";
  // Tầng 7: Không quá 254 ký tự (RFC 5321)
  if (v.length > MAX_EMAIL_LENGTH) return `Email không được quá ${MAX_EMAIL_LENGTH} ký tự.`;
  // Tầng 8: Regex cơ bản
  if (!/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(v))
    return "Định dạng email không đúng (VD hợp lệ: hocvien@dolphintutor.com).";
  return true;
}

/**
 * validateLearnerName — Kiểm tra tên học viên
 *
 * Quy tắc:
 *   - Không rỗng, không chỉ khoảng trắng
 *   - Không quá ngắn (ít nhất 2 ký tự)
 *   - Không quá dài (giới hạn hiển thị + storage)
 *   - Không chứa ký tự nguy hiểm có thể break SVG/JSON
 */
function validateLearnerName(raw: string): true | string {
  const v = raw.trim();
  // Tầng 1: Không rỗng
  if (!v) return "Tên học viên không được để trống.";
  // Tầng 2: Không chỉ khoảng trắng
  if (v.replace(/\s+/g, "") === "") return "Tên không được chỉ gồm khoảng trắng.";
  // Tầng 3: Không quá ngắn
  if (v.length < 2) return "Tên phải có ít nhất 2 ký tự.";
  // Tầng 4: Không quá dài
  if (v.length > MAX_NAME_LENGTH) return `Tên không được quá ${MAX_NAME_LENGTH} ký tự.`;
  // Tầng 5: Không toàn số (tránh nhập số điện thoại làm tên)
  if (/^\d+$/.test(v)) return "Tên không được chỉ gồm số.";
  // Tầng 6: Không ký tự nguy hiểm cho SVG/JSON
  // < > " ' & \ có thể break HTML/SVG rendering
  if (/[<>\"'&\\]/.test(v)) return "Tên không được chứa ký tự: < > \" ' & \\";
  return true;
}

/**
 * validateCourseName — Kiểm tra tên khoá học
 *
 * Quy tắc:
 *   - Không rỗng
 *   - Giới hạn độ dài (SVG hiển thị, không quá 200 ký tự)
 *   - Không ký tự nguy hiểm
 */
function validateCourseName(raw: string): true | string {
  const v = raw.trim();
  if (!v) return "Tên khoá học không được để trống.";
  if (v.length < 3) return "Tên khoá học phải có ít nhất 3 ký tự.";
  if (v.length > MAX_COURSE_LENGTH) return `Tên khoá học không được quá ${MAX_COURSE_LENGTH} ký tự.`;
  if (/[<>\"'&\\]/.test(v)) return "Tên khoá học không được chứa ký tự: < > \" ' & \\";
  return true;
}

/**
 * validatePeriodLabel — Kiểm tra nhãn kỳ học
 *
 * Quy tắc:
 *   - Không rỗng
 *   - Giới hạn độ dài (SVG hiển thị, nhãn ngắn thì đẹp)
 *   - Không ký tự nguy hiểm
 */
function validatePeriodLabel(raw: string): true | string {
  const v = raw.trim();
  if (!v) return "Nhãn kỳ không được để trống.";
  if (v.length < 2) return "Nhãn kỳ phải có ít nhất 2 ký tự.";
  if (v.length > MAX_PERIOD_LABEL) return `Nhãn kỳ không được quá ${MAX_PERIOD_LABEL} ký tự (để hiển thị đẹp trên chứng nhận).`;
  if (/[<>\"'&\\]/.test(v)) return "Nhãn kỳ không được chứa ký tự: < > \" ' & \\";
  return true;
}

/**
 * validatePositiveInt — Kiểm tra số nguyên dương
 *
 * @param label     Tên trường — để hiển thị trong error message
 * @param maxValue  Giới hạn max (uint32.MAX hoặc tùy chỉnh)
 * @param minValue  Giới hạn min (mặc định 1 cho số dương)
 */
function validatePositiveInt(label: string, maxValue: bigint, minValue = 1n) {
  return (raw: string): true | string => {
    const v = raw.trim();
    // Tầng 1: Không rỗng
    if (!v) return `${label} không được để trống.`;
    // Tầng 2: Là số
    if (isNaN(Number(v))) return `${label} phải là số nguyên.`;
    // Tầng 3: Là số nguyên (không phải số thập phân)
    if (!Number.isInteger(Number(v))) return `${label} phải là số nguyên, không phải số thập phân.`;
    // Tầng 4: >= minValue
    const n = BigInt(v);
    if (n < minValue) return `${label} phải >= ${minValue}.`;
    // Tầng 5: <= maxValue (tránh overflow khi cast xuống uint32)
    if (n > maxValue) return `${label} phải <= ${maxValue.toString()} (giới hạn của contract).`;
    return true;
  };
}

// Pre-built validators cho từng trường cụ thể
const validateStudyHours = validatePositiveInt("Số giờ học", UINT32_MAX);
const validateStreakDays = validatePositiveInt("Số ngày streak", BigInt(MAX_STREAK_DAYS));
const validateRank = (raw: string): true | string => {
  const v = raw.trim();
  if (!v) return true; // rank = 0 là optional, cho phép rỗng
  if (isNaN(Number(v))) return "Hạng phải là số.";
  if (!Number.isInteger(Number(v))) return "Hạng phải là số nguyên.";
  const n = BigInt(v);
  if (n < 1n) return "Hạng phải >= 1 (1 = top 1).";
  if (n > UINT32_MAX) return `Hạng phải <= ${UINT32_MAX.toString()}.`;
  return true;
};

/**
 * validateTokenId — Kiểm tra token ID
 *
 * Token ID là số nguyên dương, tối đa totalSupply
 * Safe Number: JavaScript Number an toàn đến 2^53 - 1
 */
function validateTokenId(raw: string, maxSupply?: bigint): true | string {
  const v = raw.trim();
  if (!v) return "Token ID không được để trống.";
  // Kiểm tra là số
  if (isNaN(Number(v))) return "Token ID phải là số.";
  const n = Number(v);
  // Kiểm tra Safe Number (JavaScript Number an toàn đến 2^53-1)
  if (!Number.isSafeInteger(n)) return `Token ID quá lớn (max Safe Integer: ${Number.MAX_SAFE_INTEGER}).`;
  // Phải là số nguyên dương
  if (n < 1) return "Token ID phải >= 1.";
  // Kiểm tra max nếu biết totalSupply
  if (maxSupply !== undefined && BigInt(n) > maxSupply)
    return `Token ID không tồn tại (max: ${maxSupply.toString()}).`;
  return true;
}

/**
 * validateDateStr — Kiểm tra chuỗi ngày (DD/MM/YYYY)
 *
 * Hỗ trợ format:
 *   - DD/MM/YYYY  (VD: 28/03/2026)
 *   - MM/YYYY    (VD: 03/2026 → lấy ngày 1)
 *
 * Tầng kiểm tra:
 *   1. Format đúng DD/MM/YYYY hoặc MM/YYYY
 *   2. Ngày/tháng nằm trong range hợp lệ
 *   3. Không quá xa trong quá khứ
 *   4. Không quá xa trong tương lai
 *   5. Có thể parse thành Date object
 */
function validateDateStr(raw: string, fieldName = "Ngày"): (v: string) => true | string {
  return (rawInput: string): true | string => {
    const v = rawInput.trim();
    // Tầng 1: Không rỗng
    if (!v) return `${fieldName} không được để trống.`;
    // Tầng 2: Format DD/MM/YYYY hoặc MM/YYYY
    if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v) && !/^\d{1,2}\/\d{4}$/.test(v))
      return `${fieldName} phải định dạng DD/MM/YYYY (VD: 28/03/2026) hoặc MM/YYYY (VD: 03/2026).`;
    // Tầng 3: Parse và kiểm tra
    try {
      let d: Date;
      if (v.includes("/")) {
        const parts = v.split("/");
        if (parts.length === 2) {
          // Format MM/YYYY → lấy ngày 1
          const [month, year] = parts;
          d = new Date(`${year}-${month.padStart(2, "0")}-01`);
        } else {
          const [day, month, year] = parts;
          d = new Date(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
        }
      } else {
        d = new Date(v);
      }
      // Tầng 4: Date object hợp lệ
      if (isNaN(d.getTime())) return `${fieldName} không hợp lệ: "${v}".`;
      // Tầng 5: Không quá xa trong quá khứ
      const minDate = new Date();
      minDate.setFullYear(minDate.getFullYear() - MAX_PAST_YEARS);
      if (d < minDate) return `${fieldName} không được quá ${MAX_PAST_YEARS} năm trước.`;
      // Tầng 6: Không quá xa trong tương lai
      const maxDate = new Date();
      maxDate.setDate(maxDate.getDate() + MAX_FUTURE_DAYS);
      if (d > maxDate) return `${fieldName} không được quá ${MAX_FUTURE_DAYS} ngày trong tương lai.`;
      return true;
    } catch {
      return `${fieldName} không hợp lệ: "${v}". Định dạng: DD/MM/YYYY (VD: 28/03/2026).`;
    }
  };
}

/**
 * validateEndDateAfterStart — Validate endDate >= startDate
 * Dùng khi cần so sánh 2 ngày với nhau
 */
function validateEndDateAfterStart(endRaw: string, startRaw: string, fieldName = "Ngày kết thúc"): true | string {
  try {
    const startTs = dateToTs(startRaw);
    const endTs = dateToTs(endRaw);
    if (endTs < startTs) return `${fieldName} phải >= ngày bắt đầu (${startRaw}).`;
    return true;
  } catch {
    return `${fieldName} không hợp lệ.`;
  }
}

/**
 * validateContractAddress — Kiểm tra địa chỉ contract từ .env
 *
 * Khác với validateAddress: kiểm tra thêm:
 *   - Đã được cập nhật (không phải placeholder "____")
 *   - Có thể kết nối (sẽ kiểm tra bằng ethers trong main())
 */
function validateContractAddress(raw: string): true | string {
  const v = raw.trim();
  // Tầng 1: Không rỗng
  if (!v) return "CONTRACT_ADDRESS không được để trống.";
  // Tầng 2: Không phải placeholder
  if (v === "____" || v === "" || v === "0x0000000000000000000000000000000000000000")
    return `CONTRACT_ADDRESS chưa được cập nhật. Đặt ACHIEVEMENT_CONTRACT_ADDRESS=0x... trong .env rồi chạy lại.`;
  // Tầng 3: Format address hợp lệ
  return validateAddress(v);
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * _extractRevert — Parse lỗi từ blockchain thành message tiếng Việt
 *
 * Ethers.js đóng gói lỗi Solidity revert ở nhiều nơi:
 *   e.reason              — revert string reason (Solidity `revert "message"`)
 *   e.data.message        — encoded revert data
 *   e.error.message       — nested error trong provider
 *   e.message             — message string thông thường
 *
 * Mục tiêu: trích xuất thông tin có ích nhất cho user
 */
function _extractRevert(e: any): string {
  // Ưu tiên lấy từ revert reason string (đẹp nhất)
  if (e?.reason) return `revert: ${e.reason}`;
  // Rồi lấy từ data.message (encoded data có thể decode được)
  if (e?.data?.message) return `revert: ${e.data.message}`;
  // Rồi lấy từ error.message (thường là JSON-RPC error)
  if (e?.error?.message) return e.error.message;
  // Rồi tìm trong message string
  if (e?.message?.includes("revert")) return e.message;
  // Fallback: lấy message hoặc "unknown"
  return e?.message ?? "Lỗi không xác định";
}

/**
 * tsToDate — Convert Unix timestamp → chuỗi ngày tiếng Việt
 *
 * Blockchain lưu ngày dưới dạng Unix timestamp (giây kể từ 1/1/1970)
 * JavaScript Date lấy milliseconds → cần nhân 1000
 *
 * Ví dụ: 1743200400 (giây) → Date(1743200400000) → "28/03/2026"
 */
function tsToDate(ts: bigint | number | string): string {
  const n = Number(ts);
  if (!n) return "N/A";
  return new Date(n * 1000).toLocaleDateString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}

/**
 * dateToTs — Convert chuỗi ngày → Unix timestamp
 *
 * Hỗ trợ format:
 *   - DD/MM/YYYY: "28/03/2026"
 *   - MM/YYYY:    "03/2026" (tự động lấy ngày 1)
 *   - ISO:        "2026-03-28"
 *
 * Kết quả là BigInt (uint256 trong Solidity)
 */
function dateToTs(dateStr: string): bigint {
  let d: Date;
  if (dateStr.includes("/")) {
    const parts = dateStr.split("/");
    if (parts.length === 2) {
      // Format MM/YYYY → lấy ngày 1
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

/**
 * defaultPeriodLabel — Tạo nhãn kỳ mặc định theo periodType
 *
 * DAILY:   "28/03/2026"
 * WEEKLY:  "Tuần 5/2026" (ceil ngày / 7)
 * MONTHLY: "Tháng 03/2026"
 * CUSTOM:  "" (bắt buộc nhập)
 */
function defaultPeriodLabel(t: number): string {
  const now  = new Date();
  const week = Math.ceil(now.getDate() / 7);
  if (t === 0) return `${now.getDate().toString().padStart(2,"0")}/${(now.getMonth()+1).toString().padStart(2,"0")}/${now.getFullYear()}`;
  if (t === 1) return `Tuần ${week}/${now.getFullYear()}`;
  if (t === 2) return `Tháng ${(now.getMonth()+1).toString().padStart(2,"0")}/${now.getFullYear()}`;
  return "";
}

/**
 * printBox — In khung box ASCII đẹp
 *
 * Regex: loại bỏ ANSI escape codes (màu terminal) trước khi đo độ dài
 * Đảm bảo box luôn vừa vặn dù có màu trong text
 */
function printBox(lines: string[]) {
  const visLen = (s: string) => s.replace(/\x1B\[[0-9;]*m/g, "").length;
  const width  = Math.max(...lines.map(visLen)) + 4;
  console.log(`\n┌${"─".repeat(width)}┐`);
  for (const l of lines)
    console.log(`│  ${l}${" ".repeat(Math.max(0, width - 2 - visLen(l)))}  │`);
  console.log(`└${"─".repeat(width)}┘`);
}

function sep() { console.log("\n" + "═".repeat(60)); }

// ─── PROBE: Kiểm tra contract version ────────────────────────────────────────

/**
 * probeContractVersion — Kiểm tra contract là version mới hay cũ
 *
 * Strategy:
 *   1. Thử gọi grindCount() — có trong contract mới, lỗi trong contract cũ
 *   2. Nếu lỗi → thử gọi totalSupply() — có trong cả 2 version
 *   3. Nếu cả 2 đều lỗi → không kết nối được contract
 *
 * Tại sao cần phân biệt?
 *   - Contract mới có flat getters (getGrindData, getUnbrokenData, getVoyageData)
 *   - Contract cũ chỉ có tokenURI → phải parse JSON
 *   - UI hiển thị thông tin khác nhau
 */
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

// ─── ACTION: Thông tin contract ──────────────────────────────────────────────

/**
 * actionContractInfo — Xem thông tin tổng quan của contract
 *
 * Hiển thị:
 *   - Địa chỉ contract & signer
 *   - Owner và Authorized Issuer
 *   - Contract version (mới / cũ / không kết nối)
 *   - Số lượng cert đã mint theo từng loại
 *   - Quyền của signer hiện tại
 *
 * Gợi ý tự động:
 *   - Nếu version cũ → gợi redeploy
 *   - Nếu không có quyền → gợi set issuer
 */
async function actionContractInfo(contract: any, signerAddress: string) {
  console.log("\n⏳ Đang tải thông tin...\n");

  // safe() — wrapper gọi contract function, trả fallback nếu lỗi
  // Dùng để không crash khi contract cũ không có hàm nào đó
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

  // Kiểm tra signer có quyền issuer/owner không
  const isAuthorized =
    owner !== "N/A" && (
      signerAddress.toLowerCase() === issuer.toLowerCase() ||
      signerAddress.toLowerCase() === owner.toLowerCase()
    );

  // Kiểm tra signer có phải owner
  const isOwner =
    owner !== "N/A" && signerAddress.toLowerCase() === owner.toLowerCase();

  printBox([
    `🐬  Dolphintutor Achievement Contract`,
    ``,
    `Address           : ${CONTRACT_ADDRESS}`,
    `Signer (bạn)     : ${signerAddress}`,
    `Signer role       : ${isOwner ? "👑 Owner" : isAuthorized ? "🎫 Issuer" : "❌ Không có quyền"}`,
    `Owner             : ${owner}`,
    `Authorized Issuer : ${issuer}`,
    ``,
    `Contract version  : ${
      version === "new" ? "✅ Mới (có flat getters)" :
      version === "old" ? "⚠️  Cũ (cần redeploy)" :
                          "❌ Không kết nối được"
    }`,
    ``,
    `Tổng cert mint    : ${total}`,
    `  🔥 The Grind   : ${grind}`,
    `  ⚡ Unbroken    : ${unbroken}`,
    `  🌊 Voyage      : ${voyage}`,
  ]);

  // Gợi ý theo tình huống
  if (version === "old") {
    console.log("\n💡 Tip: Contract đang dùng version cũ.");
    console.log("   Redeploy với contract mới (có flat getters) rồi cập nhật .env:");
    console.log("   ACHIEVEMENT_CONTRACT_ADDRESS=<địa chỉ mới>");
  }

  if (!isAuthorized) {
    console.log("\n⚠️  Bạn KHÔNG có quyền phát hành chứng nhận.");
    console.log("   Cách fix:");
    if (!isOwner) {
      console.log("   1. Dùng ví có quyền Owner (hiện tại: " + owner + ")");
      console.log("   2. Gọi setAuthorizedIssuer() để thêm quyền cho ví này");
      console.log("   Hoặc: Nhờ owner set bạn làm issuer");
    } else {
      console.log("   1. Dùng menu ⚙️  Set Authorized Issuer");
      console.log(`   2. Nhập địa chỉ signer: ${signerAddress}`);
    }
  }
}

// ─── ACTION: THE GRIND ────────────────────────────────────────────────────────

/**
 * actionIssueGrind — Cấp chứng nhận THE GRIND
 *
 * THE GRIND: Thưởng cho học viên tích lũy nhiều giờ học
 *
 * Input:
 *   - learner      : Địa chỉ ví EVM của học viên (REQUIRED)
 *   - learnerName  : Tên học viên (REQUIRED, 2-100 ký tự)
 *   - learnerEmail : Email học viên (REQUIRED, format hợp lệ)
 *   - periodType   : Loại kỳ học (DAILY/WEEKLY/MONTHLY/CUSTOM)
 *   - periodLabel  : Nhãn kỳ (REQUIRED, 2-50 ký tự)
 *   - studyHours   : Số giờ học (REQUIRED, 1 - 4,294,967,295)
 *   - rank         : Thứ hạng (OPTIONAL, 1 - 4,294,967,295, mặc định 0 = không có)
 *
 * Validations tại CLI:
 *   ✓ validateAddress(learner) — format, không zero/burn/placeholder
 *   ✓ validateLearnerName()    — 2-100 ký tự, không ký tự nguy hiểm
 *   ✓ validateEmail()           — format email hợp lệ
 *   ✓ validatePeriodLabel()     — 2-50 ký tự
 *   ✓ validateStudyHours()      — 1 - 4,294,967,295
 *   ✓ validateRank()            — 0 hoặc 1 - 4,294,967,295
 *
 * Validations tại Contract (sẽ revert nếu sai):
 *   ✓ learner != address(0)           → ZeroAddress
 *   ✓ bytes(learnerName).length > 0   → EmptyName
 *   ✓ studyHours > 0                  → ZeroStudyHours
 */
async function actionIssueGrind(contract: any) {
  console.log("\n🔥  CẤP CHỨNG NHẬN — THE GRIND\n");
  console.log("💡 Thưởng cho học viên tích lũy nhiều giờ học trong một khoảng thời gian.\n");

  // ── Step 1: Địa chỉ học viên ──────────────────────────────────────────────
  const { learner } = await inquirer.prompt([{
    type: "input",
    name: "learner",
    message: "🔹 Địa chỉ ví học viên (0x...):",
    validate: validateAddress,
  }]);

  // ── Step 2: Tên + Email (song song) ───────────────────────────────────────
  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input",
      name: "learnerName",
      message: "🔹 Tên học viên:",
      validate: validateLearnerName,
    },
    {
      type: "input",
      name: "learnerEmail",
      message: "🔹 Email học viên:",
      validate: validateEmail,
    },
  ]);

  // ── Step 3: Loại kỳ học ────────────────────────────────────────────────────
  const { periodType } = await inquirer.prompt([{
    type: "select",
    name: "periodType",
    message: "🔹 Loại khoảng thời gian học:",
    choices: PERIOD_OPTIONS,
  }]);

  // ── Step 4: Nhãn kỳ ────────────────────────────────────────────────────────
  const { periodLabel } = await inquirer.prompt([{
    type: "input",
    name: "periodLabel",
    message: `🔹 Nhãn kỳ (VD: "Tuần 5/2026", "Tháng 03/2026"):`,
    default: defaultPeriodLabel(periodType),
    validate: validatePeriodLabel,
  }]);

  // ── Step 5: Số giờ học ─────────────────────────────────────────────────────
  const { studyHours } = await inquirer.prompt([{
    type: "input",
    name: "studyHours",
    message: "🔹 Số giờ học đạt được:",
    validate: validateStudyHours,
    transformer: (v: string) => v.trim(),
  }]);

  // ── Step 6: Có xếp hạng không? ─────────────────────────────────────────────
  const { hasRank } = await inquirer.prompt([{
    type: "select",
    name: "hasRank",
    message: "🔹 Có xếp hạng không?",
    choices: [
      { name: "✅ Có — nhập hạng (VD: 1 = Top 1)",  value: true  },
      { name: "❌ Không — bỏ qua",                   value: false },
    ],
  }]);

  let rank = 0;
  if (hasRank) {
    const { rank: rankInput } = await inquirer.prompt([{
      type: "input",
      name: "rank",
      message: "🔹 Hạng (1 = Top 1, 2 = Top 2 ...):",
      validate: validateRank,
    }]);
    rank = Number(rankInput);
  }

  // ── Step 7: Xác nhận ───────────────────────────────────────────────────────
  printBox([
    `🔥 CHỨNG NHẬN THE GRIND`,
    ``,
    `Học viên : ${learnerName}`,
    `Email    : ${learnerEmail}`,
    `Địa chỉ  : ${learner.slice(0,10)}...`,
    ``,
    `Kỳ       : ${periodLabel}  (${PERIOD_NAMES[periodType]})`,
    `Giờ học  : ${Number(studyHours).toLocaleString("vi-VN")} giờ`,
    `Hạng     : ${rank > 0 ? `#${rank}` : "Không có"}`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm",
    name: "ok",
    message: "✅ Xác nhận cấp chứng nhận?",
    default: true,
  }]);
  if (!ok) { console.log("\n❌ Đã hủy."); return; }

  // ── Step 8: Gửi transaction ────────────────────────────────────────────────
  // BigInt() convert string → bigint (Solidity uint256)
  // Contract sẽ tự cast xuống uint32 khi lưu vào struct
  await _sendTx(
    () => contract.issueGrind(
      learner,
      learnerName.trim(),
      learnerEmail.trim(),
      periodType,
      periodLabel.trim(),
      BigInt(studyHours),
      BigInt(rank)
    ),
    contract
  );
}

// ─── ACTION: UNBROKEN ─────────────────────────────────────────────────────────

/**
 * actionIssueUnbroken — Cấp chứng nhận UNBROKEN
 *
 * UNBROKEN: Thưởng cho học viên duy trì streak học tập liên tục
 *
 * Input:
 *   - learner      : Địa chỉ ví EVM (REQUIRED)
 *   - learnerName  : Tên học viên (REQUIRED)
 *   - learnerEmail  : Email học viên (REQUIRED)
 *   - startDate    : Ngày bắt đầu streak (REQUIRED, DD/MM/YYYY)
 *   - endDate      : Ngày kết thúc streak (REQUIRED, >= startDate)
 *   - streakDays   : Số ngày streak (REQUIRED, tự tính hoặc nhập tay)
 *
 * Validations tại CLI:
 *   ✓ validateAddress()            — format, không zero/burn/placeholder
 *   ✓ validateLearnerName()        — 2-100 ký tự
 *   ✓ validateEmail()              — format hợp lệ
 *   ✓ validateDateStr("Ngày bắt đầu") — DD/MM/YYYY, không quá xa
 *   ✓ validateDateStr("Ngày kết thúc") — DD/MM/YYYY, >= startDate
 *   ✓ validateStreakDays()         — 1 - 3650 ngày
 *
 * Validations tại Contract:
 *   ✓ learner != address(0)            → ZeroAddress
 *   ✓ bytes(learnerName).length > 0     → EmptyName
 *   ✓ streakDays > 0                     → ZeroStreakDays
 *   ✓ endDate >= startDate               → InvalidDateRange
 */
async function actionIssueUnbroken(contract: any) {
  console.log("\n⚡  CẤP CHỨNG NHẬN — UNBROKEN\n");
  console.log("💡 Thưởng cho học viên duy trì chuỗi học tập liên tục.\n");

  // ── Step 1: Địa chỉ học viên ──────────────────────────────────────────────
  const { learner } = await inquirer.prompt([{
    type: "input",
    name: "learner",
    message: "🔹 Địa chỉ ví học viên (0x...):",
    validate: validateAddress,
  }]);

  // ── Step 2: Tên + Email ───────────────────────────────────────────────────
  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input",
      name: "learnerName",
      message: "🔹 Tên học viên:",
      validate: validateLearnerName,
    },
    {
      type: "input",
      name: "learnerEmail",
      message: "🔹 Email học viên:",
      validate: validateEmail,
    },
  ]);

  // ── Step 3: Ngày bắt đầu streak ───────────────────────────────────────────
  const { startStr } = await inquirer.prompt([{
    type: "input",
    name: "startStr",
    message: "🔹 Ngày bắt đầu streak (DD/MM/YYYY):",
    validate: validateDateStr("Ngày bắt đầu"),
  }]);

  // ── Step 4: Ngày kết thúc streak ──────────────────────────────────────────
  const { endStr } = await inquirer.prompt([{
    type: "input",
    name: "endStr",
    message: "🔹 Ngày kết thúc streak (DD/MM/YYYY):",
    validate: (v: string): true | string => {
      const dateCheck = validateDateStr("Ngày kết thúc")(v);
      if (dateCheck !== true) return dateCheck;
      return validateEndDateAfterStart(v, startStr);
    },
  }]);

  // ── Step 5: Số ngày streak (tự tính hoặc nhập tay) ───────────────────────
  const startTs  = dateToTs(startStr);
  const endTs    = dateToTs(endStr);
  // streakDays = (endDate - startDate) / 86400 + 1 (inclusive)
  // Nếu bắt đầu ngày 1, kết thúc ngày 7 → 7 - 1 + 1 = 7 ngày
  const autoDays = Number((endTs - startTs) / 86400n) + 1;

  // Cảnh báo nếu streak > 3650 ngày
  if (autoDays > MAX_STREAK_DAYS) {
    console.log(`\n⚠️  Cảnh báo: streak tự tính là ${autoDays} ngày (> ${MAX_STREAK_DAYS}).`);
    console.log("   Kiểm tra lại ngày bắt đầu và kết thúc.\n");
  }

  const { streakDays } = await inquirer.prompt([{
    type: "input",
    name: "streakDays",
    message: `🔹 Số ngày streak (tự tính: ${autoDays} ngày):`,
    default: String(autoDays),
    validate: validateStreakDays,
  }]);

  // Cảnh báo nếu streakDays != autoDays
  const enteredDays = Number(streakDays);
  if (enteredDays !== autoDays && enteredDays > 0) {
    const diff = Math.abs(enteredDays - autoDays);
    console.log(`\n⚠️  Cảnh báo: bạn nhập ${enteredDays} ngày, nhưng tự tính là ${autoDays} ngày.`);
    console.log(`   Chênh lệch: ${diff} ngày. Tiếp tục với giá trị bạn nhập.\n`);
  }

  // ── Step 6: Xác nhận ───────────────────────────────────────────────────────
  printBox([
    `⚡ CHỨNG NHẬN UNBROKEN`,
    ``,
    `Học viên : ${learnerName}`,
    `Email    : ${learnerEmail}`,
    `Địa chỉ  : ${learner.slice(0,10)}...`,
    ``,
    `Bắt đầu  : ${startStr}`,
    `Kết thúc : ${endStr}`,
    `Số ngày  : ${enteredDays} ngày liên tục`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm",
    name: "ok",
    message: "✅ Xác nhận cấp chứng nhận?",
    default: true,
  }]);
  if (!ok) { console.log("\n❌ Đã hủy."); return; }

  // ── Step 7: Gửi transaction ───────────────────────────────────────────────
  await _sendTx(
    () => contract.issueUnbroken(
      learner,
      learnerName.trim(),
      learnerEmail.trim(),
      startTs,
      endTs,
      BigInt(enteredDays)
    ),
    contract
  );
}

// ─── ACTION: VOYAGE COMPLETE ─────────────────────────────────────────────────

/**
 * actionIssueVoyage — Cấp chứng nhận VOYAGE COMPLETE
 *
 * VOYAGE COMPLETE: Thưởng khi học viên hoàn thành một khoá học
 *
 * Input:
 *   - learner       : Địa chỉ ví EVM (REQUIRED)
 *   - learnerName   : Tên học viên (REQUIRED)
 *   - learnerEmail  : Email học viên (REQUIRED)
 *   - courseName    : Tên khoá học (REQUIRED, 3-200 ký tự)
 *   - completedAt   : Ngày hoàn thành (OPTIONAL, mặc định = hôm nay)
 *
 * Validations tại CLI:
 *   ✓ validateAddress()    — format, không zero/burn/placeholder
 *   ✓ validateLearnerName()   — 2-100 ký tự
 *   ✓ validateEmail()         — format hợp lệ
 *   ✓ validateCourseName()    — 3-200 ký tự
 *   ✓ validateDateStr()       — DD/MM/YYYY hoặc để trống (hôm nay)
 *
 * Validations tại Contract:
 *   ✓ learner != address(0)          → ZeroAddress
 *   ✓ bytes(learnerName).length > 0  → EmptyName
 *   ✓ bytes(courseName).length > 0  → EmptyCourseName
 *   ✓ completedAt = 0 → dùng block.timestamp (tự động lấy ngày hiện tại)
 */
async function actionIssueVoyage(contract: any) {
  console.log("\n🌊  CẤP CHỨNG NHẬN — VOYAGE COMPLETE\n");
  console.log("💡 Thưởng cho học viên hoàn thành một khoá học.\n");

  // ── Step 1: Địa chỉ học viên ──────────────────────────────────────────────
  const { learner } = await inquirer.prompt([{
    type: "input",
    name: "learner",
    message: "🔹 Địa chỉ ví học viên (0x...):",
    validate: validateAddress,
  }]);

  // ── Step 2: Tên + Email ───────────────────────────────────────────────────
  const { learnerName, learnerEmail } = await inquirer.prompt([
    {
      type: "input",
      name: "learnerName",
      message: "🔹 Tên học viên:",
      validate: validateLearnerName,
    },
    {
      type: "input",
      name: "learnerEmail",
      message: "🔹 Email học viên:",
      validate: validateEmail,
    },
  ]);

  // ── Step 3: Tên khoá học ──────────────────────────────────────────────────
  const { courseName } = await inquirer.prompt([{
    type: "input",
    name: "courseName",
    message: "🔹 Tên khoá học đã hoàn thành:",
    validate: validateCourseName,
  }]);

  // ── Step 4: Ngày hoàn thành ───────────────────────────────────────────────
  const today = new Date().toLocaleDateString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric",
  }).replace(/\//g, "/");

  // Format lại ngày hôm nay thành DD/MM/YYYY
  const d = new Date();
  const todayFormatted = `${d.getDate().toString().padStart(2,"0")}/${(d.getMonth()+1).toString().padStart(2,"0")}/${d.getFullYear()}`;

  const { completedStr } = await inquirer.prompt([{
    type: "input",
    name: "completedStr",
    message: `🔹 Ngày hoàn thành (DD/MM/YYYY, Enter = hôm nay ${todayFormatted}):`,
    default: "",
    validate: (v: string): true | string => {
      if (!v.trim()) return true; // Cho phép trống (dùng hôm nay)
      return validateDateStr("Ngày hoàn thành")(v);
    },
  }]);

  let completedAt = 0n;
  let completedDisplay = "Hôm nay (block.timestamp tự động)";
  if (completedStr.trim()) {
    try {
      completedAt = dateToTs(completedStr);
      completedDisplay = completedStr;
    } catch {
      console.log("⚠️  Ngày không hợp lệ — dùng block.timestamp (hôm nay).");
    }
  }

  // ── Step 5: Xác nhận ───────────────────────────────────────────────────────
  printBox([
    `🌊 CHỨNG NHẬN VOYAGE COMPLETE`,
    ``,
    `Học viên    : ${learnerName}`,
    `Email       : ${learnerEmail}`,
    `Địa chỉ     : ${learner.slice(0,10)}...`,
    `Khoá học    : ${courseName}`,
    `Hoàn thành  : ${completedDisplay}`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm",
    name: "ok",
    message: "✅ Xác nhận cấp chứng nhận?",
    default: true,
  }]);
  if (!ok) { console.log("\n❌ Đã hủy."); return; }

  // ── Step 6: Gửi transaction ───────────────────────────────────────────────
  await _sendTx(
    () => contract.issueVoyage(
      learner,
      learnerName.trim(),
      learnerEmail.trim(),
      courseName.trim(),
      completedAt
    ),
    contract
  );
}

// ─── ACTION: Xem thành tích học viên ─────────────────────────────────────────

/**
 * actionGetLearnerAchievements — Xem tất cả chứng nhận của một học viên
 *
 * Lấy danh sách token IDs từ learnerAchievements mapping,
 * rồi gọi flat getters để lấy chi tiết từng cert
 *
 * Contract cũ: chỉ hiển thị token ID (không có flat getters)
 */
async function actionGetLearnerAchievements(contract: any) {
  // ── Step 1: Nhập địa chỉ học viên ────────────────────────────────────────
  const { learner } = await inquirer.prompt([{
    type: "input",
    name: "learner",
    message: "🔹 Địa chỉ ví học viên (0x...):",
    validate: validateAddress,
  }]);

  console.log("\n⏳ Đang tải thành tích...");

  const version  = await probeContractVersion(contract);

  // Gọi contract.getLearnerAchievements(learner) → trả về uint256[]
  const tokenIds: bigint[] = await contract.getLearnerAchievements(learner);

  if (tokenIds.length === 0) {
    console.log(`\n📭 Học viên ${learner.slice(0,10)}... chưa có chứng nhận nào.`);
    return;
  }

  console.log(`\n🐬 Học viên ${learner.slice(0,10)}... có ${tokenIds.length} chứng nhận:\n`);

  // ── Step 2: Loop qua từng token ───────────────────────────────────────────
  for (const tokenId of tokenIds) {
    if (version === "new") {
      // Dùng flat getters (contract mới) — trả về structured data
      const [, learnerName, learnerEmail, certType, certId, issuedAt] =
        await contract.getAchievementBase(tokenId);
      const typeIdx = Number(certType);

      console.log(`  ┌─ Token #${tokenId}  ${CERT_TYPES[typeIdx] ?? "Unknown"}`);
      console.log(`  │  Cert ID   : ${certId}`);
      console.log(`  │  Học viên  : ${learnerName}`);
      console.log(`  │  Email     : ${learnerEmail}`);
      console.log(`  │  Issued    : ${tsToDate(issuedAt)}`);

      if (typeIdx === 0) {
        // THE_GRIND
        const [periodType, periodLabel, studyHours, rank] =
          await contract.getGrindData(tokenId);
        console.log(`  │  Kỳ        : ${periodLabel}  (${PERIOD_NAMES[Number(periodType)]})`);
        console.log(`  │  Giờ học   : ${Number(studyHours).toLocaleString("vi-VN")} giờ`);
        if (Number(rank) > 0) console.log(`  │  Xếp hạng  : #${rank}`);
      } else if (typeIdx === 1) {
        // UNBROKEN
        const [startDate, endDate, streakDays] =
          await contract.getUnbrokenData(tokenId);
        console.log(`  │  Chuỗi     : ${Number(streakDays).toLocaleString("vi-VN")} ngày`);
        console.log(`  │  Từ        : ${tsToDate(startDate)}`);
        console.log(`  │  Đến       : ${tsToDate(endDate)}`);
      } else if (typeIdx === 2) {
        // VOYAGE_COMPLETE
        const [courseName, completedAt] =
          await contract.getVoyageData(tokenId);
        console.log(`  │  Khoá học  : ${courseName}`);
        console.log(`  │  Hoàn thành: ${tsToDate(completedAt)}`);
      } else {
        console.log(`  │  Loại cert : Unknown (typeIdx=${typeIdx})`);
      }
    } else {
      // Contract cũ — chỉ hiển thị token ID
      console.log(`  ┌─ Token #${tokenId}  (Contract cũ — dùng "Xem metadata" để xem chi tiết)`);
    }
    console.log("  └─\n");
  }
}

// ─── ACTION: Xem Token URI ────────────────────────────────────────────────────

/**
 * actionViewTokenURI — Xem metadata của một NFT
 *
 * tokenURI trả về JSON chứa:
 *   - name        : Tên NFT (hiển thị trên marketplace)
 *   - description : Mô tả
 *   - cert_id     : Mã chứng nhận
 *   - learner_name : Tên học viên
 *   - learner_email: Email
 *   - attributes   : Array traits (hiển thị trên OpenSea)
 *   - image        : SVG chứng nhận (Base64 encoded)
 *
 * Dữ liệu được encode dạng: data:application/json;base64,<base64>
 * Cần decode Base64 → JSON → hiển thị
 */
async function actionViewTokenURI(contract: any) {
  const { tokenId } = await inquirer.prompt([{
    type: "input",
    name: "tokenId",
    message: "🔹 Token ID muốn xem:",
    validate: validateTokenId,
  }]);

  console.log("\n⏳ Đang tải metadata...");

  try {
    const uri: string = await contract.tokenURI(BigInt(tokenId));

    // Nếu không phải Base64 → có thể là IPFS link hoặc lỗi
    if (!uri.startsWith("data:application/json;base64,")) {
      console.log("\n🔗 URI không phải Base64 JSON (có thể IPFS):", uri.slice(0, 80));
      return;
    }

    // Decode Base64 → JSON string → object
    const json = JSON.parse(
      Buffer.from(uri.split(",")[1], "base64").toString()
    );

    printBox([
      `📄  Metadata — Token #${tokenId}`,
      ``,
      `name        : ${json.name ?? "N/A"}`,
      `cert_id     : ${json.cert_id ?? "N/A"}`,
      `description : ${json.description ?? "N/A"}`,
    ]);

    console.log("\n  🎯 Attributes (Traits):");
    // Các trường là timestamp → convert sang ngày
    const DATE_FIELDS = ["Issued At", "Start Date", "End Date", "Completed At"];
    for (const attr of json.attributes ?? []) {
      // Nếu là date field → convert timestamp
      const val = DATE_FIELDS.includes(attr.trait_type)
        ? tsToDate(BigInt(attr.value)) : attr.value;
      console.log(`    ${String(attr.trait_type).padEnd(18)}: ${val}`);
    }

    console.log("\n  🖼️  SVG Image (Base64, paste URL vào browser để xem visual):");
    // Chỉ hiển thị prefix của SVG để user biết có hình
    const imgPreview = json.image ?? "";
    console.log(`  Length: ${(imgPreview.length / 1024).toFixed(1)} KB`);
    console.log(`  Preview: ${imgPreview.slice(0, 80)}...`);

  } catch (e: any) {
    const reason = _extractRevert(e);
    // TokenNotExist → thân thiện hơn
    if (reason.includes("TokenNotExist") || reason.includes("tokenId")) {
      console.log(`\n❌ Token #${tokenId} không tồn tại trên contract.`);
      console.log("   Kiểm tra lại Token ID hoặc dùng 'Xem thành tích học viên' để tìm token IDs.");
    } else {
      console.log(`\n❌ Lỗi: ${reason}`);
    }
  }
}

// ─── ACTION: Set Issuer ───────────────────────────────────────────────────────

/**
 * actionSetIssuer — Thay đổi authorized issuer
 *
 * Chỉ owner mới gọi được (Ownable pattern)
 *
 * Khi nào cần:
 *   - Thay đổi backend server phát hành cert
 *   - Thêm quyền issuer cho ví mới
 *   - Emergency: thu hồi quyền issuer cũ
 *
 * Validation:
 *   - validateAddress() cho địa chỉ nhập tay
 *   - Kiểm tra signer có phải owner không (revert OwnableUnauthorizedAccount)
 */
async function actionSetIssuer(contract: any, signerAddress: string) {
  console.log(`\n⚙️  SET AUTHORIZED ISSUER\n`);
  console.log(`👤 Signer hiện tại: ${signerAddress}\n`);

  const { useMe } = await inquirer.prompt([{
    type: "select",
    name: "useMe",
    message: "🎯 Set issuer thành địa chỉ nào?",
    choices: [
      {
        name: `✅ Signer hiện tại (${signerAddress.slice(0,10)}...) — tự cấp quyền cho mình`,
        value: true,
      },
      {
        name: "✏️  Nhập địa chỉ khác — giao cho người khác quyền phát hành",
        value: false,
      },
    ],
  }]);

  let address = signerAddress;
  if (!useMe) {
    const { issuerAddress } = await inquirer.prompt([{
      type: "input",
      name: "issuerAddress",
      message: "🔹 Địa chỉ issuer mới (0x...):",
      validate: validateAddress,
    }]);
    address = issuerAddress;
  }

  // Cảnh báo nếu set chính mình làm issuer
  if (address.toLowerCase() === signerAddress.toLowerCase()) {
    console.log(`\n⚠️  Cảnh báo: Bạn đang set issuer = chính mình.`);
    console.log("   Sau đó bạn có thể phát hành chứng nhận trực tiếp.\n");
  }

  printBox([
    `⚙️  CẬP NHẬT ISSUER`,
    ``,
    `Issuer mới : ${address}`,
    `Gọi bởi   : ${signerAddress}`,
  ]);

  const { ok } = await inquirer.prompt([{
    type: "confirm",
    name: "ok",
    message: "✅ Xác nhận thay đổi?",
    default: true,
  }]);
  if (!ok) { console.log("\n❌ Đã hủy."); return; }

  console.log("\n⏳ Đang gửi transaction...");
  try {
    const tx = await contract.setAuthorizedIssuer(address);
    console.log(`📤 TX Hash : ${tx.hash}`);
    console.log("⏳ Đang chờ xác nhận (1 block)...");
    await tx.wait();
    console.log(`\n✅ Đã set authorizedIssuer = ${address}`);
    console.log("   Từ giờ địa chỉ này có thể phát hành chứng nhận.");
  } catch (e: any) {
    const reason = _extractRevert(e);
    console.log(`\n❌ Lỗi: ${reason}`);
    if (reason.includes("OwnableUnauthorizedAccount") || reason.includes("Ownable")) {
      console.log("\n💡 Chỉ OWNER mới được gọi hàm này.");
      console.log("   Địa chỉ owner hiện tại: xem bằng menu 'Thông tin contract'.");
      console.log("   Dùng ví có private key của owner để gọi.");
    }
  }
}

// ─── ACTION: Test Soulbound ───────────────────────────────────────────────────

/**
 * actionTestSoulbound — Test xem NFT có bị Soulbound không
 *
 * Soulbound = NFT không thể transfer, gắn vĩnh viễn với người nhận
 * Đây là chứng nhận học tập — không nên thương mại hoá được
 *
 * Test bằng cách gọi transferFrom():
 *   - Thành công → CONTRACT CÓ LỖI, NFT có thể bị transfer
 *   - Revert → ĐÚNG, NFT là Soulbound
 *
 * Validation:
 *   - tokenId: phải là số dương, không check max (vì có thể test token không tồn tại)
 *   - to address: validateAddress
 */
async function actionTestSoulbound(contract: any, signerAddress: string) {
  console.log("\n🔒  TEST SOULBOUND\n");
  console.log("💡 Thử transfer NFT để xác nhận contract ngăn chặn được chuyển nhượng.\n");

  // ── Step 1: Token ID ─────────────────────────────────────────────────────
  const { tokenId } = await inquirer.prompt([{
    type: "input",
    name: "tokenId",
    message: "🔹 Token ID muốn thử transfer:",
    validate: (v: string): true | string => {
      const n = Number(v);
      if (isNaN(n)) return "Token ID phải là số.";
      if (!Number.isSafeInteger(n)) return "Token ID quá lớn.";
      if (n < 1) return "Token ID phải >= 1.";
      return true;
    },
  }]);

  // ── Step 2: Địa chỉ nhận (test) ───────────────────────────────────────────
  // Dùng BURN_ADDRESS để test — nếu revert đúng thì không ai bị mất NFT
  const { toOption } = await inquirer.prompt([{
    type: "select",
    name: "toOption",
    message: "🔹 Gửi đến địa chỉ nào để test?",
    choices: [
      { name: `🔴 Burn address (địa chỉ đốt — an toàn nhất)`, value: "burn" },
      { name: "✏️  Nhập địa chỉ khác", value: "custom" },
    ],
  }]);

  let to = BURN_ADDRESS;
  if (toOption === "custom") {
    const { customToAddr } = await inquirer.prompt([{
      type: "input",
      name: "customToAddr",
      message: "🔹 Địa chỉ nhận (0x...):",
      validate: validateAddress,
    }]);
    to = customToAddr;
  } else {
    console.log(`   → Dùng burn address: ${BURN_ADDRESS.slice(0,20)}...`);
  }

  // ── Step 3: Cảnh báo ───────────────────────────────────────────────────────
  console.log(`\n⚠️  TEST: Thử transfer Token #${tokenId}`);
  console.log(`   Từ: ${signerAddress}`);
  console.log(`   Đến: ${to}`);
  console.log("   Kỳ vọng: REVERT (vì NFT là Soulbound)\n");

  // ── Step 4: Gửi test transaction ─────────────────────────────────────────
  console.log("⏳ Đang thử transfer (kỳ vọng: revert NonTransferable)...");

  try {
    // Gọi transferFrom — sẽ revert NonTransferable nếu đúng
    // Lưu ý: signer phải là owner của token hoặc được approve
    // Nếu không phải owner → revert khác (không phải lỗi Soulbound)
    const tx = await contract.transferFrom(signerAddress, to, BigInt(tokenId));
    await tx.wait();
    // Nếu đến đây → transfer thành công → CONTRACT CÓ LỖI BẢO MẬT
    console.log("\n⚠️  ⚠️  ⚠️  CẢNH BÁO BẢO MẬT!");
    console.log("   Transfer thành công — NFT có thể bị chuyển nhượng!");
    console.log("   Kiểm tra lại hàm transferFrom() trong contract.");
  } catch (e: any) {
    const r = _extractRevert(e);
    if (r.toLowerCase().includes("non-transferable")) {
      console.log("\n✅ PASS — NFT là Soulbound!");
      console.log("   Contract revert đúng: NonTransferable");
      console.log("   NFT không thể bị chuyển nhượng.");
    } else {
      // Lỗi khác — có thể signer không phải owner
      console.log(`\n⚠️  Revert với lý do khác: ${r}`);
      console.log("   Có thể signer không phải owner của token này.");
      console.log("   Thử dùng ví là owner của token để test.");
    }
  }
}

// ─── TX HELPER ────────────────────────────────────────────────────────────────

/**
 * _sendTx — Wrapper gửi transaction với error handling
 *
 * Thực hiện:
 *   1. Gọi contract function (fn) → tạo transaction
 *   2. Chờ transaction được confirm (wait 1 block)
 *   3. Parse event AchievementIssued từ receipt
 *   4. Hiển thị kết quả đẹp
 *   5. Catch lỗi → gợi ý fix
 *
 * @param fn        — Hàm gọi contract (phải return Promise<TransactionResponse>)
 * @param contract  — Contract instance (để parse event logs)
 */
async function _sendTx(fn: () => Promise<any>, contract: any) {
  console.log("\n⏳ Đang gửi transaction...");
  console.log("   (Chờ 1-2 block để xác nhận)\n");

  try {
    // Bước 1: Gửi transaction → nhận TransactionResponse
    // ethers tự sign transaction bằng signer đã setup
    const tx = await fn();
    console.log(`📤 TX Hash : ${tx.hash}`);

    // Bước 2: Đợi confirm — tx.wait() đợi 1 block
    // Mặc định wait(1) — đủ để xác nhận tx không bị reorg
    console.log("⏳ Đang chờ xác nhận on-chain...");
    const receipt = await tx.wait();
    console.log(`✅ Block   : ${receipt.blockNumber}`);
    console.log(`   Gas used : ${Number(receipt.gasUsed).toLocaleString("vi-VN")}`);

    // Bước 3: Parse event logs để lấy thông tin AchievementIssued
    const iface = contract.interface;
    for (const log of receipt.logs) {
      try {
        // iface.parseLog: decode log thành structured data
        const parsed = iface.parseLog({ topics: log.topics, data: log.data });
        if (parsed?.name === "AchievementIssued") {
          // parsed.args chứa các tham số event: tokenId, learner, certType, certId, learnerName
          printBox([
            `🎉 CẤP CHỨNG NHẬN THÀNH CÔNG!`,
            ``,
            `Token ID : #${parsed.args.tokenId}`,
            `Cert ID  : ${parsed.args.certId}`,
            `Loại     : ${CERT_TYPES[Number(parsed.args.certType)] ?? "Unknown"}`,
            `Tên      : ${parsed.args.learnerName}`,
            `Learner  : ${parsed.args.learner}`,
          ]);
          // Hiển thị link xem trên block explorer
          const explorerBase = _getExplorer(receipt);
          if (explorerBase) {
            console.log(`\n🔗  Xem trên explorer:`);
            console.log(`   TX      : ${explorerBase}/tx/${tx.hash}`);
            console.log(`   Token   : ${explorerBase}/nft/${CONTRACT_ADDRESS}/${parsed.args.tokenId}`);
          }
        }
      } catch {
        // Log có thể không parse được (event từ contract khác)
        // Bỏ qua không crash
      }
    }

  } catch (e: any) {
    const reason = _extractRevert(e);

    // Phân tích lỗi và gợi ý fix
    console.log(`\n❌ TRANSACTION THẤT BẠI`);
    console.log(`   Lỗi: ${reason}\n`);

    if (reason.includes("NotAuthorized") || reason.includes("not authorized")) {
      console.log("💡 Fix:");
      console.log("   1. Dùng menu ⚙️  Set Authorized Issuer");
      console.log(`   2. Nhập địa chỉ signer: ${await (async () => { try { const [,s] = (await (await network.connect()).ethers.getSigners()); return await s.getAddress(); } catch { return "N/A"; } })()}`);
    } else if (reason.includes("ZeroAddress") || reason.includes("zero address")) {
      console.log("💡 Fix: Địa chỉ học viên không hợp lệ. Nhập địa chỉ ví EVM đúng format.");
    } else if (reason.includes("EmptyName")) {
      console.log("💡 Fix: Tên học viên không được để trống.");
    } else if (reason.includes("EmptyCourseName")) {
      console.log("💡 Fix: Tên khoá học không được để trống.");
    } else if (reason.includes("ZeroStudyHours")) {
      console.log("💡 Fix: Số giờ học phải > 0. Nhập số giờ thực tế.");
    } else if (reason.includes("ZeroStreakDays")) {
      console.log("💡 Fix: Số ngày streak phải > 0.");
    } else if (reason.includes("InvalidDateRange")) {
      console.log("💡 Fix: Ngày kết thúc phải >= ngày bắt đầu.");
    } else if (reason.includes("execution reverted")) {
      console.log("💡 Gợi ý:");
      console.log("   - Kiểm tra signer có quyền issuer/owner không");
      console.log("   - Kiểm tra địa chỉ contract đúng chưa (.env)");
      console.log("   - Thử lại sau (blockchain có thể đang busy)");
    }
  }
}

/**
 * _getExplorer — Lấy base URL block explorer theo network
 *
 * Cronos Testnet có explorer riêng
 * Dùng để hiển thị link xem TX/token trên web
 */
function _getExplorer(receipt: any): string | null {
  // Hardhat / localhost
  if (receipt?.from === undefined) return null;
  // Lấy network từ receipt — ethers tự điền
  // Hardhat config phải có explorer URL
  // Nếu không có → return null (không hiển thị link)
  try {
    const network = receipt?.provider?._network?.chainId;
    if (network === 338) return "https://explorer.cronos.org/testnet"; // Cronos Testnet
    if (network === 25) return "https://explorer.cronos.org";            // Cronos Mainnet
    if (network === 1) return "https://etherscan.io";                    // Ethereum Mainnet
    if (network === 11155111) return "https://sepolia.etherscan.io";     // Sepolia
  } catch {}
  return null;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

/**
 * main — Entry point của CLI
 *
 * Luồng:
 *   1. Connect wallet (Hardhat provider)
 *   2. Validate contract address
 *   3. Setup contract instance
 *   4. Loop menu chính
 *   5. Gọi action tương ứng
 *   6. Quay lại menu
 */
async function main() {
  const ethers = (await network.connect()).ethers;

  // ── Validate contract address ─────────────────────────────────────────────
  // Tầng 1: Validate format (đã làm ở đây)
  // Tầng 2: Validate kết nối (sẽ test bằng ethers ở đây)
  const addrValidation = validateContractAddress(CONTRACT_ADDRESS);
  if (addrValidation !== true) {
    console.error(`\n❌ CONTRACT_ADDRESS không hợp lệ:`);
    console.error(`   ${addrValidation}`);
    console.error(`\n   Cách fix:`);
    console.error(`   1. Mở file .env`);
    console.error(`   2. Thêm/cập nhật: ACHIEVEMENT_CONTRACT_ADDRESS=0x...`);
    console.error(`   3. Deploy contract nếu chưa deploy: npx hardhat ignition deploy ...`);
    process.exit(1);
  }

  // ── Setup wallet và contract ──────────────────────────────────────────────
  // ethers.getSigners() → lấy danh sách ví từ Hardhat config (hardhat.config.ts)
  // Signer[0] = ví đầu tiên trong mảng accounts
  const [signer]      = await ethers.getSigners();
  const signerAddress = await signer.getAddress();
  // ethers.Contract: tạo contract instance từ address + ABI + signer
  // Signer gắn vào → tất cả tx tự động sign bằng ví này
  const contract      = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

  // ── Validate kết nối contract ───────────────────────────────────────────────
  // Thử gọi một hàm view để xem contract có respond không
  try {
    await contract.totalSupply();
  } catch (e: any) {
    console.error(`\n❌ Không kết nối được contract tại ${CONTRACT_ADDRESS}`);
    const reason = _extractRevert(e);
    if (reason.includes("call revert")) {
      console.error(`   Lỗi: Contract revert — có thể địa chỉ không đúng contract hoặc sai ABI.`);
    } else if (reason.includes("network")) {
      console.error(`   Lỗi: Không kết nối network — kiểm tra RPC URL trong hardhat.config.ts`);
    } else {
      console.error(`   Lỗi: ${reason}`);
    }
    process.exit(1);
  }

  // ── Header ──────────────────────────────────────────────────────────────────
  const printHeader = () => {
    console.clear();
    console.log("╔══════════════════════════════════════════════════════════════╗");
    console.log("║   🐬  DOLPHINTUTOR ACHIEVEMENT — CLI TOOL                   ║");
    console.log("║      Validate đầu vào kỹ lưỡng · Error handling đầy đủ     ║");
    console.log("╚══════════════════════════════════════════════════════════════╝");
    console.log(`Contract : ${CONTRACT_ADDRESS}`);
    console.log(`Signer   : ${signerAddress}`);
  };

  printHeader();

  // ── Main Loop ────────────────────────────────────────────────────────────────
  while (true) {
    sep();

    const { action } = await inquirer.prompt([{
      type: "select",
      name: "action",
      message: "📋  Chọn hành động:",
      pageSize: 14,
      choices: [
        new inquirer.Separator("── Thông tin ───────────────────────────────────────"),
        { name: "📊  Thông tin contract & thống kê",        value: "info"      },
        { name: "🐬  Xem thành tích của học viên",          value: "getAch"    },
        { name: "🖼️   Xem metadata / Token URI",            value: "uri"       },
        new inquirer.Separator("── Cấp chứng nhận ───────────────────────────────"),
        { name: "🔥  The Grind       — Giờ học tích lũy",   value: "grind"     },
        { name: "⚡  Unbroken        — Chuỗi liên tiếp",   value: "unbroken"  },
        { name: "🌊  Voyage Complete — Hoàn thành khoá",   value: "voyage"    },
        new inquirer.Separator("── Quản trị ─────────────────────────────────────"),
        { name: "⚙️   Set Authorized Issuer",              value: "setIssuer" },
        { name: "🔒  Test Soulbound (thử transfer)",         value: "soulbound" },
        new inquirer.Separator("────────────────────────────────────────────────"),
        { name: "🚪  Thoát",                               value: "exit"      },
      ],
    }]);

    if (action === "exit") {
      console.log("\n👋 Tạm biệt! Cảm ơn đã dùng Dolphintutor Achievement CLI.\n");
      break;
    }

    sep();

    // ── Error boundary cho từng action ────────────────────────────────────────
    // Wrap trong try/catch riêng để crash một action không kill cả loop
    try {
      switch (action) {
        case "info":      await actionContractInfo(contract, signerAddress);          break;
        case "getAch":    await actionGetLearnerAchievements(contract);               break;
        case "uri":       await actionViewTokenURI(contract);                          break;
        case "grind":     await actionIssueGrind(contract);                           break;
        case "unbroken":  await actionIssueUnbroken(contract);                        break;
        case "voyage":    await actionIssueVoyage(contract);                          break;
        case "setIssuer": await actionSetIssuer(contract, signerAddress);              break;
        case "soulbound": await actionTestSoulbound(contract, signerAddress);          break;
      }
    } catch (e: any) {
      // Lỗi không expected — in ra để debug
      console.error(`\n❌ Lỗi không mong đợi: ${_extractRevert(e)}`);
      console.error("   Vui lòng báo lỗi cho developer.");
    }

    // ── Quay lại menu ─────────────────────────────────────────────────────────
    await inquirer.prompt([{
      type: "input",
      name: "_",
      message: "↩  Nhấn Enter để quay menu...",
    }]);
    printHeader();
  }
}

// ─── Entry Point ───────────────────────────────────────────────────────────────
// main() là async function — cần .catch() để handle unhandled rejection
// Nếu không có .catch(), Node.js sẽ in stack trace lên terminal khi lỗi
main().catch((e) => {
  console.error("❌ Fatal error:", e);
  process.exit(1);
});
