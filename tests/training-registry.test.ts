
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

// Helper function to create a 64-byte hash
function createHash(value: string): Buffer {
  const hash = Buffer.alloc(64);
  const valueBytes = Buffer.from(value);
  valueBytes.copy(hash);
  return hash;
}

describe("training-registry contract", () => {
  describe("Training Session Creation", () => {
    it("should allow contract owner to create a training session", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      const result = simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      expect(result.result).toBeOk(Cl.uint(0));
    });

    it("should reject session creation from non-owner", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      const result = simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(300)); // ERR_UNAUTHORIZED
    });

    it("should reject session with invalid model hash size", () => {
      const modelHash = Buffer.from("short");
      const datasetHash = createHash("dataset-v1");

      const result = simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(307)); // ERR_INVALID_HASH
    });

    it("should reject session with invalid dataset hash size", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = Buffer.from("short");

      const result = simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(307)); // ERR_INVALID_HASH
    });

    it("should increment session counter on each creation", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create first session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Create second session
      const result = simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      expect(result.result).toBeOk(Cl.uint(1));
    });
  });

  describe("Participant Registration", () => {
    it("should allow registering a participant in an active session", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      const result = simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject participant registration from non-owner", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Try to register as non-owner
      const result = simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(300)); // ERR_UNAUTHORIZED
    });

    it("should reject registering participant in non-existent session", () => {
      const result = simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(999), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(301)); // ERR_SESSION_NOT_FOUND
    });

    it("should reject duplicate participant registration", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant first time
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Try to register same participant again
      const result = simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(306)); // ERR_PARTICIPANT_ALREADY_REGISTERED
    });

    it("should check if participant is registered", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Check if registered
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "is-participant-registered",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeBool(true);
    });

    it("should return false for unregistered participant", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Check if registered (without registering)
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "is-participant-registered",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeBool(false);
    });
  });

  describe("Model Updates", () => {
    it("should allow registered participant to submit model update", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const updatedModelHash = createHash("model-v2");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Submit model update
      const result = simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash), Cl.int(9500)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.uint(1));
    });

    it("should reject model update from unregistered participant", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const updatedModelHash = createHash("model-v2");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Try to submit without registering
      const result = simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash), Cl.int(9500)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(305)); // ERR_PARTICIPANT_NOT_FOUND
    });

    it("should reject model update with invalid hash size", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const invalidHash = Buffer.from("short");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Try to submit with invalid hash
      const result = simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(invalidHash), Cl.int(9500)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(307)); // ERR_INVALID_HASH
    });

    it("should track model version increments", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const updatedModelHash1 = createHash("model-v2");
      const updatedModelHash2 = createHash("model-v3");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Submit first update
      simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash1), Cl.int(9500)],
        wallet1
      );

      // Submit second update
      const result = simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash2), Cl.int(9600)],
        wallet1
      );

      expect(result.result).toBeOk(Cl.uint(2));
    });

    it("should retrieve latest model metadata", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const updatedModelHash = createHash("model-v2");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Submit model update
      simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash), Cl.int(9500)],
        wallet1
      );

      // Get latest model
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-latest-model",
        [Cl.uint(0)],
        deployer
      );

      expect(result.result).toBeDefined();
    });
  });

  describe("Session Completion", () => {
    it("should allow contract owner to complete a session", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Complete session
      const result = simnet.callPublicFn(
        "training-registry",
        "complete-training-session",
        [Cl.uint(0)],
        deployer
      );

      expect(result.result).toBeOk(Cl.bool(true));
    });

    it("should reject session completion from non-owner", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Try to complete as non-owner
      const result = simnet.callPublicFn(
        "training-registry",
        "complete-training-session",
        [Cl.uint(0)],
        wallet1
      );

      expect(result.result).toBeErr(Cl.uint(300)); // ERR_UNAUTHORIZED
    });

    it("should reject completion of non-existent session", () => {
      const result = simnet.callPublicFn(
        "training-registry",
        "complete-training-session",
        [Cl.uint(999)],
        deployer
      );

      expect(result.result).toBeErr(Cl.uint(301)); // ERR_SESSION_NOT_FOUND
    });
  });

  describe("Read-Only Functions", () => {
    it("should retrieve training session details", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Get session
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-training-session",
        [Cl.uint(0)],
        deployer
      );

      expect(result.result).toBeDefined();
    });

    it("should return none for non-existent session", () => {
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-training-session",
        [Cl.uint(999)],
        deployer
      );

      expect(result.result).toBeNone();
    });

    it("should track session counter correctly", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create multiple sessions
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      const counter = simnet.callReadOnlyFn(
        "training-registry",
        "get-session-counter",
        [],
        deployer
      );

      expect(counter.result).toBeUint(2);
    });

    it("should get session status", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Get status
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-session-status",
        [Cl.uint(0)],
        deployer
      );

      expect(result.result).toBeSome(Cl.stringAscii("active"));
    });

    it("should retrieve participant info", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Get participant info
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-participant-info",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      expect(result.result).toBeDefined();
    });

    it("should get current model version", () => {
      const modelHash = createHash("model-v1");
      const datasetHash = createHash("dataset-v1");
      const updatedModelHash = createHash("model-v2");

      // Create session
      simnet.callPublicFn(
        "training-registry",
        "create-training-session",
        [Cl.buffer(modelHash), Cl.buffer(datasetHash)],
        deployer
      );

      // Register participant
      simnet.callPublicFn(
        "training-registry",
        "register-participant",
        [Cl.uint(0), Cl.principal(wallet1)],
        deployer
      );

      // Submit model update
      simnet.callPublicFn(
        "training-registry",
        "submit-model-update",
        [Cl.uint(0), Cl.buffer(updatedModelHash), Cl.int(9500)],
        wallet1
      );

      // Get current version
      const result = simnet.callReadOnlyFn(
        "training-registry",
        "get-current-model-version",
        [Cl.uint(0)],
        deployer
      );

      expect(result.result).toBeSome(Cl.uint(1));
    });
  });
});
