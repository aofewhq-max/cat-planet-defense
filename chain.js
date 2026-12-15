// Connects the game to KUB. Loaded only when config.js has a contract address.
import { JsonRpcProvider, getAddress, Contract, formatEther, formatUnits } from 'https://cdn.jsdelivr.net/npm/ethers@6.13.4/dist/ethers.min.js';
const C = window.CAT_CONFIG, G = window.CatGame, $ = i => document.getElementById(i);
const NET = C.testnet
  ? { id: 25925, name: 'KUB Testnet', rpc: 'https://rpc-testnet.bitkubchain.io', scan: 'https://testnet.kubscan.com', sym: 'tKUB' }
  : { id: 96, name: 'KUB Mainnet', rpc: 'https://rpc.bitkubchain.io', scan: 'https://www.kubscan.com', sym: 'KUB' };
const TXKEY = C.testnet ? 'catTx' : 'catTx96'; // each network keeps its own history
const HEX = '0x' + NET.id.toString(16);
const ABI = ['function finishRun(uint32,uint32,bool,bool)', 'function openBox() returns (uint256)', 'function fuse(uint256,uint256)', 'function claimBoss(uint32)',
  'function acceptInvite(address)', 'function buyStar()', 'function claimSolana(bytes32,bytes)', 'function starPrice() view returns (uint256)', 'function usdt() view returns (address)',
  'function players(address) view returns (uint32 runs,uint32 best,uint32 streak,uint32 lastDay,uint64 lastRun,uint64 damage,uint8 invites,bool joined,bool solana)',
  'function boxes(address) view returns (uint64 blk,uint8 kind,uint32 a,uint32 b)', 'function bossLevel() view returns (uint32)', 'function bossHp() view returns (uint64)', 'function bossMax() view returns (uint64)',
  'function bossHit(uint256,address) view returns (bool)', 'function catsOf(address) view returns (uint256[],uint32[],uint8[])', 'function leaderboard() view returns (address[10],uint32[10])',
  'function safeTransferFrom(address,address,uint256)', 'event CatBorn(address indexed player,uint256 indexed id,uint32 seed,uint8 star)'];
const ERC = ['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256)', 'function decimals() view returns (uint8)'];
const ERR = { TOO_SOON: 'รอ 45 วินาทีระหว่างรอบ', OPEN_BOX_FIRST: 'ฟักไข่ที่ค้างอยู่ก่อน', NO_BOX: 'ไม่มีไข่ให้ฟัก', WAIT_BLOCK: 'รออีกหนึ่งบล็อกแล้วลองใหม่', GRADE_MISMATCH: 'ต้องเป็นแมวเกรดเดียวกัน', NOT_YOURS: 'ต้องเป็นแมวของคุณทั้งสองตัว', BAD_INVITE: 'โค้ดนี้ใช้ไม่ได้ เพื่อนต้องเคยบันทึกผลก่อน', ALREADY_JOINED: 'คุณใช้โค้ดเชิญไปแล้ว', INVITE_FULL: 'โค้ดของเพื่อนครบ 3 คนแล้ว', SOLANA_USED: 'รับแมวพิเศษ Solana ไปแล้ว', NO_BOSS_BOX: 'ไม่มีไข่บอสให้รับ', BAD_PROOF: 'หลักฐาน Solana ไม่ผ่าน' };
const read = new JsonRpcProvider(NET.rpc, NET.id, { staticNetwork: true, polling: true }), view = new Contract(C.contract, ABI, read);
const wait = ms => new Promise(r => setTimeout(r, ms)), short = a => a.slice(0, 6) + '…' + a.slice(-4);
const wallets = []; addEventListener('eip6963:announceProvider', e => { if (!wallets.some(w => w.info.uuid === e.detail.info.uuid)) { wallets.push(e.detail); render(); } });
dispatchEvent(new Event('eip6963:requestProvider'));
let eth, me, D = null, busy = '', log = []; try { log = JSON.parse(localStorage.getItem(TXKEY) || '[]'); } catch {}
const ref = new URLSearchParams(location.search).get('ref');

