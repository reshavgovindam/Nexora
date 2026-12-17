// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";
import {AgentVault} from "../src/AgentVault.sol";

contract DeployNexora is Script {
    address constant OWNER =
        0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;

    address constant ATLAS =
        0x70997970C51812dc3A010C7d01b50e0d17dc79C8;

    address constant NOVA =
        0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC;

    address constant ECHO =
        0x90F79bf6EB2c4f870365E785982E1f101E93b906;

    function run() external {
        require(block.chainid == 31337, "Local chain only");

        vm.startBroadcast(OWNER);

        AgentRegistry registry = new AgentRegistry();

        uint256 atlas = registry.registerAgent(
            "Atlas", ATLAS, AgentRegistry.AgentRole.Research
        );

        uint256 nova = registry.registerAgent(
            "Nova", NOVA, AgentRegistry.AgentRole.Compute
        );

        uint256 echo = registry.registerAgent(
            "Echo", ECHO, AgentRegistry.AgentRole.Data
        );

        AgentVault vault = new AgentVault(address(registry));

        vault.deposit{value: 1 ether}(atlas);
        vault.deposit{value: 0.75 ether}(nova);
        vault.deposit{value: 0.5 ether}(echo);

        vault.setSpendingLimit(atlas, 0.3 ether);
        vault.setSpendingLimit(nova, 0.3 ether);
        vault.setSpendingLimit(echo, 0.2 ether);

        for (uint256 sender = 1; sender <= 3; sender++) {
            for (uint256 recipient = 1; recipient <= 3; recipient++) {
                if (sender != recipient) {
                    vault.setRecipientPermission(
                        sender, recipient, true
                    );
                }
            }
        }

        vm.stopBroadcast();

        require(registry.agentCount() == 3, "Agent count mismatch");

        require(
            vault.getTotalManagedCapital() == 2.25 ether,
            "Capital mismatch"
        );

        require(
            vault.totalSettlementVolume() == 0,
            "Unexpected settlements"
        );

        console2.log("NEXORA DEPLOYMENT");
        console2.log("Registry:", address(registry));
        console2.log("Vault:", address(vault));
        console2.log("Agents:", registry.agentCount());
        console2.log("Managed capital:", vault.getTotalManagedCapital());
    }
}
