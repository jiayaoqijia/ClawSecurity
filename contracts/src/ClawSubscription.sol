// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract ClawSubscription is Ownable {
    IERC20 public immutable usdc;

    struct Sub {
        address subscriber;
        uint256 monthlyAmount;
        uint256 paidUntil;
        bool active;
    }

    mapping(bytes32 => Sub) public subscriptions;

    event Subscribed(bytes32 indexed userId, address indexed subscriber, uint256 amount, uint8 months);
    event Renewed(bytes32 indexed userId, uint8 months);
    event Canceled(bytes32 indexed userId);

    constructor(address _usdc) Ownable(msg.sender) {
        usdc = IERC20(_usdc);
    }

    function subscribe(bytes32 userId, uint256 amount, uint8 months) external {
        require(months > 0 && months <= 12, "Invalid months");
        require(amount > 0, "Invalid amount");
        require(!subscriptions[userId].active, "Already subscribed");

        uint256 total = amount * months;
        require(usdc.transferFrom(msg.sender, address(this), total), "Transfer failed");

        subscriptions[userId] = Sub({
            subscriber: msg.sender,
            monthlyAmount: amount,
            paidUntil: block.timestamp + (uint256(months) * 30 days),
            active: true
        });

        emit Subscribed(userId, msg.sender, amount, months);
    }

    function renew(bytes32 userId, uint8 months) external {
        require(months > 0 && months <= 12, "Invalid months");
        Sub storage sub = subscriptions[userId];
        require(sub.active, "Not subscribed");

        uint256 total = sub.monthlyAmount * months;
        require(usdc.transferFrom(msg.sender, address(this), total), "Transfer failed");

        uint256 base = sub.paidUntil > block.timestamp ? sub.paidUntil : block.timestamp;
        sub.paidUntil = base + (uint256(months) * 30 days);

        emit Renewed(userId, months);
    }

    function cancel(bytes32 userId) external {
        Sub storage sub = subscriptions[userId];
        require(sub.active, "Not subscribed");
        require(msg.sender == sub.subscriber || msg.sender == owner(), "Unauthorized");

        sub.active = false;
        emit Canceled(userId);
    }

    function withdraw(uint256 amount) external onlyOwner {
        require(usdc.transfer(owner(), amount), "Transfer failed");
    }
}
