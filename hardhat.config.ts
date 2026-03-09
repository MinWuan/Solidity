import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";
import * as dotenv from "dotenv";

dotenv.config();

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],
  solidity: {
    profiles: {
      default: {
        version: "0.8.28",
      },
      production: {
        version: "0.8.28",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    hardhatOp: {
      type: "edr-simulated",
      chainType: "op",
    },
    cronosTestnet: {
      type: "http",
      chainType: "l1",
      url: "https://evm-t3.cronos.org", // RPC mặc định của Cronos Testnet
      accounts: [process.env.SEPOLIA_PRIVATE_KEY || ""], // Dùng chung Private Key cũ được
      //npx hardhat compile
      //npx hardhat ignition deploy ./ignition/modules/Lock.ts --network cronosTestnet
    },
    sepolia: {
      type: "http",
      chainType: "l1",
      // url: configVariable("SEPOLIA_RPC_URL"),
      // accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.SEPOLIA_PRIVATE_KEY
        ? [process.env.SEPOLIA_PRIVATE_KEY]
        : [],
        // npx hardhat ignition deploy ./ignition/modules/Lock.ts --network sepolia
    },
  },
});
