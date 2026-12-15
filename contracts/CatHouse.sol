// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts@5.0.2/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts@5.0.2/token/ERC721/extensions/ERC721Enumerable.sol";
import {IERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts@5.0.2/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts@5.0.2/utils/cryptography/MessageHashUtils.sol";
import {Strings} from "@openzeppelin/contracts@5.0.2/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts@5.0.2/utils/Base64.sol";

/// Cat Planet Defense (ดาวแมวโดนบุก). Compile: solc 0.8.24, evmVersion istanbul, optimizer 200.
/// A cat is one 32-bit seed: bits 0-3 type, 4-5 coat, 6-7 pattern, 8-9 eyes, 10-12 accessory, 13-17 rarity.
/// Rarity of every egg: 0-18 N (59.4%), 19-26 R (25%), 27-30 SR (12.5%), 31 SSR (3.1%).
/// Randomness is the hash of a block that did not exist yet when the box was earned. A block producer
/// could bias it, so boxes never pay money. Scores come from the player's device: they earn no money either.
contract CatHouse is ERC721Enumerable {
    using SafeERC20 for IERC20;

    enum Kind { None, Run, Win, Fuse, StarUsdt, StarSolana, Boss }
    struct Box { uint64 blk; Kind kind; uint32 a; uint32 b; }
    struct Player { uint32 runs; uint32 best; uint32 streak; uint32 lastDay; uint64 lastRun; uint64 damage; uint8 invites; bool joined; bool solana; }

    IERC20 public immutable usdt;
    address public immutable treasury;
    address public immutable signer;
    uint256 public immutable starPrice;

    uint256 public nextId = 1;
    mapping(uint256 => uint32) public seedOf;
    mapping(uint256 => uint8) public starOf; // 0 normal, 1 USDT, 2 Solana, 3 friend
    mapping(address => Player) public players;
    mapping(address => Box) public boxes;
    mapping(bytes32 => bool) public solanaUsed;

    uint32 public bossLevel = 1;
    uint64 public bossHp = 300;
    uint64 public bossMax = 300;
    mapping(uint256 => mapping(address => bool)) public bossHit; // also cleared once its box is claimed
    address[10] public top;

    event RunSaved(address indexed player, uint32 score, uint32 damage, bool win, bool moved, uint32 streak);
    event BoxEarned(address indexed player, Kind kind);
    event CatBorn(address indexed player, uint256 indexed id, uint32 seed, uint8 star);
    event BossDown(uint32 indexed level, address indexed lastHit);
    event FriendJoined(address indexed inviter, address indexed friend_);

    constructor(address usdt_, address signer_, uint256 starPrice_) ERC721("Cat Planet Defense", "CAT16") {
        require(usdt_.code.length > 0 && signer_ != address(0) && starPrice_ > 0, "BAD_SETUP");
        usdt = IERC20(usdt_);
        signer = signer_;
        starPrice = starPrice_;
        treasury = msg.sender;
    }

    // ---- play ----
    function finishRun(uint32 score, uint32 damage, bool win, bool moved) external {
        Player storage p = players[msg.sender];
        require(block.timestamp >= p.lastRun + 45, "TOO_SOON");
        require(score <= 20000 && damage <= 250, "BAD_SCORE");
        _earn(win ? Kind.Win : Kind.Run, 0, 0);
        p.lastRun = uint64(block.timestamp);
        p.runs++;
        p.damage += damage;
        if (moved) {
            uint32 day = uint32((block.timestamp + 7 hours) / 1 days); // Bangkok day
            if (day != p.lastDay) {
                p.streak = day == p.lastDay + 1 ? p.streak + 1 : 1;
                p.lastDay = day;
            }
        }
        if (score > p.best) { p.best = score; _rank(msg.sender, score); }
        if (damage > 0) {
            bossHit[bossLevel][msg.sender] = true;
            if (damage >= bossHp) {
                emit BossDown(bossLevel, msg.sender);
                bossLevel++;
                bossMax = bossMax + bossMax / 2;
                bossHp = bossMax;
            } else bossHp -= damage;
        }
        emit RunSaved(msg.sender, score, damage, win, moved, p.streak);
    }

    /// Everyone who hit a boss gets one box after it falls.
    function claimBoss(uint32 level) external {
        require(level < bossLevel && bossHit[level][msg.sender], "NO_BOSS_BOX");
        bossHit[level][msg.sender] = false;
        _earn(Kind.Boss, 0, 0);
    }

    function openBox() external returns (uint256 id) {
        Box memory b = boxes[msg.sender];
        require(b.kind != Kind.None, "NO_BOX");
        require(block.number > b.blk, "WAIT_BLOCK");
        delete boxes[msg.sender];
        bytes32 h = blockhash(b.blk);
        bool late = h == 0; // over 256 blocks old: still get a cat, but always a common one
        if (late) h = blockhash(block.number - 1);
        uint256 r = uint256(keccak256(abi.encode(h, msg.sender, b.blk, nextId)));
        uint32 s = uint32(r);
        uint32 q = (s >> 13) & 31;
        uint8 star;
        if (b.kind == Kind.Fuse) {
            uint32 m = uint32(r >> 64);
            s = (b.a & m) | (b.b & ~m);
            if (uint32(r >> 96) % 100 < 12) s ^= uint32(1) << (uint32(r >> 128) & 3);
            uint32 x = (b.a >> 13) & 31;
            uint32 y = (b.b >> 13) & 31;
            if (y > x) x = y;
            q = x + (uint32(r >> 160) % 9);
            q = q < 4 ? 0 : q - 4;
            if (q > 31) q = 31;
            if (q < _floor(b.a)) q = _floor(b.a); // never below the parents' grade
        } else if (b.kind == Kind.StarUsdt) star = 1;
        else if (b.kind == Kind.StarSolana) star = 2;
        if (late && b.kind != Kind.Fuse) q = 0;
        if (star > 0) q = 31; // a star cat is always SSR; only its looks are random
        id = _born(msg.sender, (s & ~(uint32(31) << 13)) | (q << 13), star);
    }

    function fuse(uint256 idA, uint256 idB) external {
        require(idA != idB && ownerOf(idA) == msg.sender && ownerOf(idB) == msg.sender, "NOT_YOURS");
        require(_floor(seedOf[idA]) == _floor(seedOf[idB]), "GRADE_MISMATCH");
        _earn(Kind.Fuse, seedOf[idA], seedOf[idB]);
        _burn(idA);
        _burn(idB);
    }

    // ---- friends: both sides get a twin cat; each player can invite 3 ----
    function acceptInvite(address inviter) external {
        Player storage p = players[msg.sender];
        Player storage i = players[inviter];
        require(inviter != msg.sender && i.runs > 0, "BAD_INVITE");
        require(!p.joined, "ALREADY_JOINED");
        require(i.invites < 3, "INVITE_FULL");
        p.joined = true;
        i.invites++;
        uint32 s = uint32(uint256(keccak256(abi.encode(inviter, msg.sender))));
        s = (s & ~(uint32(31) << 13)) | (uint32(28) << 13); // always SR
        _born(msg.sender, s, 3);
        _born(inviter, s, 3);
        emit FriendJoined(inviter, msg.sender);
    }

    // ---- bonus ----
    function buyStar() external {
        _earn(Kind.StarUsdt, 0, 0);
        usdt.safeTransferFrom(msg.sender, treasury, starPrice);
    }

    function claimDigest(address player, bytes32 solTx) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), player, solTx));
    }

    function claimSolana(bytes32 solTx, bytes calldata sig) external {
        Player storage p = players[msg.sender];
        require(!solanaUsed[solTx] && !p.solana, "SOLANA_USED");
        require(ECDSA.recover(MessageHashUtils.toEthSignedMessageHash(claimDigest(msg.sender, solTx)), sig) == signer, "BAD_PROOF");
        solanaUsed[solTx] = true;
        p.solana = true;
        _earn(Kind.StarSolana, 0, 0);
    }

    // ---- views ----
    function catsOf(address o) external view returns (uint256[] memory ids, uint32[] memory seeds, uint8[] memory stars) {
        uint256 n = balanceOf(o);
        ids = new uint256[](n);
        seeds = new uint32[](n);
        stars = new uint8[](n);
        for (uint256 i; i < n; i++) {
            ids[i] = tokenOfOwnerByIndex(o, i);
            seeds[i] = seedOf[ids[i]];
            stars[i] = starOf[ids[i]];
        }
    }

    function leaderboard() external view returns (address[10] memory who, uint32[10] memory best) {
        who = top;
        for (uint256 i; i < 10; i++) best[i] = players[who[i]].best;
    }

    function typeOf(uint32 s) public pure returns (string memory) {
        return string(abi.encodePacked(s & 8 > 0 ? "E" : "I", s & 4 > 0 ? "N" : "S", s & 2 > 0 ? "F" : "T", s & 1 > 0 ? "P" : "J"));
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        uint32 s = seedOf[id];
        uint32 q = (s >> 13) & 31;
        string memory t = typeOf(s);
        string memory rar = q < 19 ? "N" : q < 27 ? "R" : q < 31 ? "SR" : "SSR";
        string memory star = ["None", "USDT", "Solana", "Friend"][starOf[id]];
        return string(abi.encodePacked("data:application/json;base64,", Base64.encode(abi.encodePacked(
            '{"name":"Cat #', Strings.toString(id), " ", t, '","description":"Cat Planet Defense on KUB Chain","image":"data:image/svg+xml;base64,',
            Base64.encode(_svg(s, starOf[id] > 0)), '","attributes":[{"trait_type":"Type","value":"', t,
            '"},{"trait_type":"Rarity","value":"', rar, '"},{"trait_type":"Star","value":"', star, '"}]}'))));
    }

    // ---- internals ----
    function _floor(uint32 s) private pure returns (uint32) {
        uint32 q = (s >> 13) & 31;
        return q < 19 ? 0 : q < 27 ? 19 : q < 31 ? 27 : 31;
    }

    function _earn(Kind k, uint32 a, uint32 b) private {
        require(boxes[msg.sender].kind == Kind.None, "OPEN_BOX_FIRST");
        boxes[msg.sender] = Box(uint64(block.number + 1), k, a, b);
        emit BoxEarned(msg.sender, k);
    }

    function _born(address to, uint32 s, uint8 star) private returns (uint256 id) {
        id = nextId++;
        seedOf[id] = s;
        starOf[id] = star;
        _mint(to, id); // not _safeMint: KUB Wallet accounts are contracts
        emit CatBorn(to, id, s, star);
    }

    function _rank(address who, uint32 score) private {
        uint256 i = 10;
        for (uint256 j; j < 10; j++) if (top[j] == who) { i = j; break; }
        if (i == 10) {
            if (players[top[9]].best >= score) return;
            i = 9;
        }
        while (i > 0 && players[top[i - 1]].best < score) { top[i] = top[i - 1]; i--; }
        top[i] = who;
    }

    function _svg(uint32 s, bool star) private pure returns (bytes memory) {
        bool n = s & 4 > 0;
        uint256 g = n ? (s & 2 > 0 ? 1 : 0) : (s & 1 > 0 ? 3 : 2);
        string memory d = ["#7d55c7", "#2f9560", "#2f74c9", "#c98a00"][g];
        string memory l = ["#b799ee", "#8fd9ac", "#93c3f5", "#ffd45c"][g];
        return abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 130 130"><path d="M-15-15h130v130H-15z" fill="', d,
            '"/><g stroke="#3b1233" stroke-width="3"><path d="M26 100q-5-40 24-40t24 40z" fill="', l,
            '"/><path d="M15 12q1-9 9-5l14 9q12-3 24 0l14-9q8-4 9 5l2 28q1 30-37 30T13 40z" fill="', l,
            '"/></g><g fill="#3b1233"><circle cx="36" cy="44" r="5"/><circle cx="64" cy="44" r="5"/></g><path d="M46 52h8l-4 4z" fill="#d81e5b"/>',
            star ? '<path d="M50-8l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z" fill="#ffd23f" stroke="#3b1233" stroke-width="2"/>' : "", "</svg>");
    }
}
