/**
 * ignition/modules/DolphintutorAchievement.ts
 * Deploy DolphintutorSVG library + DolphintutorAchievement contract
 *
 * Hardhat Ignition là công cụ deploy contract thông minh, thay thế cho scripts truyền thống
 * Ưu điểm so với hardhat scripts:
 *   - Tự động detect contract đã deploy hay chưa (idempotent)
 *   - Quản lý dependency giữa các contract (library → contract)
 *   - Lưu trạng thái deploy vào file JSON để tái sử dụng
 *   - Hỗ trợ parameters động khi deploy
 *
 * Cách chạy deploy:
 * npx hardhat ignition deploy ./ignition/modules/DolphintutorAchievement.ts \
 *   --network cronosTestnet --build-profile production
 *
 * Deploy với parameters tùy chỉnh (owner, issuer):
 * npx hardhat ignition deploy ./ignition/modules/DolphintutorAchievement.ts \
 *   --network cronosTestnet \
 *   --parameters '{"owner":"0x...","issuer":"0x..."}'
 */

// ─── Setup ────────────────────────────────────────────────────────────────────
// dotenv: thư viện đọc file .env, lấy biến môi trường (API keys, private keys, v.v.)
// Bảo mật: KHÔNG bao giờ commit .env lên git — chứa secrets
import * as dotenv from "dotenv";

// dotenv.config() — đọc file .env và đưa các biến vào process.env
// Ví dụ: trong .env có PRIVATE_KEY=abc → process.env.PRIVATE_KEY = "abc"
// Nếu không có file .env → không lỗi, chỉ đọc không có gì
dotenv.config();

// ─── Hardhat Ignition ─────────────────────────────────────────────────────────
// buildModule: factory function tạo một Ignition module từ Hardhat
// Ignition module = một nhóm các contract muốn deploy cùng nhau
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// ─── Địa chỉ mặc định ─────────────────────────────────────────────────────────
// OWNER_ADDRESS — Địa chỉ ví nhận quyền sở hữu contract (Ownable)
// Owner có quyền: thay đổi authorizedIssuer, tức là quyền thay đổi ai được phát hành cert
const OWNER_ADDRESS  = "0x1E4DF28868336dD893608e660E624fc53853cA7d";

// ISSUER_ADDRESS — Địa chỉ ví/contract được ủy quyền phát hành chứng nhận
// Thường là backend server hoặc contract Oracle cung cấp dữ liệu học tập
// Hiện tại dùng chung địa chỉ với owner (để test)
// Trong production nên dùng địa chỉ riêng: ví dụ contract backend hoặc multisig wallet
const ISSUER_ADDRESS = "0x1E4DF28868336dD893608e660E624fc53853cA7d";

// PLACEHOLDER — Địa chỉ placeholder mặc định (1 khác 0)
// Dùng khi OWNER_ADDRESS / ISSUER_ADDRESS chưa được định nghĩa (undefined/null)
// address(0) = null address — KHÔNG dùng được vì contract kiểm tra ZeroIssuer
// Nên dùng một address vô danh để deploy thành công, rồi update sau qua setAuthorizedIssuer()
const PLACEHOLDER    = "0x0000000000000000000000000000000000000001";

