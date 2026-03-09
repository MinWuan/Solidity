import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("Mytoken", (m) => {
    const test = m.contract("Mytoken")
    return {test}
})