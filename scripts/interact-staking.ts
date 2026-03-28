import { network } from "hardhat";

const CONTRACT_ADDRESS = "0x6fa51D88D0B709B83515dbe41B52919622E49199";

async function main() {
  const { ethers } = await network.connect();
  const [owner] = await ethers.getSigners();

  console.log("=".repeat(50));
  console.log("👤 Địa chỉ ví:", owner.address);
  const bal = await ethers.provider.getBalance(owner.address);
  console.log("💰 Số dư ví:", ethers.formatEther(bal), "tCRO");

  // Kết nối hợp đồng
  const staking = await ethers.getContractAt("SimpleStaking", CONTRACT_ADDRESS);
  console.log("=".repeat(50));
  console.log("📄 Hợp đồng:", CONTRACT_ADDRESS);

  // ── Xem thông tin hợp đồng ──────────────────────────────
  const pool = await staking.getRewardPool();
  const total = await staking.totalStaked();
  const ratePerSec = await staking.rewardRatePerSecond();
  const apr = (ratePerSec * 365n * 86400n * 100n) / BigInt(1e18);

  console.log("\n📊 THÔNG TIN HỢP ĐỒNG:");
  console.log("  ├ APR:", apr.toString(), "%/năm");
  console.log("  ├ Quỹ thưởng:", ethers.formatEther(pool), "tCRO");
  console.log("  └ Tổng đang stake:", ethers.formatEther(total), "tCRO");

  // ── Xem thông tin stake của owner ──────────────────────
  const info = await staking.getStakeInfo(owner.address);
  console.log("\n👤 THÔNG TIN STAKE CỦA BẠN:");
  console.log("  ├ Đã stake:", ethers.formatEther(info.stakedAmount), "tCRO");
  console.log(
    "  ├ Reward tích lũy:",
    ethers.formatEther(info.pendingReward),
    "tCRO",
  );
  console.log(
    "  ├ Thời gian đã stake:",
    info.stakedDuration.toString(),
    "giây",
  );

  // ── Nạp thêm quỹ thưởng (0.02 tCRO) ───────────────────
  console.log("\n💵 Đang nạp thêm 0.02 tCRO vào quỹ thưởng...");
  const tx1 = await staking.depositRewardFunds({
    value: ethers.parseEther("0.02"),
  });
  await tx1.wait();
  console.log("  ✅ Nạp thành công! TX:", tx1.hash);

  // ── Stake 0.01 tCRO ─────────────────────────────────────
  console.log("\n🔒 Đang stake 0.01 tCRO...");
  const tx2 = await staking.stake({ value: ethers.parseEther("0.01") });
  await tx2.wait();
  console.log("  ✅ Stake thành công! TX:", tx2.hash);

  // ── Xem lại thông tin sau khi stake ────────────────────
  const info2 = await staking.getStakeInfo(owner.address);
  const pool2 = await staking.getRewardPool();
  const total2 = await staking.totalStaked();

  console.log("\n📊 SAU KHI STAKE:");
  console.log("  ├ Đã stake:", ethers.formatEther(info2.stakedAmount), "tCRO");
  console.log("  ├ Quỹ thưởng:", ethers.formatEther(pool2), "tCRO");
  console.log(
    "  └ Tổng stake toàn hợp đồng:",
    ethers.formatEther(total2),
    "tCRO",
  );

  console.log("\n=".repeat(50));
  console.log("✅ Hoàn tất! Dùng lệnh sau để xem reward sau khi đợi một lúc:");
  console.log(
    "   npx hardhat run scripts/interact-staking.ts --network cronosTestnet",
  );
}

main().catch(console.error);
//npx hardhat run scripts/interact-staking.ts --network cronosTestnet
