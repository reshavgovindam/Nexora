// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AgentRegistry} from "./AgentRegistry.sol";

contract AgentVault {
    // ==========================================
    // 01. REGISTRY CONNECTION
    // ==========================================

    AgentRegistry public immutable registry;

    // ==========================================
    // 02. FINANCIAL DATA STRUCTURE
    // ==========================================

    struct Vault {
        uint256 balance;
        uint256 spendingLimit;
        uint256 totalSpent;
    }

    mapping(uint256 => Vault) private vaults;

    mapping(uint256 => mapping(uint256 => bool)) private allowedRecipients;

    uint256 public totalDeposited;
    uint256 public totalWithdrawn;
    uint256 public totalSettlementVolume;

    uint256 private locked = 1;

    // ==========================================
    // 03. CUSTOM ERRORS
    // ==========================================

    error InvalidRegistry();
    error Unauthorized();
    error InvalidAmount();
    error InsufficientBalance();
    error SpendingLimitExceeded();
    error RecipientNotAllowed();
    error SelfTransferNotAllowed();
    error TransferFailed();
    error Reentrancy();
    error InvalidSpendingLimit();

    // ==========================================
    // 04. EVENTS
    // ==========================================

    event Deposited(uint256 indexed agentId, address indexed depositor, uint256 amount);

    event Withdrawn(uint256 indexed agentId, address indexed owner, uint256 amount);

    event SpendingLimitUpdated(uint256 indexed agentId, uint256 previousLimit, uint256 newLimit);

    event RecipientPermissionUpdated(uint256 indexed agentId, uint256 indexed recipientId, bool allowed);

    event PaymentSettled(
        uint256 indexed senderId, uint256 indexed recipientId, address indexed operator, uint256 amount, string purpose
    );

    // ==========================================
    // 05. CONSTRUCTOR
    // ==========================================

    constructor(address registryAddress) {
        if (registryAddress.code.length == 0) {
            revert InvalidRegistry();
        }

        registry = AgentRegistry(registryAddress);
    }

    // ==========================================
    // 06. SECURITY MODIFIERS
    // ==========================================

    modifier onlyAgentOwner(uint256 agentId) {
        AgentRegistry.Agent memory agent = registry.getAgent(agentId);

        if (agent.owner != msg.sender) {
            revert Unauthorized();
        }

        _;
    }

    modifier onlyAuthorizedOperator(uint256 agentId) {
        if (!registry.isAuthorizedOperator(agentId, msg.sender)) {
            revert Unauthorized();
        }

        _;
    }

    modifier nonReentrant() {
        if (locked != 1) {
            revert Reentrancy();
        }

        locked = 2;

        _;

        locked = 1;
    }

    // ==========================================
    // 07. AGENT EXISTENCE VALIDATION
    // ==========================================

    function requireAgentExists(uint256 agentId) internal view {
        if (agentId == 0 || agentId > registry.agentCount()) {
            revert AgentRegistry.AgentNotFound();
        }
    }

    // ==========================================
    // 08. DEPOSIT FUNDS
    // ==========================================

    function deposit(uint256 agentId) external payable nonReentrant {
        requireAgentExists(agentId);

        if (msg.value == 0) {
            revert InvalidAmount();
        }

        vaults[agentId].balance += msg.value;

        totalDeposited += msg.value;

        emit Deposited(agentId, msg.sender, msg.value);
    }

    // ==========================================
    // 09. WITHDRAW FUNDS
    // ==========================================

    function withdraw(uint256 agentId, uint256 amount) external nonReentrant onlyAgentOwner(agentId) {
        if (amount == 0) {
            revert InvalidAmount();
        }

        Vault storage vault = vaults[agentId];

        if (amount > vault.balance) {
            revert InsufficientBalance();
        }

        vault.balance -= amount;

        totalWithdrawn += amount;

        emit Withdrawn(agentId, msg.sender, amount);

        (bool success,) = payable(msg.sender).call{value: amount}("");

        if (!success) {
            revert TransferFailed();
        }
    }

    // ==========================================
    // 10. SPENDING POLICIES
    // ==========================================

    function setSpendingLimit(uint256 agentId, uint256 newLimit) external nonReentrant onlyAgentOwner(agentId) {
        Vault storage vault = vaults[agentId];

        if (newLimit < vault.totalSpent) {
            revert InvalidSpendingLimit();
        }

        uint256 previousLimit = vault.spendingLimit;

        vault.spendingLimit = newLimit;

        emit SpendingLimitUpdated(agentId, previousLimit, newLimit);
    }

    function setRecipientPermission(uint256 agentId, uint256 recipientId, bool allowed)
        external
        nonReentrant
        onlyAgentOwner(agentId)
    {
        requireAgentExists(recipientId);

        if (agentId == recipientId) {
            revert SelfTransferNotAllowed();
        }

        allowedRecipients[agentId][recipientId] = allowed;

        emit RecipientPermissionUpdated(agentId, recipientId, allowed);
    }

    // ==========================================
    // 11. AGENT-TO-AGENT SETTLEMENT
    // ==========================================

    function executePayment(uint256 senderId, uint256 recipientId, uint256 amount, string calldata purpose)
        external
        nonReentrant
        onlyAuthorizedOperator(senderId)
    {
        requireAgentExists(recipientId);

        if (senderId == recipientId) {
            revert SelfTransferNotAllowed();
        }

        if (amount == 0) {
            revert InvalidAmount();
        }

        Vault storage sender = vaults[senderId];

        if (amount > sender.balance) {
            revert InsufficientBalance();
        }

        if (amount > sender.spendingLimit - sender.totalSpent) {
            revert SpendingLimitExceeded();
        }

        if (!allowedRecipients[senderId][recipientId]) {
            revert RecipientNotAllowed();
        }

        sender.balance -= amount;

        sender.totalSpent += amount;

        vaults[recipientId].balance += amount;

        totalSettlementVolume += amount;

        emit PaymentSettled(senderId, recipientId, msg.sender, amount, purpose);
    }

    // ==========================================
    // 12. READ FINANCIAL STATE
    // ==========================================

    function getVault(uint256 agentId) external view returns (Vault memory) {
        requireAgentExists(agentId);

        return vaults[agentId];
    }

    function getRemainingBudget(uint256 agentId) external view returns (uint256) {
        requireAgentExists(agentId);

        Vault storage vault = vaults[agentId];

        return vault.spendingLimit - vault.totalSpent;
    }

    function isRecipientAllowed(uint256 agentId, uint256 recipientId) external view returns (bool) {
        return allowedRecipients[agentId][recipientId];
    }

    function getTotalManagedCapital() external view returns (uint256) {
        return totalDeposited - totalWithdrawn;
    }
}
