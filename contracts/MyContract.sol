// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract MyContract {
    string public message;
    address public owner;

    // Sự kiện để theo dõi trên Blockchain
    event MessageUpdated(string newMessage);

    constructor(string memory _initialMessage) payable {
        message = _initialMessage;
        owner = msg.sender; // Người deploy sẽ là chủ sở hữu
    }

    // Hàm cập nhật tin nhắn
    function updateMessage(string memory _newMessage) public {
        message = _newMessage;
        emit MessageUpdated(_newMessage);
    }

    // Hàm rút tiền (nếu bạn có gửi ETH vào hợp đồng khi deploy)
    function withdraw() public {
        require(msg.sender == owner, "Chi chu so huu moi co quyen rut tien");
        payable(owner).transfer(address(this).balance);
    }

    // Hàm xem số dư của hợp đồng
    function getBalance() public view returns (uint256) {
        return address(this).balance;
    }
}