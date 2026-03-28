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
        settings: {
          viaIR: true,
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
      //npx hardhat compile --build-profile production
      production: {
        version: "0.8.28",
        settings: {
          viaIR: true,// Bật IR để tối ưu code tốt hơn, đặc biệt với các contract phức tạp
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
      accounts: [process.env.PRIVATE_KEY || ""], // Dùng chung Private Key cũ được
      //npx hardhat compile
      //npx hardhat verify --network cronosTestnet 0x6fa51D88D0B709B83515dbe41B52919622E49199 10

      //npx hardhat ignition deploy ./ignition/modules/Lock.ts --network cronosTestnet
    },
    sepolia: {
      type: "http",
      chainType: "l1",
      // url: configVariable("SEPOLIA_RPC_URL"),
      // accounts: [configVariable("PRIVATE_KEY")],
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY
        ? [process.env.PRIVATE_KEY]
        : [],
      // npx hardhat ignition deploy ./ignition/modules/Lock.ts --network sepolia
    },
  },
});