const say = t => { busy = t; render(); };
const why = e => { const s = [e?.reason, e?.shortMessage, e?.info?.error?.message, e?.message].filter(Boolean).join(' '); for (const k in ERR) if (s.includes(k)) return ERR[k]; if (e?.code === 4100) return 'กระเป๋ายังไม่อนุญาตบัญชีนี้ ตัดการเชื่อมต่อเว็บนี้ในกระเป๋า แล้วเชื่อมใหม่'; if (e?.code === 'ACTION_REJECTED' || e?.code === 4001) return 'คุณยกเลิกรายการ'; if (/insufficient funds/i.test(s)) return `${NET.sym} ไม่พอจ่ายค่า gas`; return s.slice(0, 160) || 'ทำรายการไม่สำเร็จ'; };
async function run(f) { if (busy.endsWith('…')) return; try { await f(); busy = ''; } catch (e) { console.error(e); busy = why(e); } render(); }

async function connect(p) {
  eth = p; say('รอยืนยันในกระเป๋า…');
  const [a] = await p.request({ method: 'eth_requestAccounts' }); await chain();
  me = getAddress(a); G.who = short(me);
  if (!p._cat) { p._cat = 1; p.on?.('accountsChanged', x => { me = null; D = null; G.who = ''; if (x[0]) run(() => connect(p)); else render(); }); }
  await sync();
}
async function chain() {
  if (parseInt(await eth.request({ method: 'eth_chainId' }), 16) === NET.id) return;
  try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: HEX }] }); }
  catch (e) { if (e.code === 4001) throw e; await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: HEX, chainName: NET.name, nativeCurrency: { name: NET.sym, symbol: NET.sym, decimals: 18 }, rpcUrls: [NET.rpc], blockExplorerUrls: [NET.scan] }] }); }
  if (parseInt(await eth.request({ method: 'eth_chainId' }), 16) !== NET.id) throw new Error('กรุณาเปลี่ยนเครือข่ายเป็น ' + NET.name);
}
// KUB mainnet has no EIP-1559: always a legacy transaction, gas price read from the chain.
async function send(name, c, fn, args) {
  await chain(); say(name + ': ตรวจสอบ…');
  const data = c.interface.encodeFunctionData(fn, args), to = await c.getAddress(), tx = { from: me, to, data };
  const gas = await read.estimateGas(tx).catch(async e => { await c.connect(read)[fn].staticCall(...args, { from: me }); throw e; });
  const gp = await read.send('eth_gasPrice', []);
  say(name + ': ยืนยันในกระเป๋า…');
  const hash = await eth.request({ method: 'eth_sendTransaction', params: [{ ...tx, gas: '0x' + (gas * 125n / 100n).toString(16), gasPrice: gp, type: '0x0' }] });
  log.unshift({ name, hash }); log = log.slice(0, 12); try { localStorage.setItem(TXKEY, JSON.stringify(log)); } catch {}
  say(name + ': รอเชนยืนยัน…');
  for (let i = 0; i < 40; i++) { await wait(5000); const r = await read.getTransactionReceipt(hash).catch(() => null); if (r) { if (!r.status) throw new Error('รายการไม่ผ่านบนเชน'); return r; } }
  throw new Error('ยังไม่ยืนยัน ดูสถานะที่ KUB Scan จากรายการด้านล่าง');
}
async function sync() {
  const [p, box, lv, hp, mx, cats, lb, price, ua, bal] = await Promise.all([view.players(me), view.boxes(me), view.bossLevel(), view.bossHp(), view.bossMax(), view.catsOf(me), view.leaderboard(), view.starPrice(), view.usdt(), read.getBalance(me)]);
  const u = new Contract(ua, ERC, read), [dec, ub, hit] = await Promise.all([u.decimals(), u.balanceOf(me), lv > 1n ? view.bossHit(lv - 1n, me) : false]);
  D = { p, box, lv, hp, mx, lb, price, ua, dec, ub, hit, bal, n: cats[0].length };
  G.sync(cats[0].map((id, i) => ({ id: Number(id), s: Number(cats[1][i]), star: Number(cats[2][i]) }))); render();
}
async function open_() {
  for (let i = 0; i < 12 && BigInt(await read.getBlockNumber()) < D.box.blk + 1n; i++) { say('รอบล็อกสุ่มจากเชน…'); await wait(4000); }
  const r = await send('ฟักไข่', view, 'openBox', []);
  const ev = r.logs.map(l => { try { return view.interface.parseLog(l); } catch { return null; } }).find(l => l?.name === 'CatBorn');
  await sync(); if (ev) G.reveal(Number(ev.args.seed), 'ฟักไข่สำเร็จ', `หมายเลข ${ev.args.id} เข้ากระเป๋าแล้ว`);
}
const act = {
  open: open_,
  cats: async () => G.cats(),
  link: async () => { await navigator.clipboard.writeText(location.href); $('chain').querySelector('[data-act=link]').textContent = 'คัดลอกแล้ว'; await wait(900); },
  save: async () => { const l = G.last; if (!l) return; await send('บันทึกผล', view, 'finishRun', [Math.min(20000, l.score), Math.min(250, l.kills), l.win, l.moved]); G.last = null; await sync(); },
  boss: async () => { await send('รับไข่บอสจักรวาล', view, 'claimBoss', [D.lv - 1n]); await sync(); },
  join: async () => { const a = ($('refIn')?.value || '').trim(); const m = a.match(/0x[0-9a-fA-F]{40}/); if (!m) throw new Error('วางลิงก์หรือโค้ดของเพื่อนก่อน'); await send('ใช้โค้ดเพื่อน', view, 'acceptInvite', [m[0]]); await sync(); },
  copy: async () => { await navigator.clipboard.writeText(location.origin + location.pathname + '?ref=' + me); busy = ''; $('cCopy').textContent = 'คัดลอกแล้ว'; await wait(900); },
  usdt: async () => {
    if (D.box.kind > 0n) throw new Error(ERR.OPEN_BOX_FIRST); if (D.ub < D.price) throw new Error('USDT บน KUB ไม่พอ');
    const u = new Contract(D.ua, ERC, read), al = await u.allowance(me, C.contract);
    if (al < D.price) { if (al > 0n) await send('ล้างสิทธิ์ USDT เดิม', u, 'approve', [C.contract, 0n]); await send('อนุญาต USDT เท่าราคาแมว', u, 'approve', [C.contract, D.price]); }
    await send('ซื้อแมวพิเศษด้วย USDT', view, 'buyStar', []); await sync();
  },
  sol: async () => {
    if (D.box.kind > 0n) throw new Error(ERR.OPEN_BOX_FIRST);
    const ph = window.phantom?.solana; if (!ph) throw new Error('ต้องติดตั้งกระเป๋า Phantom ก่อน');
    let sig = null; try { sig = localStorage.getItem('catSol:' + me); } catch {}
    if (!sig) {
      say('เตรียมรายการ Solana…'); const W = await lib(); const { publicKey } = await ph.connect();
      const b = await (await fetch('api/solana')).json(); if (!b.blockhash) throw new Error(b.error || 'เชื่อม Solana ไม่ได้');
      const key = new W.PublicKey(publicKey.toString()), t = new W.Transaction({ feePayer: key, recentBlockhash: b.blockhash });
      t.add(new W.TransactionInstruction({ programId: new W.PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'), keys: [{ pubkey: key, isSigner: true, isWritable: false }], data: new TextEncoder().encode('cat-house:' + me.toLowerCase()) }));
      say('ยืนยันใน Phantom…'); sig = (await ph.signAndSendTransaction(t)).signature; try { localStorage.setItem('catSol:' + me, sig); } catch {}
      log.unshift({ name: 'Solana memo', hash: sig, sol: b.cluster }); try { localStorage.setItem(TXKEY, JSON.stringify(log)); } catch {}
    }
    let v; for (let i = 0; i < 12; i++) { say('ตรวจรายการบน Solana…'); v = await (await fetch('api/solana', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signature: sig, player: me }) })).json(); if (v.proof || !v.retry) break; await wait(4000); }
    if (!v.proof) { if (!v.retry) try { localStorage.removeItem('catSol:' + me); } catch {} throw new Error(v.error || 'ยืนยัน Solana ไม่สำเร็จ'); }
    await send('รับแมวพิเศษ Solana', view, 'claimSolana', [v.solTx, v.proof]); await sync();
  }
};
const lib = () => window.solanaWeb3 || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@solana/web3.js@1.98.0/lib/index.iife.min.js'; s.onload = () => ok(window.solanaWeb3); s.onerror = () => no(new Error('โหลด Solana ไม่ได้')); document.head.append(s); });
// On-chain fusion, called by the fuse screen when both cats are NFTs.
G.chainFuse = (a, b) => run(async () => { if (!me) throw new Error('ต่อกระเป๋าก่อน'); G.open(); if (D.box.kind > 0n) throw new Error(ERR.OPEN_BOX_FIRST); await send('ผสมแมว', view, 'fuse', [a, b]); await sync(); });

