// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IERC20Min {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address owner) external view returns (uint256);
}

/// @dev The two B20 reads we need. Coinbase Tokenized Stocks on Base expose
/// both; a plain ERC-20 does not, and then the jar treats every address as
/// eligible (see _eligible).
interface IB20Policy {
    function policyId(bytes32 policyScope) external view returns (uint64);
    function isPaused(uint8 feature) external view returns (bool);
}

interface IPolicyRegistry {
    function isAuthorized(uint64 policyId, address account) external view returns (bool);
}

/// @title StockJar
/// @notice A shared jar of one tokenized stock, saved up by many people for one
/// recipient and one date.
///
/// Anyone with the link can put shares in. Until the recipient opens the jar,
/// every share still belongs to whoever put it in, and the contract records
/// exactly how much. The recipient can open it from the unlock date until the
/// expiry date. If the recipient is not allowed to receive the stock (the
/// token's own receiver policy says no) or never opens it in time, every
/// contributor takes back their own part.
///
/// No owner, no admin, no pause, no upgrade. The creator has no special power
/// after creating the jar.
contract StockJar {
    /// @dev B20 constants, from docs.base.org/specifications/b20/reference/constants.
    IPolicyRegistry public constant POLICY_REGISTRY =
        IPolicyRegistry(0x8453000000000000000000000000000000000002);
    bytes32 public constant TRANSFER_RECEIVER_POLICY =
        0x8a4b3fa2d8b921852bc0089c6ef0958aa6961897be36fd731330fe2cd23f8363;
    uint8 private constant FEATURE_TRANSFER = 0;

    enum State { Collecting, Opened, Refunding }

    struct Jar {
        address token;
        address recipient;
        address creator;
        uint64 unlockAt;
        uint64 expiresAt;
        uint128 cap;
        uint128 total;
        State state;
    }

    uint256 public jarCount;
    mapping(uint256 => Jar) public jars;
    /// @notice jarId => contributor => raw token amount still owned by them.
    mapping(uint256 => mapping(address => uint128)) public shareOf;

    uint256 private _locked = 1;

    event JarCreated(
        uint256 indexed jarId,
        address indexed creator,
        address indexed recipient,
        address token,
        uint64 unlockAt,
        uint64 expiresAt,
        uint128 cap,
        string title
    );
    event Contributed(uint256 indexed jarId, address indexed contributor, uint128 amount, string note);
    event JarOpened(uint256 indexed jarId, address indexed recipient, uint128 amount);
    event RefundsEnabled(uint256 indexed jarId, string reason);
    event Refunded(uint256 indexed jarId, address indexed contributor, uint128 amount);

    error ZeroAddress();
    error ZeroAmount();
    error BadDates();
    error RecipientNotEligible();
    error JarMissing();
    error NotCollecting();
    error CapExceeded(uint128 room);
    error TooLate();
    error TooEarly(uint64 unlockAt);
    error Expired(uint64 expiresAt);
    error NotRecipient();
    error EmptyJar();
    error TokenPaused();
    error StillEligible();
    error NothingToRefund();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    // ------------------------------------------------------------------ create

    function create(
        address token,
        address recipient,
        uint64 unlockAt,
        uint64 expiresAt,
        uint128 cap,
        string calldata title
    ) external returns (uint256 jarId) {
        if (token == address(0) || recipient == address(0)) revert ZeroAddress();
        if (cap == 0) revert ZeroAmount();
        if (unlockAt <= block.timestamp || expiresAt <= unlockAt) revert BadDates();
        if (!_eligible(token, recipient)) revert RecipientNotEligible();

        jarId = ++jarCount;
        jars[jarId] = Jar({
            token: token,
            recipient: recipient,
            creator: msg.sender,
            unlockAt: unlockAt,
            expiresAt: expiresAt,
            cap: cap,
            total: 0,
            state: State.Collecting
        });
        emit JarCreated(jarId, msg.sender, recipient, token, unlockAt, expiresAt, cap, title);
    }

    // -------------------------------------------------------------- contribute

    /// @notice Put `amount` of the jar's stock in. Needs a prior approve().
    function contribute(uint256 jarId, uint128 amount, string calldata note) external nonReentrant {
        Jar storage j = _jar(jarId);
        if (j.state != State.Collecting) revert NotCollecting();
        if (block.timestamp >= j.unlockAt) revert TooLate();
        if (amount == 0) revert ZeroAmount();
        uint128 room = j.cap - j.total;
        if (amount > room) revert CapExceeded(room);

        // Credit what actually arrived, not what was asked for.
        uint256 before = IERC20Min(j.token).balanceOf(address(this));
        _call(j.token, abi.encodeCall(IERC20Min.transferFrom, (msg.sender, address(this), amount)));
        uint256 got = IERC20Min(j.token).balanceOf(address(this)) - before;
        if (got == 0) revert ZeroAmount();
        if (got > room) revert CapExceeded(room);

        uint128 g = uint128(got);
        j.total += g;
        shareOf[jarId][msg.sender] += g;
        emit Contributed(jarId, msg.sender, g, note);
    }

    // -------------------------------------------------------------------- open

    /// @notice The recipient takes everything, between unlock and expiry.
    /// If the token's receiver policy now refuses the recipient, the jar
    /// switches to refunds instead of reverting, so the decision sticks.
    function open(uint256 jarId) external nonReentrant {
        Jar storage j = _jar(jarId);
        if (msg.sender != j.recipient) revert NotRecipient();
        if (j.state != State.Collecting) revert NotCollecting();
        if (block.timestamp < j.unlockAt) revert TooEarly(j.unlockAt);
        if (block.timestamp >= j.expiresAt) revert Expired(j.expiresAt);
        if (j.total == 0) revert EmptyJar();
        if (_paused(j.token)) revert TokenPaused();

        if (!_eligible(j.token, j.recipient)) {
            j.state = State.Refunding;
            emit RefundsEnabled(jarId, "recipient not eligible");
            return;
        }

        j.state = State.Opened;
        uint128 amount = j.total;
        _call(j.token, abi.encodeCall(IERC20Min.transfer, (j.recipient, amount)));
        emit JarOpened(jarId, j.recipient, amount);
    }

    // ----------------------------------------------------------------- refunds

    /// @notice Anyone may switch a jar to refunds once it can no longer reach
    /// its recipient: the recipient lost eligibility, or the expiry passed.
    function enableRefunds(uint256 jarId) external {
        Jar storage j = _jar(jarId);
        if (j.state != State.Collecting) revert NotCollecting();
        if (block.timestamp >= j.expiresAt) {
            j.state = State.Refunding;
            emit RefundsEnabled(jarId, "expired");
        } else if (!_eligible(j.token, j.recipient)) {
            j.state = State.Refunding;
            emit RefundsEnabled(jarId, "recipient not eligible");
        } else {
            revert StillEligible();
        }
    }

    /// @notice Send `contributor` back their own part. Anyone can trigger it;
    /// the tokens only ever go to the contributor who put them in.
    function refund(uint256 jarId, address contributor) external nonReentrant {
        Jar storage j = _jar(jarId);
        if (j.state != State.Refunding) revert NotCollecting();
        uint128 amount = shareOf[jarId][contributor];
        if (amount == 0) revert NothingToRefund();
        if (_paused(j.token)) revert TokenPaused();

        shareOf[jarId][contributor] = 0;
        j.total -= amount;
        _call(j.token, abi.encodeCall(IERC20Min.transfer, (contributor, amount)));
        emit Refunded(jarId, contributor, amount);
    }

    // ------------------------------------------------------------------- views

    /// @notice What the token itself would say about sending to `account` now.
    function isEligible(uint256 jarId, address account) external view returns (bool) {
        return _eligible(_jarView(jarId).token, account);
    }

    // ---------------------------------------------------------------- internal

    function _jar(uint256 jarId) private view returns (Jar storage j) {
        j = jars[jarId];
        if (j.token == address(0)) revert JarMissing();
    }

    function _jarView(uint256 jarId) private view returns (Jar storage j) {
        return _jar(jarId);
    }

    /// @dev Reads the token's receiver policy and asks the policy registry.
    /// A token without the B20 policy interface counts as "everyone eligible";
    /// the jar never pretends to enforce a rule the token does not have.
    function _eligible(address token, address account) private view returns (bool) {
        uint64 id;
        try IB20Policy(token).policyId(TRANSFER_RECEIVER_POLICY) returns (uint64 p) {
            id = p;
        } catch {
            return true;
        }
        if (id == 0) return true; // ALWAYS_ALLOW
        try POLICY_REGISTRY.isAuthorized(id, account) returns (bool ok) {
            return ok;
        } catch {
            return false;
        }
    }

    function _paused(address token) private view returns (bool) {
        try IB20Policy(token).isPaused(FEATURE_TRANSFER) returns (bool p) {
            return p;
        } catch {
            return false;
        }
    }

    /// @dev Tolerates tokens that return nothing instead of a bool.
    function _call(address token, bytes memory data) private {
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }
}
