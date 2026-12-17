// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract AgentRegistry {
    // ==========================================
    // 01. AGENT CLASSIFICATION
    // ==========================================

    enum AgentRole {
        Research,
        Compute,
        Data,
        Security
    }

    enum AgentStatus {
        Active,
        Paused
    }

    // ==========================================
    // 02. AGENT DATA STRUCTURE
    // ==========================================

    struct Agent {
        uint256 id;
        string name;
        address owner;
        address operator;
        AgentRole role;
        AgentStatus status;
        uint256 registeredAt;
    }

    // ==========================================
    // 03. BLOCKCHAIN STORAGE
    // ==========================================

    uint256 public agentCount;

    mapping(uint256 => Agent) private agents;

    // ==========================================
    // 04. CUSTOM ERRORS
    // ==========================================

    error AgentNotFound();
    error Unauthorized();
    error InvalidName();
    error InvalidOperator();
    error AgentAlreadyPaused();
    error AgentAlreadyActive();

    // ==========================================
    // 05. EVENTS
    // ==========================================

    event AgentRegistered(
        uint256 indexed agentId, address indexed owner, address indexed operator, string name, AgentRole role
    );

    event AgentPaused(uint256 indexed agentId);

    event AgentResumed(uint256 indexed agentId);

    event OperatorUpdated(uint256 indexed agentId, address indexed previousOperator, address indexed newOperator);

    // ==========================================
    // 06. ACCESS CONTROL
    // ==========================================

    modifier agentExists(uint256 agentId) {
        if (agents[agentId].owner == address(0)) {
            revert AgentNotFound();
        }
        _;
    }

    modifier onlyAgentOwner(uint256 agentId) {
        if (agents[agentId].owner != msg.sender) {
            revert Unauthorized();
        }
        _;
    }

    // ==========================================
    // 07. REGISTER AGENT
    // ==========================================

    function registerAgent(string calldata name, address operator, AgentRole role) external returns (uint256 agentId) {
        if (bytes(name).length == 0 || bytes(name).length > 64) {
            revert InvalidName();
        }

        if (operator == address(0)) {
            revert InvalidOperator();
        }

        agentCount++;

        agentId = agentCount;

        agents[agentId] = Agent({
            id: agentId,
            name: name,
            owner: msg.sender,
            operator: operator,
            role: role,
            status: AgentStatus.Active,
            registeredAt: block.timestamp
        });

        emit AgentRegistered(agentId, msg.sender, operator, name, role);
    }

    // ==========================================
    // 08. READ AGENT
    // ==========================================

    function getAgent(uint256 agentId) external view agentExists(agentId) returns (Agent memory) {
        return agents[agentId];
    }

    // ==========================================
    // 09. EMERGENCY PAUSE
    // ==========================================

    function pauseAgent(uint256 agentId) external agentExists(agentId) onlyAgentOwner(agentId) {
        Agent storage agent = agents[agentId];

        if (agent.status == AgentStatus.Paused) {
            revert AgentAlreadyPaused();
        }

        agent.status = AgentStatus.Paused;

        emit AgentPaused(agentId);
    }

    // ==========================================
    // 10. RESUME AGENT
    // ==========================================

    function resumeAgent(uint256 agentId) external agentExists(agentId) onlyAgentOwner(agentId) {
        Agent storage agent = agents[agentId];

        if (agent.status == AgentStatus.Active) {
            revert AgentAlreadyActive();
        }

        agent.status = AgentStatus.Active;

        emit AgentResumed(agentId);
    }

    // ==========================================
    // 11. OPERATOR MANAGEMENT
    // ==========================================

    function updateOperator(uint256 agentId, address newOperator)
        external
        agentExists(agentId)
        onlyAgentOwner(agentId)
    {
        if (newOperator == address(0)) {
            revert InvalidOperator();
        }

        Agent storage agent = agents[agentId];

        address previousOperator = agent.operator;

        agent.operator = newOperator;

        emit OperatorUpdated(agentId, previousOperator, newOperator);
    }

    // ==========================================
    // 12. AUTHORIZATION CHECK
    // ==========================================

    function isAuthorizedOperator(uint256 agentId, address account) external view agentExists(agentId) returns (bool) {
        Agent storage agent = agents[agentId];

        return agent.status == AgentStatus.Active && agent.operator == account;
    }
}
