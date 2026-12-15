require('@nomicfoundation/hardhat-toolbox');
module.exports={solidity:{version:'0.8.24',settings:{evmVersion:'istanbul',optimizer:{enabled:true,runs:200}}},networks:{hardhat:{chainId:96,hardfork:'istanbul'}},mocha:{timeout:300000}};
