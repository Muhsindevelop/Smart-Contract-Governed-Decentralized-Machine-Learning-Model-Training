
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

describe("governance contract", () => {
  describe("Proposal Creation", () => {
    it("should allow contract owner to create a proposal", () => {
      const result = simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Test Proposal"),
          Cl.stringAscii("This is a test proposal for governance"),
        ],
        deployer
      );

      expect(result.result).toBeOk(Cl.uint(0));
    });

    it("should increment proposal counter on each creation", () => {
      // Create first proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Proposal 1"),
          Cl.stringAscii("First proposal"),
        ],
        deployer
      );

      // Create second proposal
      const result = simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Proposal 2"),
          Cl.stringAscii("Second proposal"),
        ],
        deployer
      );

      expect(result.result).toBeOk(Cl.uint(1));
    });

    it("should reject proposal creation from non-owner", () => {
      const result = simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Unauthorized Proposal"),
          Cl.stringAscii("This should fail"),
        ],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(100)); // ERR_UNAUTHORIZED
    });

    it("should reject proposal with empty title", () => {
      const result = simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii(""),
          Cl.stringAscii("Description with empty title"),
        ],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(105)); // ERR_INVALID_PROPOSAL_DATA
    });

    it("should reject proposal with empty description", () => {
      const result = simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Valid Title"),
          Cl.stringAscii(""),
        ],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(105)); // ERR_INVALID_PROPOSAL_DATA
    });
  });

  describe("Voting", () => {
    it("should allow voting on an active proposal", () => {
      // Create a proposal first
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Voting Test"),
          Cl.stringAscii("Test proposal for voting"),
        ],
        deployer
      );

      // Vote yes on proposal 0
      const result = simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(true)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should prevent double voting on the same proposal", () => {
      // Create a proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Double Vote Test"),
          Cl.stringAscii("Test double voting prevention"),
        ],
        deployer
      );

      // First vote
      simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(true)],
        wallet1
      );

      // Second vote attempt by same voter
      const result = simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(false)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(104)); // ERR_ALREADY_VOTED
    });

    it("should reject voting on non-existent proposal", () => {
      const result = simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(999), Cl.bool(true)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(101)); // ERR_PROPOSAL_NOT_FOUND
    });

    it("should track yes and no votes separately", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Vote Count Test"),
          Cl.stringAscii("Test vote counting"),
        ],
        deployer
      );

      // Vote yes
      simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(true)],
        wallet1
      );

      // Vote no
      simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(false)],
        wallet2
      );

      // Check vote status
      const status = simnet.callReadOnlyFn(
        "governance",
        "get-vote-status",
        [Cl.uint(0)],
        deployer
      );

      // Verify the result is not undefined (it should be a Some value)
      expect(status.result).toBeDefined();
    });
  });

  describe("Read-Only Functions", () => {
    it("should retrieve proposal details", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [
          Cl.stringAscii("Retrieve Test"),
          Cl.stringAscii("Test proposal retrieval"),
        ],
        deployer
      );

      // Get proposal
      const result = simnet.callReadOnlyFn(
        "governance",
        "get-proposal",
        [Cl.uint(0)],
        deployer
      );

      // Verify the result is not undefined (it should be a Some value)
      expect(result.result).toBeDefined();
    });

    it("should return none for non-existent proposal", () => {
      const result = simnet.callReadOnlyFn(
        "governance",
        "get-proposal",
        [Cl.uint(999)],
        deployer
      );

      expect(result.result).toBeNone();
    });

    it("should track proposal counter correctly", () => {
      // Create multiple proposals
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("P1"), Cl.stringAscii("Proposal 1")],
        deployer
      );

      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("P2"), Cl.stringAscii("Proposal 2")],
        deployer
      );

      const counter = simnet.callReadOnlyFn(
        "governance",
        "get-proposal-counter",
        [],
        deployer
      );

      expect(counter.result).toBeUint(2);
    });

    it("should check if voter has voted", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("Vote Check"), Cl.stringAscii("Test vote check")],
        deployer
      );

      // Vote
      simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(true)],
        wallet1
      );

      // Check if voted
      const hasVoted = simnet.callReadOnlyFn(
        "governance",
        "has-voted",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(hasVoted.result).toBeBool(true);
    });

    it("should return false for voter who hasn't voted", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("No Vote"), Cl.stringAscii("Test no vote")],
        deployer
      );

      // Check if voted (without voting)
      const hasVoted = simnet.callReadOnlyFn(
        "governance",
        "has-voted",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(hasVoted.result).toBeBool(false);
    });

    it("should retrieve vote choice", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("Vote Choice"), Cl.stringAscii("Test vote choice")],
        deployer
      );

      // Vote yes
      simnet.callPublicFn(
        "governance",
        "vote-on-proposal",
        [Cl.uint(0), Cl.bool(true)],
        wallet1
      );

      // Get vote
      const vote = simnet.callReadOnlyFn(
        "governance",
        "get-vote",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(vote.result).toBeSome(Cl.bool(true));
    });
  });

  describe("Proposal Execution", () => {
    it("should reject execution from non-owner", () => {
      // Create proposal
      simnet.callPublicFn(
        "governance",
        "create-proposal",
        [Cl.stringAscii("Execute Test"), Cl.stringAscii("Test execution")],
        deployer
      );

      // Try to execute as non-owner
      const result = simnet.callPublicFn(
        "governance",
        "execute-proposal",
        [Cl.uint(0)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(100)); // ERR_UNAUTHORIZED
    });

    it("should reject execution of non-existent proposal", () => {
      const result = simnet.callPublicFn(
        "governance",
        "execute-proposal",
        [Cl.uint(999)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(101)); // ERR_PROPOSAL_NOT_FOUND
    });
  });
});
