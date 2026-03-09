# Solidity2 - Dự án Smart Contract

Dự án phát triển Smart Contract sử dụng Hardhat, TypeScript và ethers.js. Dự án hỗ trợ triển khai lên nhiều mạng blockchain khác nhau bao gồm Sepolia Testnet và Cronos Testnet.

## 📋 Mục lục

- [Yêu cầu hệ thống](#yêu-cầu-hệ-thống)
- [Cài đặt](#cài-đặt)
- [Cấu hình](#cấu-hình)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Các lệnh sử dụng](#các-lệnh-sử-dụng)
- [Triển khai Smart Contract](#triển-khai-smart-contract)
- [Chạy Tests](#chạy-tests)
- [Mạng Blockchain được hỗ trợ](#mạng-blockchain-được-hỗ-trợ)

## 🔧 Yêu cầu hệ thống

Trước khi bắt đầu, đảm bảo máy tính của bạn đã cài đặt:

- **Node.js**: phiên bản 18.x trở lên ([Tải về](https://nodejs.org/))
- **npm** hoặc **yarn**: npm đi kèm với Node.js
- **Git**: để clone repository ([Tải về](https://git-scm.com/))
- **Ví crypto**: MetaMask hoặc ví tương tự để lấy private key

## 📦 Cài đặt

### Bước 1: Clone repository

```bash
git clone <repository-url>
cd solidity2
```

### Bước 2: Cài đặt dependencies

Sử dụng npm:

```bash
npm install
```

Hoặc sử dụng yarn:

```bash
yarn install
```

### Bước 3: Đợi quá trình cài đặt hoàn tất

Quá trình này sẽ cài đặt tất cả các package cần thiết bao gồm:
- Hardhat và các plugin
- ethers.js
- OpenZeppelin Contracts
- TypeScript và type definitions
- Chai để testing

## ⚙️ Cấu hình

### Tạo file .env

Tạo file `.env` trong thư mục gốc của dự án và thêm các biến môi trường sau:

```env
# Private Key của ví (QUAN TRỌNG: Không chia sẻ với ai!)
SEPOLIA_PRIVATE_KEY=your_private_key_here

# RPC URL của các mạng
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/your_api_key
# hoặc sử dụng Infura: https://sepolia.infura.io/v3/your_api_key

# Etherscan API Key (để verify contract)
ETHERSCAN_API_KEY=your_etherscan_api_key_here
```

### Lấy Private Key từ MetaMask

1. Mở MetaMask
2. Click vào menu (3 chấm) → Account details
3. Click "Export Private Key"
4. Nhập mật khẩu MetaMask
5. Copy private key (⚠️ KHÔNG BAO GIỜ chia sẻ private key!)

### Lấy RPC URL

**Alchemy (Khuyến nghị):**
1. Đăng ký tài khoản tại [alchemy.com](https://www.alchemy.com/)
2. Tạo một app mới, chọn network Sepolia
3. Copy HTTPS URL

**Infura:**
1. Đăng ký tài khoản tại [infura.io](https://infura.io/)
2. Tạo project mới
3. Copy endpoint URL cho Sepolia

### Lấy Etherscan API Key

1. Đăng ký tại [etherscan.io](https://etherscan.io/register)
2. Vào API-KEYs → Add → Tạo key mới
3. Copy API key

## 📁 Cấu trúc thư mục

```
solidity2/
├── contracts/              # Smart contracts
│   ├── Counter.sol        # Contract đếm số
│   ├── MyContract.sol     # Contract tùy chỉnh
│   ├── Mytoken.sol        # Token contract
│   └── Counter.t.sol      # Contract test
├── ignition/              # Deployment scripts
│   └── modules/
│       ├── Counter.ts     # Deploy script cho Counter
│       ├── Lock.ts        # Deploy script cho Lock
│       └── Mytoken.ts     # Deploy script cho Mytoken
├── test/                  # Test files
│   └── Counter.ts         # Tests cho Counter contract
├── scripts/               # Utility scripts
├── artifacts/             # Compiled contracts (tự động tạo)
├── cache/                 # Hardhat cache (tự động tạo)
├── types/                 # TypeScript types (tự động tạo)
├── hardhat.config.ts      # Cấu hình Hardhat
├── tsconfig.json          # Cấu hình TypeScript
├── package.json           # Dependencies
└── .env                   # Biến môi trường (TỰ TẠO)
```

## 🚀 Các lệnh sử dụng

### Compile Smart Contracts

Biên dịch tất cả các smart contracts:

```bash
npx hardhat compile
```

### Chạy Tests

Chạy tất cả test cases:

```bash
npx hardhat test
```

Chạy test cụ thể:

```bash
npx hardhat test test/Counter.ts
```

Chạy test với gas report:

```bash
REPORT_GAS=true npx hardhat test
```

### Khởi động Local Node

Chạy một local Ethereum node:

```bash
npx hardhat node
```

### Console

Mở Hardhat console để tương tác:

```bash
npx hardhat console --network localhost
```

### Clean

Xóa cache và artifacts:

```bash
npx hardhat clean
```

## 🌐 Triển khai Smart Contract

### Triển khai lên Local Network

1. Khởi động local node trong một terminal:
```bash
npx hardhat node
```

2. Trong terminal khác, deploy contract:
```bash
npx hardhat ignition deploy ./ignition/modules/Counter.ts --network localhost
```

### Triển khai lên Sepolia Testnet

1. Đảm bảo đã cấu hình `.env` đúng
2. Đảm bảo ví có đủ ETH testnet ([Faucet](https://sepoliafaucet.com/))
3. Deploy:

```bash
npx hardhat ignition deploy ./ignition/modules/Counter.ts --network sepolia
```

### Triển khai lên Cronos Testnet

1. Lấy TCRO testnet từ [Cronos Faucet](https://cronos.org/faucet)
2. Deploy:

```bash
npx hardhat ignition deploy ./ignition/modules/Counter.ts --network cronosTestnet
```

### Verify Contract trên Etherscan

Sau khi deploy lên testnet/mainnet, verify contract:

```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

Ví dụ:
```bash
npx hardhat verify --network sepolia 0x1234567890abcdef1234567890abcdef12345678
```

## 🧪 Chạy Tests

### Test cơ bản

```bash
npx hardhat test
```

### Test với coverage

```bash
npx hardhat coverage
```

### Test một file cụ thể

```bash
npx hardhat test test/Counter.ts
```

### Test với verbose output

```bash
npx hardhat test --verbose
```

## 🌍 Mạng Blockchain được hỗ trợ

### 1. Hardhat Local Network

- **Network Name**: `hardhatMainnet`, `hardhatOp`
- **Sử dụng**: Development và testing local
- **Không cần**: Private key, RPC URL
- **Khởi động**: `npx hardhat node`

### 2. Sepolia Testnet

- **Network Name**: `sepolia`
- **Chain ID**: 11155111
- **RPC URL**: Cấu hình trong `.env`
- **Explorer**: [https://sepolia.etherscan.io](https://sepolia.etherscan.io)
- **Faucet**: [https://sepoliafaucet.com](https://sepoliafaucet.com)

### 3. Cronos Testnet

- **Network Name**: `cronosTestnet`
- **RPC URL**: `https://evm-t3.cronos.org`
- **Chain ID**: 338
- **Explorer**: [https://explorer.cronos.org/testnet](https://explorer.cronos.org/testnet)
- **Faucet**: [https://cronos.org/faucet](https://cronos.org/faucet)

## 📝 Ví dụ sử dụng

### Tạo Smart Contract mới

1. Tạo file contract trong `contracts/`:
```solidity
// contracts/MyNewContract.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract MyNewContract {
    uint256 public value;
    
    function setValue(uint256 _value) public {
        value = _value;
    }
}
```

2. Tạo deployment script trong `ignition/modules/`:
```typescript
// ignition/modules/MyNewContract.ts
import { buildModule } from "@nomicfoundation/hardhat-ignition";

export default buildModule("MyNewContractModule", (m) => {
  const myNewContract = m.contract("MyNewContract");
  return { myNewContract };
});
```

3. Compile và deploy:
```bash
npx hardhat compile
npx hardhat ignition deploy ./ignition/modules/MyNewContract.ts --network sepolia
```

## ⚠️ Lưu ý quan trọng

1. **KHÔNG BAO GIỜ** commit file `.env` lên Git
2. **KHÔNG BAO GIỜ** chia sẻ private key với ai
3. Luôn test kỹ trên testnet trước khi deploy lên mainnet
4. Đảm bảo có đủ gas token khi deploy
5. Backup private key ở nơi an toàn
6. Sử dụng ví test riêng cho development, không dùng ví chính

## 🔐 Bảo mật

- File `.env` đã được thêm vào `.gitignore`
- Không hardcode private key trong code
- Sử dụng hardware wallet cho mainnet deployment
- Audit smart contract trước khi deploy production

## 🐛 Troubleshooting

### Lỗi "insufficient funds"
- Đảm bảo ví có đủ ETH/token để trả gas fee
- Lấy testnet token từ faucet

### Lỗi "nonce too high"
- Reset account trong MetaMask: Settings → Advanced → Reset Account

### Lỗi compile
- Chạy `npx hardhat clean`
- Xóa thư mục `artifacts/` và `cache/`
- Chạy lại `npx hardhat compile`

### Lỗi "Module not found"
- Xóa `node_modules/` và `package-lock.json`
- Chạy lại `npm install`

## 📚 Tài liệu tham khảo

- [Hardhat Documentation](https://hardhat.org/docs)
- [ethers.js Documentation](https://docs.ethers.org/)
- [Solidity Documentation](https://docs.soliditylang.org/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)

## 📧 Liên hệ & Hỗ trợ

Nếu gặp vấn đề, vui lòng tạo issue trên GitHub repository.

## 📄 License

ISC

---

**Chúc bạn code vui vẻ! 🚀**