// ─── Ignition Module ───────────────────────────────────────────────────────────
// buildModule nhận 2 tham số:
//   1. Tên module — dùng để đặt tên file trạng thái deploy (.json)
//   2. Callback function — nhận object m chứa các hàm Ignition API
export default buildModule("DolphintutorAchievementModule", (m) => {
  // m.getParameter(name, defaultValue) — lấy parameter từ:
  //   - Command line --parameters
  //   - File ignition/deployments/<network>/deployments.json (nếu đã deploy rồi)
  //   - Default value (OWNER_ADDRESS)
  // Fallback chain: process.argv → .env → hardcoded constant → PLACEHOLDER

  // owner — Chủ sở hữu contract (Ownable pattern)
  // owner có quyền cao nhất: thay đổi authorizedIssuer
  const owner  = m.getParameter("owner",  OWNER_ADDRESS  || PLACEHOLDER);

  // issuer — Địa chỉ được ủy quyền phát hành chứng nhận
  // Chỉ issuer (và owner) mới gọi được: issueGrind, issueUnbroken, issueVoyage
  const issuer = m.getParameter("issuer", ISSUER_ADDRESS || OWNER_ADDRESS || PLACEHOLDER);

  // ── Bước 1: Deploy Thư viện DolphintutorSVG ──────────────────────────────────
  // m.library() — deploy một contract thư viện (library) trước
  // Library trong Solidity KHÔNG có storage — chỉ chứa hàm helper
  // Khi contract chính gọi library function, code library được copy trực tiếp vào contract bytecode
  // (DELEGATECALL: contract gọi library function mà không tạo contract riêng biệt)
  // Mục đích: giảm kích thước contract chính (tránh quá giới hạn 24KB)
  // Library address cần được LINK vào contract chính để bytecode tham chiếu đúng
  const dolphintutorSVG = m.library("DolphintutorSVG");

  // ── Bước 2: Deploy Contract Chính ────────────────────────────────────────────
  // m.contract() — deploy một contract, nhận 3 tham số:
  //   1. Tên contract (phải khớp tên file .sol)
  //   2. Constructor arguments — mảng các tham số truyền vào constructor
  //   3. Options — cấu hình bổ sung (libraries, from, gasLimit, v.v.)

  // Constructor DolphintutorAchievement(owner, issuer):
  //   owner = người sở hữu contract, có quyền thay đổi authorizedIssuer
  //   issuer = người được phép mint chứng nhận
  const dolphintutorAchievement = m.contract("DolphintutorAchievement", [owner, issuer], {
    // libraries — LINK thư viện DolphintutorSVG vào contract chính
    // Đây là bước QUAN TRỌNG: nếu thiếu, contract sẽ không biết hàm SVG ở đâu
    // Hardhat sẽ:
    //   1. Tìm address đã deploy của DolphintutorSVG (hoặc deploy mới)
    //   2. Thay thế placeholder trong bytecode bằng address thực
    //   3. Bytecode cuối cùng chứa địa chỉ library cố định
    libraries: {
      // Key = tên library trong contract (DolphintutorSVG)
      // Value = contract instance từ m.library() bên trên
      DolphintutorSVG: dolphintutorSVG,
    },
  });

  // ── Return ────────────────────────────────────────────────────────────────────
  // Module return — export các contract đã deploy ra bên ngoài
  // File ignition/deployments/<network>/deployments.json sẽ lưu:
  //   { "DolphintutorAchievementModule": { "dolpintutorSVG": "0x...", "dolphintutorAchievement": "0x..." } }
  // Frontend/backend dùng file này để lấy contract addresses
  return { dolphintutorSVG, dolphintutorAchievement };
});

// ─── Cheatsheet lệnh Hardhat Ignition ────────────────────────────────────────

// Compile: biên dịch contracts (.sol) → artifacts (.json trong artifacts/)
// Cần chạy trước mỗi lần deploy nếu có thay đổi code
// npx hardhat compile

// Clean: xóa artifacts và deployments cũ — dùng khi muốn deploy lại từ đầu
// CẨN THẬN: xóa hết state deploy cũ, contract cũ vẫn tồn tại trên blockchain
// npx hardhat clean

// Deploy: deploy module lên network
// Network được chọn từ hardhat.config.ts (trong networks.xxx)
// Ví dụ: --network cronosTestnet → dùng RPC và private key từ config
// npx hardhat ignition deploy ./ignition/modules/DolphintutorAchievement.ts \
//   --network cronosTestnet

// Deploy với parameters: truyền owner/issuer tùy chỉnh
// Parameters được parse JSON và truyền vào m.getParameter()
// --parameters '{"owner":"0x...","issuer":"0x..."}'
// npx hardhat ignition deploy ./ignition/modules/DolphintutorAchievement.ts \
//   --network cronosTestnet \
//   --parameters '{"owner":"0x1E4DF28868336dD893608e660E624fc53853cA7d","issuer":"0x1E4DF28868336dD893608e660E624fc53853cA7d"}'

// Production build: tối ưu bytecode (giảm gas, giảm contract size)
// Luôn dùng --build-profile production khi deploy lên mainnet/testnet thật
// npx hardhat ignition deploy ./ignition/modules/DolphintutorAchievement.ts \
//   --network cronosTestnet --build-profile production

// Verify: sau khi deploy xong, verify contract trên block explorer (Cronoscan)
// npx hardhat verify --network cronosTestnet <contract_address> <constructor_args>
