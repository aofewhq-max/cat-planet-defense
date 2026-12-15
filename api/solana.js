// GET: latest Solana blockhash. POST {signature, player}: checks the memo transaction, then signs a claim for CatHouse.sol.
// Env: SIGNER_KEY (a fresh key that holds no funds), CONTRACT, CHAIN_ID (96), SOLANA_CLUSTER (mainnet or devnet), SOLANA_RPC (optional).
import { AbiCoder, Wallet, getAddress, getBytes, id, isAddress, keccak256 } from 'ethers';
const cluster = process.env.SOLANA_CLUSTER === 'devnet' ? 'devnet' : 'mainnet';
const RPC = process.env.SOLANA_RPC || (cluster === 'devnet' ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com');
const MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
async function rpc(method, params) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
export function memoMatches(tx, player) {
  return !!tx && !!tx.meta && tx.meta.err === null && tx.transaction.message.instructions.some(i => i.programId === MEMO && i.parsed === 'cat-house:' + player.toLowerCase());
}
export async function proof(key, chainId, contract, player, signature) {
  const solTx = id(signature);
  const digest = keccak256(AbiCoder.defaultAbiCoder().encode(['uint256', 'address', 'address', 'bytes32'], [chainId, contract, player, solTx]));
  return { solTx, proof: await new Wallet(key).signMessage(getBytes(digest)) };
}
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') { const r = await rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]); res.setHeader('cache-control', 'no-store'); return res.status(200).json({ blockhash: r.value.blockhash, cluster }); }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const { signature, player } = req.body || {};
    if (typeof signature !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature) || !isAddress(player)) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
    if (!process.env.SIGNER_KEY || !process.env.CONTRACT) return res.status(500).json({ error: 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า SIGNER_KEY และ CONTRACT' });
    const tx = await rpc('getTransaction', [signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 1 }]);
    if (!tx) return res.status(200).json({ retry: true, error: 'ยังไม่พบรายการบน Solana ลองอีกครั้ง' });
    if (!memoMatches(tx, player)) return res.status(400).json({ error: 'รายการ Solana นี้ไม่ใช่ของกระเป๋า KUB นี้' });
    return res.status(200).json(await proof(process.env.SIGNER_KEY, process.env.CHAIN_ID || 96, getAddress(process.env.CONTRACT), getAddress(player), signature));
  } catch (e) { console.error(e); return res.status(502).json({ retry: true, error: 'เชื่อมต่อ Solana ไม่สำเร็จ ลองอีกครั้ง' }); }
}