const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// Phone browsers have no wallet extension: open this page inside the wallet app, where a wallet is injected.
const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform);
const noWallet = () => phone ? `<a class="go" style="display:grid;place-items:center;text-decoration:none" href="https://link.metamask.io/dapp/${esc(location.host + location.pathname + location.search)}">เปิดเกมในแอป MetaMask</a><button class="alt" data-act="link">คัดลอกลิงก์เกม</button><p class="info note">ใช้ KUB Wallet: คัดลอกลิงก์ แล้ววางในเบราว์เซอร์ของแอป KUB Wallet<br>แมวและผลรอบที่เล่นในเบราว์เซอร์นี้จะไม่ตามไป ให้เล่นในแอปแล้วบันทึกผลที่นั่น</p>` : `<p class="info">ไม่พบกระเป๋าในเบราว์เซอร์นี้ ติดตั้ง MetaMask แล้วรีเฟรชหน้านี้</p>`;
addEventListener('ethereum#initialized', () => render(), { once: true });
const b = (a, t, c = 'alt', off) => `<button class="${c}" data-act="${a}" ${off || busy.endsWith('…') ? 'disabled' : ''}>${t}</button>`;
function render() {
  const el = $('chain'); if (!el) return; const typed = $('refIn')?.value;
  let h = C.testnet ? '<p class="info note"><b>เว็บทดสอบ KUB Testnet</b><br>เหรียญและแมวที่นี่ไม่มีมูลค่า <a target="_blank" rel="noopener" href="https://faucet.kubchain.com">ขอ tKUB ฟรี</a> · <a target="_blank" rel="noopener" href="deploy.html?net=25925">ขอ USDT ทดลอง</a></p>' : ''; h += busy ? `<p class="info" role="status">${esc(busy)}</p>` : '';
  if (!me) {
    const list = wallets.length ? wallets.map((w, i) => b('w' + i, 'เชื่อม ' + esc(w.info.name), 'go')).join('') : window.ethereum ? b('inj', 'เชื่อมกระเป๋า', 'go') : noWallet();
    h += `<p>ต่อกระเป๋า ${NET.name} แมวในกระเป๋าเป็น NFT ของคุณบน KUB แล้วยังได้ช่วยตีบอสจักรวาลและขึ้นตารางคะแนน</p>${list}`;
  } else if (D) {
    const box = D.box.kind > 0n;
    h += `<p><b>${short(me)}</b> · ${Number(formatEther(D.bal)).toFixed(3)} ${NET.sym} · แมวในกระเป๋า ${D.n} ตัว · QTE ต่อเนื่อง ${D.p.streak} วัน</p>${b('cats', 'ดูแมว จัดทีม และผสมแมว')}`;
    if (box) h += `<div class="info"><b>มีไข่รอฟักในกระเป๋า</b><p class="note">ฟักภายในราว 15 นาที ถ้าช้ากว่านั้นยังได้แมว แต่ไข่จากการเล่นจะได้เกรด N</p>${b('open', 'ฟักไข่', 'go')}</div>`;
    else if (G.last) h += `<div class="info"><b>รอบล่าสุด ${G.last.score.toLocaleString()} คะแนน</b>${b('save', 'บันทึกผลและรับไข่', 'go')}</div>`;
    else h += `<p class="info">เล่นจบหนึ่งรอบ แล้วกลับมาบันทึกผลเพื่อรับไข่</p>`;
    h += `<div class="info"><b>บอสจักรวาล เลเวล ${D.lv}</b><p class="note">พลังชีวิต ${D.hp}/${D.mx} ทุกคนช่วยกันตี อุกกาบาตที่คุณทำลายคือดาเมจ</p><div class="tr" ><i style="width:${Number(D.hp) / Number(D.mx) * 100}%"></i></div>${D.hit ? b('boss', 'รับไข่บอสที่ล้มแล้ว', 'go', box) : ''}</div>`;
    h += `<div class="info"><b>แมวพิเศษ เกรด SSR แน่นอน</b><p class="note">สุ่มเฉพาะหน้าตาและบุคลิก</p>${b('usdt', `ซื้อด้วย ${formatUnits(D.price, D.dec)} USDT`, 'go', box)}${!C.solana ? '' : D.p.solana ? '<p class="note">รับแมวพิเศษ Solana แล้ว</p>' : b('sol', 'รับฟรีด้วยการเซ็นบน Solana', 'go', box)}</div>`;
    h += `<div class="info"><b>ชวนเพื่อน ${D.p.invites}/3</b><p class="note">เพื่อนใช้โค้ดแล้วได้แมวแฝดคนละตัว</p>${D.p.runs > 0n ? `<button class="go" id="cCopy" data-act="copy">คัดลอกลิงก์เชิญ</button>` : '<p class="note">บันทึกผลหนึ่งรอบก่อน จึงจะชวนเพื่อนได้</p>'}${D.p.joined ? '' : `<label class="note" for="refIn">ใช้โค้ดของเพื่อน</label><input id="refIn" value="${esc(typed ?? ref ?? '')}" placeholder="วางลิงก์หรือที่อยู่ 0x…">${b('join', 'รับแมวแฝด')}`}</div>`;
    const rows = D.lb[0].map((a, i) => [a, D.lb[1][i]]).filter(r => r[1] > 0n);
    h += `<div class="info"><b>ตารางคะแนนบนเชน</b>${rows.map((r, i) => `<p>${i + 1}. ${short(r[0])}${r[0] === me ? ' (คุณ)' : ''} · ${Number(r[1]).toLocaleString()}</p>`).join('') || '<p class="note">ยังไม่มีใคร เป็นคนแรกเลย</p>'}</div>`;
  }
  if (log.length) h += `<div class="info"><b>รายการล่าสุด</b>${log.map(l => `<p class="note"><a target="_blank" rel="noopener" href="${l.sol ? `https://explorer.solana.com/tx/${encodeURIComponent(l.hash)}${l.sol === 'devnet' ? '?cluster=devnet' : ''}` : `${NET.scan}/tx/${encodeURIComponent(l.hash)}`}">${esc(l.name)}</a></p>`).join('')}</div>`;
  el.innerHTML = h;
}
$('chain').onclick = e => { const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return; if (a === 'inj') return run(() => connect(window.ethereum)); if (/^w\d+$/.test(a)) return run(() => connect(wallets[+a.slice(1)].provider)); run(act[a]); };
G.render = () => { render(); if (me) sync().catch(() => {}); };
render(); if (ref) G.open();
