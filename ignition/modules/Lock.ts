import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("MyContractModule", (m) => {
  // Truyền tin nhắn ban đầu là "Hello Sepolia!"
  const myContract = m.contract("MyContract", ["Hello Sepolia!"]);

  return { myContract };
});