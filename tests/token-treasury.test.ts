
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

describe("token-treasury contract", () => {
  describe("Token Minting", () => {
    it("should allow contract owner to mint tokens", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(1000000), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject minting from non-owner", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(1000000), Cl.principal(wallet1)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(200)); // ERR_UNAUTHORIZED
    });

    it("should reject minting zero amount", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(203)); // ERR_INVALID_AMOUNT
    });

    it("should reject minting beyond total supply", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(100000001000000), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(206)); // ERR_MINT_FAILED
    });

    it("should update balance after minting", () => {
      // Mint tokens
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(5000000), Cl.principal(wallet1)],
        deployer
      );

      // Check balance
      const balance = simnet.callReadOnlyFn(
        "token-treasury",
        "get-balance",
        [Cl.principal(wallet1)],
        deployer
      );

      expect(balance.result).toBeUint(5000000);
    });

    it("should update total supply after minting", () => {
      // Mint tokens
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(3000000), Cl.principal(wallet1)],
        deployer
      );

      // Check total supply
      const supply = simnet.callReadOnlyFn(
        "token-treasury",
        "get-total-supply",
        [],
        deployer
      );

      expect(supply.result).toBeUint(3000000);
    });
  });

  describe("Token Transfer", () => {
    it("should allow transfer between accounts", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Transfer from wallet1 to wallet2
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer",
        [Cl.uint(5000000), Cl.principal(wallet1), Cl.principal(wallet2)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject transfer from non-sender", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Try to transfer as wallet2 (not the sender)
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer",
        [Cl.uint(5000000), Cl.principal(wallet1), Cl.principal(wallet2)],
        wallet2
      );

      expect(result.result).toBeErr(Cl.uint(200)); // ERR_UNAUTHORIZED
    });

    it("should reject transfer with insufficient balance", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(5000000), Cl.principal(wallet1)],
        deployer
      );

      // Try to transfer more than balance
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer",
        [Cl.uint(10000000), Cl.principal(wallet1), Cl.principal(wallet2)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(201)); // ERR_INSUFFICIENT_BALANCE
    });

    it("should reject transfer of zero amount", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Try to transfer zero
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer",
        [Cl.uint(0), Cl.principal(wallet1), Cl.principal(wallet2)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(203)); // ERR_INVALID_AMOUNT
    });

    it("should update balances after transfer", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Transfer from wallet1 to wallet2
      simnet.callPublicFn(
        "token-treasury",
        "transfer",
        [Cl.uint(3000000), Cl.principal(wallet1), Cl.principal(wallet2)],
        wallet1
      );

      // Check wallet1 balance
      const balance1 = simnet.callReadOnlyFn(
        "token-treasury",
        "get-balance",
        [Cl.principal(wallet1)],
        deployer
      );

      // Check wallet2 balance
      const balance2 = simnet.callReadOnlyFn(
        "token-treasury",
        "get-balance",
        [Cl.principal(wallet2)],
        deployer
      );

      expect(balance1.result).toBeUint(7000000);
      expect(balance2.result).toBeUint(3000000);
    });
  });

  describe("Token Approval & TransferFrom", () => {
    it("should allow approval of spender", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "approve",
        [Cl.principal(wallet2), Cl.uint(5000000)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject approval of zero amount", () => {
      const result = simnet.callPublicFn(
        "token-treasury",
        "approve",
        [Cl.principal(wallet2), Cl.uint(0)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(203)); // ERR_INVALID_AMOUNT
    });

    it("should allow transfer-from with sufficient allowance", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Approve wallet2 to spend
      simnet.callPublicFn(
        "token-treasury",
        "approve",
        [Cl.principal(wallet2), Cl.uint(5000000)],
        wallet1
      );

      // Transfer from wallet1 to wallet3 using wallet2
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer-from",
        [Cl.uint(3000000), Cl.principal(wallet1), Cl.principal(wallet3)],
        wallet2
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject transfer-from with insufficient allowance", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Approve wallet2 to spend only 2000000
      simnet.callPublicFn(
        "token-treasury",
        "approve",
        [Cl.principal(wallet2), Cl.uint(2000000)],
        wallet1
      );

      // Try to transfer more than allowance
      const result = simnet.callPublicFn(
        "token-treasury",
        "transfer-from",
        [Cl.uint(5000000), Cl.principal(wallet1), Cl.principal(wallet3)],
        wallet2
      );

      expect(result.result).toBeErr(Cl.uint(202)); // ERR_INSUFFICIENT_ALLOWANCE
    });

    it("should decrease allowance after transfer-from", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Approve wallet2 to spend 5000000
      simnet.callPublicFn(
        "token-treasury",
        "approve",
        [Cl.principal(wallet2), Cl.uint(5000000)],
        wallet1
      );

      // Transfer 3000000 from wallet1 to wallet3 using wallet2
      simnet.callPublicFn(
        "token-treasury",
        "transfer-from",
        [Cl.uint(3000000), Cl.principal(wallet1), Cl.principal(wallet3)],
        wallet2
      );

      // Check remaining allowance
      const allowance = simnet.callReadOnlyFn(
        "token-treasury",
        "get-allowance",
        [Cl.principal(wallet1), Cl.principal(wallet2)],
        deployer
      );

      expect(allowance.result).toBeUint(2000000);
    });
  });

  describe("Token Burning", () => {
    it("should allow burning tokens", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Burn tokens
      const result = simnet.callPublicFn(
        "token-treasury",
        "burn",
        [Cl.uint(3000000), Cl.principal(wallet1)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject burning from non-owner", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Try to burn as wallet2
      const result = simnet.callPublicFn(
        "token-treasury",
        "burn",
        [Cl.uint(3000000), Cl.principal(wallet1)],
        wallet2
      );

      expect(result.result).toBeErr(Cl.uint(200)); // ERR_UNAUTHORIZED
    });

    it("should reject burning with insufficient balance", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(5000000), Cl.principal(wallet1)],
        deployer
      );

      // Try to burn more than balance
      const result = simnet.callPublicFn(
        "token-treasury",
        "burn",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(201)); // ERR_INSUFFICIENT_BALANCE
    });

    it("should update balance after burning", () => {
      // Mint tokens to wallet1
      simnet.callPublicFn(
        "token-treasury",
        "mint",
        [Cl.uint(10000000), Cl.principal(wallet1)],
        deployer
      );

      // Burn tokens
      simnet.callPublicFn(
        "token-treasury",
        "burn",
        [Cl.uint(3000000), Cl.principal(wallet1)],
        wallet1
      );

      // Check balance
      const balance = simnet.callReadOnlyFn(
        "token-treasury",
        "get-balance",
        [Cl.principal(wallet1)],
        deployer
      );

      expect(balance.result).toBeUint(7000000);
    });
  });

  describe("Read-Only Functions", () => {
    it("should return zero balance for new account", () => {
      const balance = simnet.callReadOnlyFn(
        "token-treasury",
        "get-balance",
        [Cl.principal(wallet1)],
        deployer
      );

      expect(balance.result).toBeUint(0);
    });

    it("should return max supply", () => {
      const maxSupply = simnet.callReadOnlyFn(
        "token-treasury",
        "get-max-supply",
        [],
        deployer
      );

      expect(maxSupply.result).toBeUint(100000000000000);
    });

    it("should return token info", () => {
      const info = simnet.callReadOnlyFn(
        "token-treasury",
        "get-token-info",
        [],
        deployer
      );

      expect(info.result).toBeDefined();
    });

    it("should return zero allowance for new approval", () => {
      const allowance = simnet.callReadOnlyFn(
        "token-treasury",
        "get-allowance",
        [Cl.principal(wallet1), Cl.principal(wallet2)],
        deployer
      );

      expect(allowance.result).toBeUint(0);
    });
  });
});
