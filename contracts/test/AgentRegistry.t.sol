// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";

contract AgentRegistryTest is Test {
    AgentRegistry internal registry;

    address internal owner = makeAddr("owner");
    address internal operator = makeAddr("operator");
    address internal attacker = makeAddr("attacker");
    address internal newOperator = makeAddr("newOperator");

    function setUp() public {
        registry = new AgentRegistry();
    }

    function registerAtlas() internal {
        vm.prank(owner);

        registry.registerAgent("Atlas", operator, AgentRegistry.AgentRole.Research);
    }

    // ==========================================
    // 01. AGENT REGISTRATION
    // ==========================================

    function test_InitialAgentCount() public view {
        assertEq(registry.agentCount(), 0);
    }

    function test_RegisterAgent() public {
        registerAtlas();

        assertEq(registry.agentCount(), 1);

        AgentRegistry.Agent memory agent = registry.getAgent(1);

        assertEq(agent.name, "Atlas");
        assertEq(agent.owner, owner);
        assertEq(agent.operator, operator);
    }

    function test_AgentStartsActive() public {
        registerAtlas();

        AgentRegistry.Agent memory agent = registry.getAgent(1);

        assertEq(uint256(agent.status), uint256(AgentRegistry.AgentStatus.Active));
    }

    function test_AgentRole() public {
        registerAtlas();

        AgentRegistry.Agent memory agent = registry.getAgent(1);

        assertEq(uint256(agent.role), uint256(AgentRegistry.AgentRole.Research));
    }

    function test_RegisterMultipleAgents() public {
        registerAtlas();

        vm.prank(owner);

        registry.registerAgent("Nova", newOperator, AgentRegistry.AgentRole.Compute);

        assertEq(registry.agentCount(), 2);

        AgentRegistry.Agent memory agent = registry.getAgent(2);

        assertEq(agent.name, "Nova");
    }

    // ==========================================
    // 02. INPUT VALIDATION
    // ==========================================

    function test_RevertEmptyName() public {
        vm.expectRevert();

        registry.registerAgent("", operator, AgentRegistry.AgentRole.Research);
    }

    function test_RevertLongName() public {
        string memory longName = string(new bytes(65));

        vm.expectRevert();

        registry.registerAgent(longName, operator, AgentRegistry.AgentRole.Research);
    }

    function test_RevertZeroOperator() public {
        vm.expectRevert();

        registry.registerAgent("Atlas", address(0), AgentRegistry.AgentRole.Research);
    }

    function test_RevertNonexistentAgent() public {
        vm.expectRevert();

        registry.getAgent(999);
    }

    // ==========================================
    // 03. OPERATOR AUTHORIZATION
    // ==========================================

    function test_AuthorizedOperator() public {
        registerAtlas();

        assertTrue(registry.isAuthorizedOperator(1, operator));
    }

    function test_UnauthorizedOperator() public {
        registerAtlas();

        assertFalse(registry.isAuthorizedOperator(1, attacker));
    }

    function test_UpdateOperator() public {
        registerAtlas();

        vm.prank(owner);
        registry.updateOperator(1, newOperator);

        assertTrue(registry.isAuthorizedOperator(1, newOperator));

        assertFalse(registry.isAuthorizedOperator(1, operator));
    }

    function test_RevertUnauthorizedOperatorUpdate() public {
        registerAtlas();

        vm.prank(attacker);
        vm.expectRevert();

        registry.updateOperator(1, attacker);
    }

    function test_RevertZeroOperatorUpdate() public {
        registerAtlas();

        vm.prank(owner);
        vm.expectRevert();

        registry.updateOperator(1, address(0));
    }

    // ==========================================
    // 04. EMERGENCY SECURITY
    // ==========================================

    function test_PauseAgent() public {
        registerAtlas();

        vm.prank(owner);
        registry.pauseAgent(1);

        AgentRegistry.Agent memory agent = registry.getAgent(1);

        assertEq(uint256(agent.status), uint256(AgentRegistry.AgentStatus.Paused));
    }

    function test_PausedAgentBlocksOperator() public {
        registerAtlas();

        vm.prank(owner);
        registry.pauseAgent(1);

        assertFalse(registry.isAuthorizedOperator(1, operator));
    }

    function test_ResumeAgent() public {
        registerAtlas();

        vm.startPrank(owner);

        registry.pauseAgent(1);
        registry.resumeAgent(1);

        vm.stopPrank();

        assertTrue(registry.isAuthorizedOperator(1, operator));
    }

    function test_RevertUnauthorizedPause() public {
        registerAtlas();

        vm.prank(attacker);
        vm.expectRevert();

        registry.pauseAgent(1);
    }

    function test_RevertUnauthorizedResume() public {
        registerAtlas();

        vm.prank(owner);
        registry.pauseAgent(1);

        vm.prank(attacker);
        vm.expectRevert();

        registry.resumeAgent(1);
    }

    function test_RevertDoublePause() public {
        registerAtlas();

        vm.startPrank(owner);

        registry.pauseAgent(1);

        vm.expectRevert();
        registry.pauseAgent(1);

        vm.stopPrank();
    }

    function test_RevertResumeActiveAgent() public {
        registerAtlas();

        vm.prank(owner);
        vm.expectRevert();

        registry.resumeAgent(1);
    }

    function test_OperatorCannotPauseAgent() public {
        registerAtlas();

        vm.prank(operator);
        vm.expectRevert();

        registry.pauseAgent(1);
    }
}
