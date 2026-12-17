// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";
import {AgentVault} from "../src/AgentVault.sol";

// ==========================================
// 01. REENTRANCY TEST CONTRACT
// ==========================================

contract ReentrantReceiver {
    AgentVault public immutable vault;

    uint256 public agentId;
    uint256 public attempts;
    bool public reentryBlocked;
    bytes4 public rejectionSelector;

    constructor(AgentVault vaultAddress) {
        vault = vaultAddress;
    }

    function register(AgentRegistry registry) external {
        agentId = registry.registerAgent("Security Probe", address(this), AgentRegistry.AgentRole.Security);
    }

    function fund() external payable {
        vault.deposit{value: msg.value}(agentId);
    }

    function startWithdrawal(uint256 amount) external {
        vault.withdraw(agentId, amount);
    }

    receive() external payable {
        if (attempts == 0) {
            attempts++;

            try vault.withdraw(agentId, 0.1 ether) {
                reentryBlocked = false;
            } catch (bytes memory reason) {
                reentryBlocked = true;

                if (reason.length >= 4) {
                    rejectionSelector = bytes4(reason);
                }
            }
        }
    }
}

// ==========================================
// 02. ETH REJECTION TEST CONTRACT
// ==========================================

contract RejectingReceiver {
    AgentVault public immutable vault;

    uint256 public agentId;

    constructor(AgentVault vaultAddress) {
        vault = vaultAddress;
    }

    function register(AgentRegistry registry) external {
        agentId = registry.registerAgent("Rejecting Receiver", address(this), AgentRegistry.AgentRole.Security);
    }

    function fund() external payable {
        vault.deposit{value: msg.value}(agentId);
    }

    function withdraw(uint256 amount) external {
        vault.withdraw(agentId, amount);
    }

    receive() external payable {
        revert("ETH rejected");
    }
}

// ==========================================
// 03. SECURITY TEST SUITE
// ==========================================

contract AgentVaultSecurityTest is Test {
    AgentRegistry internal registry;
    AgentVault internal vault;

    address internal owner = makeAddr("owner");
    address internal operator = makeAddr("operator");
    address internal stranger = makeAddr("stranger");

    function setUp() public {
        registry = new AgentRegistry();
        vault = new AgentVault(address(registry));

        vm.deal(address(this), 100 ether);
        vm.deal(owner, 100 ether);

        vm.startPrank(owner);

        registry.registerAgent("Atlas", operator, AgentRegistry.AgentRole.Research);

        vault.deposit{value: 1 ether}(1);

        vm.stopPrank();
    }

    // ==========================================
    // 04. REENTRANCY PROTECTION
    // ==========================================

    function test_ReentrantWithdrawalBlocked() public {
        ReentrantReceiver receiver = new ReentrantReceiver(vault);

        receiver.register(registry);
        receiver.fund{value: 1 ether}();

        uint256 id = receiver.agentId();

        receiver.startWithdrawal(0.2 ether);

        assertTrue(receiver.reentryBlocked());
        assertEq(receiver.attempts(), 1);

        assertEq(receiver.rejectionSelector(), AgentVault.Reentrancy.selector);

        assertEq(vault.getVault(id).balance, 0.8 ether);
        assertEq(address(receiver).balance, 0.2 ether);
        assertEq(vault.totalWithdrawn(), 0.2 ether);

        // The unrelated agent must remain unaffected.
        assertEq(vault.getVault(1).balance, 1 ether);

        assertEq(address(vault).balance, 1.8 ether);
        assertEq(vault.getTotalManagedCapital(), 1.8 ether);
    }

    // ==========================================
    // 05. FAILED TRANSFER ROLLBACK
    // ==========================================

    function test_FailedWithdrawalPreservesFunds() public {
        RejectingReceiver receiver = new RejectingReceiver(vault);

        receiver.register(registry);
        receiver.fund{value: 1 ether}();

        uint256 id = receiver.agentId();

        vm.expectRevert(AgentVault.TransferFailed.selector);

        receiver.withdraw(0.2 ether);

        assertEq(vault.getVault(id).balance, 1 ether);
        assertEq(vault.totalWithdrawn(), 0);
        assertEq(address(vault).balance, 2 ether);
        assertEq(vault.getTotalManagedCapital(), 2 ether);
    }

    // ==========================================
    // 06. EMERGENCY RECOVERY
    // ==========================================

    function test_OwnerCanWithdrawWhilePaused() public {
        vm.startPrank(owner);

        registry.pauseAgent(1);
        vault.withdraw(1, 0.2 ether);

        vm.stopPrank();

        assertEq(vault.getVault(1).balance, 0.8 ether);
        assertEq(vault.totalWithdrawn(), 0.2 ether);
    }

    // ==========================================
    // 07. INVALID REGISTRY
    // ==========================================

    function test_RevertZeroRegistry() public {
        vm.expectRevert(AgentVault.InvalidRegistry.selector);

        new AgentVault(address(0));
    }

    function test_RevertEOARegistry() public {
        vm.expectRevert(AgentVault.InvalidRegistry.selector);

        new AgentVault(stranger);
    }

    // ==========================================
    // 08. INVALID AGENT IDENTITIES
    // ==========================================

    function test_RevertZeroAgent() public {
        vm.expectRevert(AgentRegistry.AgentNotFound.selector);

        vault.deposit{value: 0.1 ether}(0);
    }

    function test_RevertUnknownAgentRead() public {
        vm.expectRevert(AgentRegistry.AgentNotFound.selector);

        vault.getVault(999);
    }

    // ==========================================
    // 09. DIRECT ETH TRANSFER
    // ==========================================

    function test_DirectETHTransferRejected() public {
        (bool success,) = address(vault).call{value: 0.1 ether}("");

        assertFalse(success);

        assertEq(address(vault).balance, 1 ether);
        assertEq(vault.getTotalManagedCapital(), 1 ether);
    }

    // ==========================================
    // 10. FUZZ WITHDRAWAL ACCOUNTING
    // ==========================================

    function testFuzz_WithdrawalConservesCapital(uint256 amount) public {
        amount = bound(amount, 1, 1 ether);

        vm.prank(owner);
        vault.withdraw(1, amount);

        assertEq(vault.getVault(1).balance, 1 ether - amount);

        assertEq(vault.totalWithdrawn(), amount);

        assertEq(vault.getTotalManagedCapital(), 1 ether - amount);

        assertEq(address(vault).balance, 1 ether - amount);
    }
}
