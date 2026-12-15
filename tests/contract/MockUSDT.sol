// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
// Like the old USDT: approve/transferFrom return nothing, and a non-zero allowance must be cleared first.
contract MockUSDT {
  mapping(address=>uint256) public balanceOf; mapping(address=>mapping(address=>uint256)) public allowance; uint8 public constant decimals=6;
  function mint(address a,uint256 v) external { balanceOf[a]+=v; }
  function approve(address s,uint256 v) external { require(v==0||allowance[msg.sender][s]==0,"CLEAR_FIRST"); allowance[msg.sender][s]=v; }
  function transferFrom(address f,address t,uint256 v) external { allowance[f][msg.sender]-=v; balanceOf[f]-=v; balanceOf[t]+=v; }
}
