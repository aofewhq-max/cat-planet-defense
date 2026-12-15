# ทดสอบ CatHouse.sol (Hardhat, 26 ข้อ)
ทำในโฟลเดอร์ว่างนอก repo: `npm i hardhat@2 @nomicfoundation/hardhat-toolbox@5 @openzeppelin/contracts@5.0.2`
1. วาง `hardhat.config.js` ไว้ที่ราก, `MockUSDT.sol` ใน `contracts/`, `cat.js` ใน `test/`
2. คัดลอก `contracts/CatHouse.sol` ไปไว้ใน `contracts/` แล้วตัด `@5.0.2` ออกจากบรรทัด import เฉพาะสำเนานี้
3. คัดลอก `api/solana.js` เป็น `api-solana.mjs` แล้วตั้ง `API=file:///<ที่อยู่เต็มของไฟล์>`
4. `npx hardhat test`
