// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Minimal ERC-20 surface. Coinbase Tokenized Stocks are B20 tokens,
/// which are ERC-20 compatible native precompiles on Base.
interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address owner) external view returns (uint256);
}

/// @title StockGift
/// @notice Escrow for gifting tokenized stocks with a time lock.
///
/// The giver locks tokens against a hash. Whoever knows the matching secret can
/// claim them to their own wallet once the unlock time has passed. The giver's
/// wallet is never touched again after creation, and nobody - including the
/// deployer - can move a gift that is not theirs. This contract has no owner,
/// no admin, no pause and no upgrade path on purpose.
///
/// Known limitation, stated rather than hidden: the secret becomes public in the
/// mempool during a claim, so a claim can in principle be front-run. The escrow
/// bounds the damage to a single gift; the giver's balance is never at risk.
contract StockGift {
    struct Gift {
        address token;
        address giver;
        uint128 amount;
        uint64 unlockAt;
        bool claimed;
    }

    /// @dev Unclaimed gifts can be taken back by the giver, but only well after
    /// the unlock time, so a giver cannot pull a gift out from under the
    /// recipient the moment it becomes claimable.
    uint64 public constant RECLAIM_DELAY = 30 days;

    mapping(bytes32 => Gift) public gifts;

    uint256 private _locked = 1;

    event GiftCreated(
        bytes32 indexed id,
        address indexed giver,
        address indexed token,
        uint128 amount,
        uint64 unlockAt
    );
    event GiftClaimed(bytes32 indexed id, address indexed recipient, uint128 amount);
    event GiftReclaimed(bytes32 indexed id, address indexed giver, uint128 amount);

    error GiftExists();
    error GiftMissing();
    error AlreadyClaimed();
    error StillLocked(uint64 unlockAt);
    error TooEarlyToReclaim(uint64 reclaimableAt);
    error NotTheGiver();
    error ZeroAmount();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    /// @param id keccak256 of the secret that will be needed to claim.
    function create(bytes32 id, address token, uint128 amount, uint64 unlockAt)
        external
        nonReentrant
    {
        if (amount == 0) revert ZeroAmount();
        if (gifts[id].giver != address(0)) revert GiftExists();

        gifts[id] = Gift({
            token: token,
            giver: msg.sender,
            amount: amount,
            unlockAt: unlockAt,
            claimed: false
        });

        // Measure what actually arrived, so a fee-taking token cannot leave the
        // gift promising more than the escrow holds.
        uint256 before = IERC20(token).balanceOf(address(this));
        _call(token, abi.encodeCall(IERC20.transferFrom, (msg.sender, address(this), amount)));
        uint256 received = IERC20(token).balanceOf(address(this)) - before;
        if (received < amount) revert TransferFailed();

        emit GiftCreated(id, msg.sender, token, amount, unlockAt);
    }

    /// @param secret The preimage handed to the recipient in the gift link.
    function claim(bytes32 secret) external nonReentrant {
        bytes32 id = keccak256(abi.encodePacked(secret));
        Gift storage g = gifts[id];

        if (g.giver == address(0)) revert GiftMissing();
        if (g.claimed) revert AlreadyClaimed();
        if (block.timestamp < g.unlockAt) revert StillLocked(g.unlockAt);

        g.claimed = true;
        uint128 amount = g.amount;
        address token = g.token;

        _call(token, abi.encodeCall(IERC20.transfer, (msg.sender, amount)));
        emit GiftClaimed(id, msg.sender, amount);
    }

    /// @notice Take back a gift nobody collected.
    function reclaim(bytes32 id) external nonReentrant {
        Gift storage g = gifts[id];

        if (g.giver == address(0)) revert GiftMissing();
        if (g.giver != msg.sender) revert NotTheGiver();
        if (g.claimed) revert AlreadyClaimed();

        uint64 reclaimableAt = g.unlockAt + RECLAIM_DELAY;
        if (block.timestamp < reclaimableAt) revert TooEarlyToReclaim(reclaimableAt);

        g.claimed = true;
        uint128 amount = g.amount;
        address token = g.token;

        _call(token, abi.encodeCall(IERC20.transfer, (msg.sender, amount)));
        emit GiftReclaimed(id, msg.sender, amount);
    }

    function idOf(bytes32 secret) external pure returns (bytes32) {
        return keccak256(abi.encodePacked(secret));
    }

    /// @dev Tolerates tokens that return nothing instead of a bool.
    function _call(address token, bytes memory data) private {
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }
}
