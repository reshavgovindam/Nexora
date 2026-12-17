// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";
import {AgentVault} from "../src/AgentVault.sol";

contract AgentVaultTest is Test {
    AgentRegistry internal registry;
    AgentVault internal vault;

    address internal owner = makeAddr("owner");
    address internal atlas = makeAddr("atlas");
    address internal nova = makeAddr("nova");
    address internal echo = makeAddr("echo");
    address internal attacker = makeAddr("attacker");

    function setUp() public {
        registry = new AgentRegistry();
        vault = new AgentVault(address(registry));

        vm.deal(owner, 100 ether);

        vm.startPrank(owner);

        registry.registerAgent("Atlas", atlas, AgentRegistry.AgentRole.Research);

        registry.registerAgent("Nova", nova, AgentRegistry.AgentRole.Compute);

        registry.registerAgent("Echo", echo, AgentRegistry.AgentRole.Data);

        vault.deposit{value: 1 ether}(1);
        vault.deposit{value: 0.75 ether}(2);
        vault.deposit{value: 0.5 ether}(3);

        vault.setSpendingLimit(1, 0.3 ether);
        vault.setSpendingLimit(2, 0.25 ether);
        vault.setSpendingLimit(3, 0.2 ether);

        vault.setRecipientPermission(1, 2, true);
        vault.setRecipientPermission(1, 3, true);

        vm.stopPrank();
    }

    // 01. INITIAL FINANCIAL STATE

    function test_InitialBalances() public view {
        assertEq(vault.getVault(1).balance, 1 ether);
        assertEq(vault.getVault(2).balance, 0.75 ether);
        assertEq(vault.getVault(3).balance, 0.5 ether);
    }

    function test_InitialManagedCapital() public view {
        assertEq(vault.getTotalManagedCapital(), 2.25 ether);
        assertEq(address(vault).balance, 2.25 ether);
    }

    function test_InitialSpendingLimit() public view {
        assertEq(vault.getRemainingBudget(1), 0.3 ether);
    }

    function test_InitialSettlementVolume() public view {
        assertEq(vault.totalSettlementVolume(), 0);
    }

    // 02. DEPOSITS

    function test_Deposit() public {
        vm.prank(owner);
        vault.deposit{value: 0.5 ether}(1);

        assertEq(vault.getVault(1).balance, 1.5 ether);
        assertEq(vault.totalDeposited(), 2.75 ether);
    }

    function test_RevertZeroDeposit() public {
        vm.expectRevert(AgentVault.InvalidAmount.selector);
        vault.deposit(1);
    }

    function test_RevertInvalidAgentDeposit() public {
        vm.deal(attacker, 1 ether);

        vm.startPrank(attacker);
        vm.expectRevert(AgentRegistry.AgentNotFound.selector);
        vault.deposit{value: 1 ether}(999);
        vm.stopPrank();
    }

    // 03. WITHDRAWALS

    function test_OwnerWithdrawal() public {
        uint256 beforeBalance = owner.balance;

        vm.prank(owner);
        vault.withdraw(1, 0.2 ether);

        assertEq(vault.getVault(1).balance, 0.8 ether);
        assertEq(owner.balance, beforeBalance + 0.2 ether);
        assertEq(vault.totalWithdrawn(), 0.2 ether);
    }

    function test_RevertOperatorWithdrawal() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.withdraw(1, 0.1 ether);
        vm.stopPrank();
    }

    function test_RevertAttackerWithdrawal() public {
        vm.startPrank(attacker);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.withdraw(1, 0.1 ether);
        vm.stopPrank();
    }

    function test_RevertExcessiveWithdrawal() public {
        vm.startPrank(owner);
        vm.expectRevert(AgentVault.InsufficientBalance.selector);
        vault.withdraw(1, 2 ether);
        vm.stopPrank();
    }

    function test_RevertZeroWithdrawal() public {
        vm.startPrank(owner);
        vm.expectRevert(AgentVault.InvalidAmount.selector);
        vault.withdraw(1, 0);
        vm.stopPrank();
    }

    // 04. PAYMENT SETTLEMENT

    function test_ExecutePayment() public {
        vm.prank(atlas);
        vault.executePayment(1, 2, 0.1 ether, "Compute service");

        assertEq(vault.getVault(1).balance, 0.9 ether);
        assertEq(vault.getVault(2).balance, 0.85 ether);
        assertEq(vault.getVault(1).totalSpent, 0.1 ether);
        assertEq(vault.totalSettlementVolume(), 0.1 ether);
    }

    function test_RevertUnauthorizedPayment() public {
        vm.startPrank(attacker);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.executePayment(1, 2, 0.1 ether, "Unauthorized");
        vm.stopPrank();
    }

    function test_RevertZeroPayment() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.InvalidAmount.selector);
        vault.executePayment(1, 2, 0, "Invalid");
        vm.stopPrank();
    }

    function test_RevertSelfPayment() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.SelfTransferNotAllowed.selector);
        vault.executePayment(1, 1, 0.1 ether, "Self payment");
        vm.stopPrank();
    }

    function test_RevertInsufficientBalance() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.InsufficientBalance.selector);
        vault.executePayment(1, 2, 2 ether, "Excessive");
        vm.stopPrank();
    }

    // 05. SPENDING POLICIES

    function test_RevertSpendingLimitExceeded() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.SpendingLimitExceeded.selector);
        vault.executePayment(1, 2, 0.4 ether, "Over budget");
        vm.stopPrank();
    }

    function test_CumulativeSpendingLimit() public {
        vm.startPrank(atlas);

        vault.executePayment(1, 2, 0.2 ether, "First service");

        vm.expectRevert(AgentVault.SpendingLimitExceeded.selector);
        vault.executePayment(1, 3, 0.2 ether, "Second service");

        vm.stopPrank();

        assertEq(vault.getRemainingBudget(1), 0.1 ether);
    }

    function test_ExactBudgetPayment() public {
        vm.prank(atlas);
        vault.executePayment(1, 2, 0.3 ether, "Full budget");

        assertEq(vault.getRemainingBudget(1), 0);
    }

    function test_RevertOperatorLimitChange() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.setSpendingLimit(1, 100 ether);
        vm.stopPrank();
    }

    function test_RevertLimitBelowTotalSpent() public {
        vm.prank(atlas);
        vault.executePayment(1, 2, 0.2 ether, "Service");

        vm.startPrank(owner);
        vm.expectRevert(AgentVault.InvalidSpendingLimit.selector);
        vault.setSpendingLimit(1, 0.1 ether);
        vm.stopPrank();
    }

    // 06. RECIPIENT AUTHORIZATION

    function test_RevertBlockedRecipient() public {
        vm.prank(owner);
        vault.setRecipientPermission(1, 2, false);

        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.RecipientNotAllowed.selector);
        vault.executePayment(1, 2, 0.1 ether, "Blocked");
        vm.stopPrank();
    }

    function test_RevertOperatorPermissionChange() public {
        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.setRecipientPermission(1, 2, false);
        vm.stopPrank();
    }

    // 07. EMERGENCY CONTROLS

    function test_PausedAgentCannotPay() public {
        vm.prank(owner);
        registry.pauseAgent(1);

        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.executePayment(1, 2, 0.1 ether, "Paused");
        vm.stopPrank();
    }

    function test_ResumedAgentCanPay() public {
        vm.startPrank(owner);
        registry.pauseAgent(1);
        registry.resumeAgent(1);
        vm.stopPrank();

        vm.prank(atlas);
        vault.executePayment(1, 2, 0.1 ether, "Resumed");

        assertEq(vault.getVault(1).balance, 0.9 ether);
    }

    function test_OldOperatorCannotPayAfterRotation() public {
        vm.prank(owner);
        registry.updateOperator(1, echo);

        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.Unauthorized.selector);
        vault.executePayment(1, 2, 0.1 ether, "Old operator");
        vm.stopPrank();
    }

    // 08. FINANCIAL CONSERVATION

    function test_PaymentConservesCapital() public {
        uint256 beforeCapital = vault.getTotalManagedCapital();

        vm.prank(atlas);
        vault.executePayment(1, 2, 0.1 ether, "Compute");

        uint256 sum = vault.getVault(1).balance + vault.getVault(2).balance + vault.getVault(3).balance;

        assertEq(sum, beforeCapital);
        assertEq(address(vault).balance, beforeCapital);
    }

    function test_WithdrawalAccounting() public {
        vm.prank(owner);
        vault.withdraw(1, 0.2 ether);

        assertEq(vault.getTotalManagedCapital(), 2.05 ether);
        assertEq(address(vault).balance, 2.05 ether);
    }

    // 09. FUZZ TESTING

    function testFuzz_PaymentConservesCapital(uint256 amount) public {
        amount = bound(amount, 1, 0.3 ether);

        vm.prank(atlas);
        vault.executePayment(1, 2, amount, "Fuzz payment");

        assertEq(vault.getVault(1).balance, 1 ether - amount);
        assertEq(vault.getVault(2).balance, 0.75 ether + amount);
        assertEq(vault.getTotalManagedCapital(), 2.25 ether);
        assertEq(address(vault).balance, 2.25 ether);
    }

    function testFuzz_RejectOverBudget(uint256 amount) public {
        amount = bound(amount, 0.3 ether + 1, 1 ether);

        vm.startPrank(atlas);
        vm.expectRevert(AgentVault.SpendingLimitExceeded.selector);
        vault.executePayment(1, 2, amount, "Over budget");
        vm.stopPrank();

        assertEq(vault.getVault(1).balance, 1 ether);
        assertEq(vault.totalSettlementVolume(), 0);
    }
}
