// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title SimpleStaking
 * @notice Hợp đồng Staking đơn giản: người dùng gửi CRO (native token) vào stake,
 *         nhận phần thưởng theo tỷ lệ APR cố định, có thể rút thưởng và unstake bất kỳ lúc nào.
 * @dev Triển khai trên Cronos Testnet
 *      Deploy: npx hardhat ignition deploy ./ignition/modules/SimpleStaking.ts --network cronosTestnet
 */
contract SimpleStaking {
    // ===================== STATE VARIABLES =====================

    address public owner;

    /// @notice Tỷ lệ thưởng mỗi giây (tính theo đơn vị 1e18 = 100%)
    /// Ví dụ: APR 10% / năm => rewardRatePerSecond = 10e18 / 100 / 365 / 86400
    uint256 public rewardRatePerSecond; // wei reward / wei staked / giây

    uint256 public totalStaked;

    struct StakeInfo {
        uint256 amount;          // Số CRO đã stake (wei)
        uint256 stakedAt;        // Thời điểm stake lần cuối (unix timestamp)
        uint256 pendingReward;   // Phần thưởng tích lũy chưa claim
    }

    mapping(address => StakeInfo) public stakes;

    // ===================== EVENTS =====================

    event Staked(address indexed user, uint256 amount, uint256 timestamp);
    event Unstaked(address indexed user, uint256 amount, uint256 timestamp);
    event RewardClaimed(address indexed user, uint256 reward, uint256 timestamp);
    event RewardRateUpdated(uint256 oldRate, uint256 newRate);
    event FundsDeposited(address indexed from, uint256 amount);

    // ===================== MODIFIERS =====================

    modifier onlyOwner() {
        require(msg.sender == owner, "SimpleStaking: khong phai chu so huu");
        _;
    }

    modifier hasStaked() {
        require(stakes[msg.sender].amount > 0, "SimpleStaking: ban chua stake");
        _;
    }

    // ===================== CONSTRUCTOR =====================

    /**
     * @param _annualRewardPercent Tỷ lệ thưởng hàng năm (ví dụ: 10 = 10% APR)
     */
    constructor(uint256 _annualRewardPercent) payable {
        require(_annualRewardPercent > 0 && _annualRewardPercent <= 1000,
            "SimpleStaking: APR phai trong khoang 1-1000%");
        owner = msg.sender;

        // Tính rewardRatePerSecond từ APR
        // rewardRate = APR% / 100 / (365 * 86400) tính theo 1e18 precision
        rewardRatePerSecond = (_annualRewardPercent * 1e18) / 100 / (365 * 86400);
    }

    // ===================== STAKE =====================

    /**
     * @notice Stake CRO vào hợp đồng.
     *         Nếu đã stake trước, cộng dồn thưởng cũ rồi mới stake thêm.
     */
    function stake() external payable {
        require(msg.value > 0, "SimpleStaking: phai gui CRO de stake");

        StakeInfo storage info = stakes[msg.sender];

        // Cộng dồn reward cũ trước khi cập nhật số dư
        if (info.amount > 0) {
            info.pendingReward += _calculateReward(msg.sender);
        }

        info.amount += msg.value;
        info.stakedAt = block.timestamp;
        totalStaked += msg.value;

        emit Staked(msg.sender, msg.value, block.timestamp);
    }

    // ===================== UNSTAKE =====================

    /**
     * @notice Rút toàn bộ số CRO đã stake.
     *         Reward tích lũy vẫn được giữ lại, có thể claim riêng.
     */
    function unstake() external hasStaked {
        StakeInfo storage info = stakes[msg.sender];

        // Cộng dồn reward trước khi unstake
        info.pendingReward += _calculateReward(msg.sender);

        uint256 amount = info.amount;
        totalStaked -= amount;
        info.amount = 0;
        info.stakedAt = 0;

        // Trả CRO về cho người dùng
        payable(msg.sender).transfer(amount);

        emit Unstaked(msg.sender, amount, block.timestamp);
    }

    /**
     * @notice Rút một phần CRO đã stake.
     * @param _amount Số CRO (wei) muốn rút
     */
    function unstakePartial(uint256 _amount) external hasStaked {
        StakeInfo storage info = stakes[msg.sender];
        require(_amount > 0 && _amount <= info.amount,
            "SimpleStaking: so luong khong hop le");

        // Cộng dồn reward trước khi rút
        info.pendingReward += _calculateReward(msg.sender);
        info.stakedAt = block.timestamp;

        info.amount -= _amount;
        totalStaked -= _amount;

        payable(msg.sender).transfer(_amount);

        emit Unstaked(msg.sender, _amount, block.timestamp);
    }

    // ===================== CLAIM REWARD =====================

    /**
     * @notice Nhận phần thưởng tích lũy (không unstake vốn).
     */
    function claimReward() external {
        StakeInfo storage info = stakes[msg.sender];

        uint256 reward = info.pendingReward;
        if (info.amount > 0) {
            reward += _calculateReward(msg.sender);
            info.stakedAt = block.timestamp;
        }

        require(reward > 0, "SimpleStaking: khong co reward de nhan");
        require(address(this).balance >= info.amount + reward,
            "SimpleStaking: hop dong khong du tien tra thuong");

        info.pendingReward = 0;

        payable(msg.sender).transfer(reward);

        emit RewardClaimed(msg.sender, reward, block.timestamp);
    }

    // ===================== VIEW FUNCTIONS =====================

    /**
     * @notice Xem tổng phần thưởng hiện tại (pending + đang tích lũy)
     * @param _user Địa chỉ người dùng cần xem
     * @return Tổng reward (wei)
     */
    function getPendingReward(address _user) external view returns (uint256) {
        StakeInfo storage info = stakes[_user];
        return info.pendingReward + _calculateReward(_user);
    }

    /**
     * @notice Xem thông tin stake của người dùng
     */
    function getStakeInfo(address _user)
        external
        view
        returns (
            uint256 stakedAmount,
            uint256 pendingReward,
            uint256 stakedDuration,
            uint256 currentAPRPercent
        )
    {
        StakeInfo storage info = stakes[_user];
        stakedAmount = info.amount;
        pendingReward = info.pendingReward + _calculateReward(_user);
        stakedDuration = (info.stakedAt > 0)
            ? block.timestamp - info.stakedAt
            : 0;
        currentAPRPercent = (rewardRatePerSecond * 365 * 86400 * 100) / 1e18;
    }

    /**
     * @notice Xem số dư quỹ thưởng trong hợp đồng (ngoài phần đã stake)
     */
    function getRewardPool() external view returns (uint256) {
        if (address(this).balance >= totalStaked) {
            return address(this).balance - totalStaked;
        }
        return 0;
    }

    // ===================== OWNER FUNCTIONS =====================

    /**
     * @notice Chủ hợp đồng nạp CRO để trả thưởng
     */
    function depositRewardFunds() external payable onlyOwner {
        require(msg.value > 0, "SimpleStaking: so tien phai > 0");
        emit FundsDeposited(msg.sender, msg.value);
    }

    /**
     * @notice Cập nhật tỷ lệ APR
     * @param _newAnnualPercent APR mới (1-1000)
     */
    function setRewardRate(uint256 _newAnnualPercent) external onlyOwner {
        require(_newAnnualPercent > 0 && _newAnnualPercent <= 1000,
            "SimpleStaking: APR phai trong khoang 1-1000%");
        uint256 oldRate = rewardRatePerSecond;
        rewardRatePerSecond = (_newAnnualPercent * 1e18) / 100 / (365 * 86400);
        emit RewardRateUpdated(oldRate, rewardRatePerSecond);
    }

    /**
     * @notice Rút toàn bộ quỹ thưởng dư (không rút phần vốn của người stake)
     */
    function withdrawRewardSurplus() external onlyOwner {
        uint256 surplus = address(this).balance > totalStaked
            ? address(this).balance - totalStaked
            : 0;
        require(surplus > 0, "SimpleStaking: khong co surplus de rut");
        payable(owner).transfer(surplus);
    }

    /**
     * @notice Chuyển quyền sở hữu hợp đồng
     */
    function transferOwnership(address _newOwner) external onlyOwner {
        require(_newOwner != address(0), "SimpleStaking: dia chi moi khong hop le");
        owner = _newOwner;
    }

    // ===================== INTERNAL =====================

    /**
     * @dev Tính phần thưởng từ lần stake cuối đến hiện tại
     */
    function _calculateReward(address _user) internal view returns (uint256) {
        StakeInfo storage info = stakes[_user];
        if (info.amount == 0 || info.stakedAt == 0) return 0;

        uint256 duration = block.timestamp - info.stakedAt;
        // reward = amount * rewardRatePerSecond * duration / 1e18
        return (info.amount * rewardRatePerSecond * duration) / 1e18;
    }

    // Nhận CRO trực tiếp (fallback)
    receive() external payable {}
}
