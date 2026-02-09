// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract ClawEscrow is Ownable {
    IERC20 public immutable usdc;

    struct Deposit {
        address depositor;
        uint256 amount;
        bool released;
        bool refunded;
    }

    mapping(bytes32 => Deposit) public deposits;

    event Deposited(bytes32 indexed fixId, address indexed depositor, uint256 amount);
    event Released(bytes32 indexed fixId, uint256 amount);
    event Refunded(bytes32 indexed fixId, uint256 amount);

    constructor(address _usdc) Ownable(msg.sender) {
        usdc = IERC20(_usdc);
    }

    function deposit(bytes32 fixId, uint256 amount) external {
        require(deposits[fixId].amount == 0, "Already deposited");
        require(usdc.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        deposits[fixId] = Deposit(msg.sender, amount, false, false);
        emit Deposited(fixId, msg.sender, amount);
    }

    function release(bytes32 fixId) external onlyOwner {
        Deposit storage d = deposits[fixId];
        require(d.amount > 0 && !d.released && !d.refunded, "Invalid");
        d.released = true;
        require(usdc.transfer(owner(), d.amount), "Transfer failed");
        emit Released(fixId, d.amount);
    }

    function refund(bytes32 fixId) external onlyOwner {
        Deposit storage d = deposits[fixId];
        require(d.amount > 0 && !d.released && !d.refunded, "Invalid");
        d.refunded = true;
        require(usdc.transfer(d.depositor, d.amount), "Transfer failed");
        emit Refunded(fixId, d.amount);
    }
}
