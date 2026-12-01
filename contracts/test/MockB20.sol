// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev Test doubles that copy the B20 behaviour read from Base mainnet on
/// 01.12.2026: AAPLc and NVDAc bind sender, receiver and executor transfer
/// scopes to policy 5, policy 5 is a blocklist (sanctioned addresses return
/// false from isAuthorized), transfers revert PolicyForbids, pause reverts
/// ContractPaused. Real B20 tokens are native precompiles (code 0xef), so a
/// local fork cannot execute them; these mocks stand in for them.

contract MockPolicyRegistry {
    mapping(uint64 => mapping(address => bool)) public blocked;

    function setBlocked(uint64 policyId, address account, bool value) external {
        blocked[policyId][account] = value;
    }

    function isAuthorized(uint64 policyId, address account) external view returns (bool) {
        return !blocked[policyId][account];
    }
}

interface IRegistry {
    function isAuthorized(uint64 policyId, address account) external view returns (bool);
}

contract MockB20 {
    IRegistry public constant REGISTRY = IRegistry(0x8453000000000000000000000000000000000002);
    bytes32 public constant SENDER = 0xb81736c875ab819dd97f59f2a6542cfb731ad52b4ae15a6f24df2fb02b0327f5;
    bytes32 public constant RECEIVER = 0x8a4b3fa2d8b921852bc0089c6ef0958aa6961897be36fd731330fe2cd23f8363;
    bytes32 public constant EXECUTOR = 0x10be5173aff2a44e748bd9acd8b19fe34689581398a9db7ba2fb671e786ff7d8;

    uint8 public decimals = 8;
    uint64 public policy = 5;
    bool public transfersPaused;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    error PolicyForbids(bytes32 policyScope, uint64 policyId);
    error ContractPaused(uint8 feature);
    error UnsupportedPolicyType(bytes32 policyScope);

    event Transfer(address indexed from, address indexed to, uint256 value);

    function policyId(bytes32 scope) external view returns (uint64) {
        if (scope == SENDER || scope == RECEIVER || scope == EXECUTOR) return policy;
        revert UnsupportedPolicyType(scope);
    }

    function isPaused(uint8 feature) external view returns (bool) {
        return feature == 0 && transfersPaused;
    }

    function setPaused(bool p) external { transfersPaused = p; }
    function setPolicy(uint64 p) external { policy = p; }

    function mint(address to, uint256 value) external { balanceOf[to] += value; }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        return true;
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _check(msg.sender, to, msg.sender);
        _move(msg.sender, to, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        _check(from, to, msg.sender);
        uint256 a = allowance[from][msg.sender];
        require(a >= value, "allowance");
        allowance[from][msg.sender] = a - value;
        _move(from, to, value);
        return true;
    }

    function _check(address from, address to, address executor) private view {
        if (transfersPaused) revert ContractPaused(0);
        if (policy == 0) return;
        if (!REGISTRY.isAuthorized(policy, from)) revert PolicyForbids(SENDER, policy);
        if (!REGISTRY.isAuthorized(policy, to)) revert PolicyForbids(RECEIVER, policy);
        if (!REGISTRY.isAuthorized(policy, executor)) revert PolicyForbids(EXECUTOR, policy);
    }

    function _move(address from, address to, uint256 value) private {
        require(balanceOf[from] >= value, "balance");
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
