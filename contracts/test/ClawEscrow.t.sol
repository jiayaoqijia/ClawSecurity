// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/ClawEscrow.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockUSDC is ERC20 {
    constructor() ERC20("USD Coin", "USDC") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract ClawEscrowTest is Test {
    ClawEscrow public escrow;
    MockUSDC public usdc;

    address public owner = address(this);
    address public depositor = address(0xBEEF);

    bytes32 public fixId = keccak256("fix-001");
    uint256 public depositAmount = 100e6; // 100 USDC

    function setUp() public {
        usdc = new MockUSDC();
        escrow = new ClawEscrow(address(usdc));

        usdc.mint(depositor, depositAmount * 10);

        vm.prank(depositor);
        usdc.approve(address(escrow), type(uint256).max);
    }

    function test_deposit_and_release() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        (address dep, uint256 amt, bool released, bool refunded) = escrow.deposits(fixId);
        assertEq(dep, depositor);
        assertEq(amt, depositAmount);
        assertFalse(released);
        assertFalse(refunded);
        assertEq(usdc.balanceOf(address(escrow)), depositAmount);

        uint256 ownerBalBefore = usdc.balanceOf(owner);
        escrow.release(fixId);

        (, , bool releasedAfter,) = escrow.deposits(fixId);
        assertTrue(releasedAfter);
        assertEq(usdc.balanceOf(owner), ownerBalBefore + depositAmount);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_deposit_and_refund() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        uint256 depositorBalBefore = usdc.balanceOf(depositor);
        escrow.refund(fixId);

        (, , , bool refundedAfter) = escrow.deposits(fixId);
        assertTrue(refundedAfter);
        assertEq(usdc.balanceOf(depositor), depositorBalBefore + depositAmount);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_cannot_double_deposit() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        vm.prank(depositor);
        vm.expectRevert("Already deposited");
        escrow.deposit(fixId, depositAmount);
    }

    function test_only_owner_can_release() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        vm.prank(depositor);
        vm.expectRevert();
        escrow.release(fixId);
    }

    function test_only_owner_can_refund() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        vm.prank(depositor);
        vm.expectRevert();
        escrow.refund(fixId);
    }

    function test_cannot_release_after_released() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        escrow.release(fixId);

        vm.expectRevert("Invalid");
        escrow.release(fixId);
    }

    function test_cannot_refund_after_released() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        escrow.release(fixId);

        vm.expectRevert("Invalid");
        escrow.refund(fixId);
    }

    function test_cannot_release_after_refunded() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        escrow.refund(fixId);

        vm.expectRevert("Invalid");
        escrow.release(fixId);
    }

    function test_cannot_refund_after_refunded() public {
        vm.prank(depositor);
        escrow.deposit(fixId, depositAmount);

        escrow.refund(fixId);

        vm.expectRevert("Invalid");
        escrow.refund(fixId);
    }
}
