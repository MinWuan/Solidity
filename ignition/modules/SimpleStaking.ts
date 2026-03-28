import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "ethers";

/**
 * SimpleStaking Deployment Module
 *
 * Tham số:
 *  - annualRewardPercent: Tỷ lệ APR (mặc định 10% / năm)
 *  - initialFund: Số CRO nạp vào quỹ thưởng khi deploy (mặc định 0.01 tCRO)
 *
 * Deploy lên Cronos Testnet:
 *   npx hardhat ignition deploy ./ignition/modules/SimpleStaking.ts --network cronosTestnet
 */
export default buildModule("SimpleStakingModule", (m) => {
  // APR 10% mỗi năm
  const annualRewardPercent = m.getParameter("annualRewardPercent", 10n);

  // Số tCRO nạp vào quỹ thưởng khi deploy (0.01 tCRO)
  const initialFund = m.getParameter(
    "initialFund",
    parseEther("0.01"), // 0.01 tCRO
  );

  const simpleStaking = m.contract("SimpleStaking", [annualRewardPercent], {
    value: initialFund,
  });

  return { simpleStaking };
});
