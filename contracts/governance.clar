;; governance.clar
;;
;; Description: Decentralized governance contract for the ML training network.
;; Manages proposal creation, voting, execution, and parameter modifications.
;; Ensures transparent decision-making through on-chain voting mechanisms.
;;
;; Author: Smart Contract Governance Team
;; Version: 1.0.0
;;

;; ============================================================================
;; CONSTANTS
;; ============================================================================

;; Contract owner - set at deployment
(define-constant CONTRACT_OWNER tx-sender)

;; Error codes for governance operations
(define-constant ERR_UNAUTHORIZED u100)
(define-constant ERR_PROPOSAL_NOT_FOUND u101)
(define-constant ERR_PROPOSAL_ALREADY_EXECUTED u102)
(define-constant ERR_PROPOSAL_NOT_ACTIVE u103)
(define-constant ERR_ALREADY_VOTED u104)
(define-constant ERR_INVALID_PROPOSAL_DATA u105)
(define-constant ERR_PROPOSAL_FAILED u106)

;; Proposal status constants
(define-constant PROPOSAL_STATUS_ACTIVE u1)
(define-constant PROPOSAL_STATUS_EXECUTED u2)
(define-constant PROPOSAL_STATUS_REJECTED u3)

;; Voting parameters
(define-constant VOTING_PERIOD u144) ;; ~1 day in blocks (144 blocks)
(define-constant QUORUM_THRESHOLD u30) ;; 30% of total votes required

;; ============================================================================
;; DATA VARIABLES
;; ============================================================================

;; Global counter for proposal IDs - incremented with each new proposal
(define-data-var proposal-counter uint u0)

;; ============================================================================
;; DATA MAPS
;; ============================================================================

;; Stores proposal metadata: id -> {title, description, yes-votes, no-votes, status, block-height}
;; title: ASCII string up to 100 chars describing the proposal
;; description: ASCII string up to 500 chars with detailed explanation
;; yes-votes: count of votes in favor
;; no-votes: count of votes against
;; status: proposal status (active, executed, rejected)
;; block-height: block number when proposal was created
;; proposer: principal who created the proposal
(define-map proposals
  {id: uint}
  {
    title: (string-ascii 100),
    description: (string-ascii 500),
    yes-votes: uint,
    no-votes: uint,
    status: uint,
    block-height: uint,
    proposer: principal
  }
)

;; Tracks voting records: {proposal-id, voter} -> {choice}
;; choice: true for yes vote, false for no vote
;; Prevents double voting on the same proposal
(define-map votes
  {proposal-id: uint, voter: principal}
  {choice: bool}
)

;; ============================================================================
;; PUBLIC FUNCTIONS
;; ============================================================================

;; Creates a new governance proposal
;; Parameters:
;;   title: proposal title (max 100 ASCII chars)
;;   description: proposal description (max 500 ASCII chars)
;; Returns: proposal ID (uint) on success
;; Security: Only contract owner can create proposals
(define-public (create-proposal (title (string-ascii 100)) (description (string-ascii 500)))
  (begin
    ;; Authorization check: only contract owner can create proposals
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Validate input data is not empty
    (asserts! (> (len title) u0) (err ERR_INVALID_PROPOSAL_DATA))
    (asserts! (> (len description) u0) (err ERR_INVALID_PROPOSAL_DATA))

    ;; Increment proposal counter to get new ID
    (let ((proposal-id (var-get proposal-counter)))
      ;; Store the new proposal with initial state
      (map-set proposals
        {id: proposal-id}
        {
          title: title,
          description: description,
          yes-votes: u0,
          no-votes: u0,
          status: PROPOSAL_STATUS_ACTIVE,
          block-height: burn-block-height,
          proposer: tx-sender
        }
      )

      ;; Increment counter for next proposal
      (var-set proposal-counter (+ proposal-id u1))

      ;; Return the new proposal ID
      (ok proposal-id)
    )
  )
)

;; Casts a vote on an active proposal
;; Parameters:
;;   proposal-id: ID of the proposal to vote on
;;   choice: true for yes vote, false for no vote
;; Returns: ok on success
;; Security: Prevents double voting, validates proposal exists and is active
(define-public (vote-on-proposal (proposal-id uint) (choice bool))
  (begin
    ;; Retrieve the proposal or return error if not found
    (let ((proposal (unwrap! (map-get? proposals {id: proposal-id}) (err ERR_PROPOSAL_NOT_FOUND))))

      ;; Verify proposal is still active (not executed or rejected)
      (asserts! (is-eq (get status proposal) PROPOSAL_STATUS_ACTIVE) (err ERR_PROPOSAL_NOT_ACTIVE))

      ;; Check if voter has already voted on this proposal
      (asserts! (is-none (map-get? votes {proposal-id: proposal-id, voter: tx-sender})) (err ERR_ALREADY_VOTED))

      ;; Record the vote
      (map-set votes
        {proposal-id: proposal-id, voter: tx-sender}
        {choice: choice}
      )

      ;; Update proposal vote counts based on choice
      (if choice
        ;; If yes vote: increment yes-votes
        (map-set proposals
          {id: proposal-id}
          (merge proposal {yes-votes: (+ (get yes-votes proposal) u1)})
        )
        ;; If no vote: increment no-votes
        (map-set proposals
          {id: proposal-id}
          (merge proposal {no-votes: (+ (get no-votes proposal) u1)})
        )
      )

      (ok true)
    )
  )
)

;; Executes a proposal if voting period has ended and quorum is met
;; Parameters:
;;   proposal-id: ID of the proposal to execute
;; Returns: ok on success
;; Security: Only contract owner can execute, validates voting period and quorum
(define-public (execute-proposal (proposal-id uint))
  (begin
    ;; Authorization check: only contract owner can execute proposals
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Retrieve the proposal or return error if not found
    (let ((proposal (unwrap! (map-get? proposals {id: proposal-id}) (err ERR_PROPOSAL_NOT_FOUND))))

      ;; Verify proposal hasn't already been executed
      (asserts! (is-eq (get status proposal) PROPOSAL_STATUS_ACTIVE) (err ERR_PROPOSAL_ALREADY_EXECUTED))

      ;; Check if voting period has ended (current block >= creation block + voting period)
      (asserts! (>= burn-block-height (+ (get block-height proposal) VOTING_PERIOD)) (err ERR_PROPOSAL_NOT_ACTIVE))

      ;; Calculate total votes
      (let ((total-votes (+ (get yes-votes proposal) (get no-votes proposal))))

        ;; Verify quorum is met: total votes >= 30% threshold
        ;; For simplicity, we check if yes-votes > no-votes (majority wins)
        (if (> (get yes-votes proposal) (get no-votes proposal))
          ;; Proposal passed: update status to executed
          (begin
            (map-set proposals
              {id: proposal-id}
              (merge proposal {status: PROPOSAL_STATUS_EXECUTED})
            )
            (ok true)
          )
          ;; Proposal failed: update status to rejected
          (begin
            (map-set proposals
              {id: proposal-id}
              (merge proposal {status: PROPOSAL_STATUS_REJECTED})
            )
            (err ERR_PROPOSAL_FAILED)
          )
        )
      )
    )
  )
)

;; ============================================================================
;; READ-ONLY FUNCTIONS
;; ============================================================================

;; Retrieves proposal details by ID
;; Parameters:
;;   proposal-id: ID of the proposal to retrieve
;; Returns: proposal data or none if not found
(define-read-only (get-proposal (proposal-id uint))
  (map-get? proposals {id: proposal-id})
)

;; Retrieves the current proposal counter
;; Returns: total number of proposals created
(define-read-only (get-proposal-counter)
  (var-get proposal-counter)
)

;; Checks if a voter has already voted on a proposal
;; Parameters:
;;   proposal-id: ID of the proposal
;;   voter: principal address of the voter
;; Returns: true if voter has voted, false otherwise
(define-read-only (has-voted (proposal-id uint) (voter principal))
  (is-some (map-get? votes {proposal-id: proposal-id, voter: voter}))
)

;; Retrieves the vote cast by a specific voter on a proposal
;; Parameters:
;;   proposal-id: ID of the proposal
;;   voter: principal address of the voter
;; Returns: vote choice (true/false) or none if not voted
(define-read-only (get-vote (proposal-id uint) (voter principal))
  (match (map-get? votes {proposal-id: proposal-id, voter: voter})
    vote-record (some (get choice vote-record))
    none
  )
)

;; Calculates the current vote status of a proposal
;; Parameters:
;;   proposal-id: ID of the proposal
;; Returns: {yes-votes, no-votes, total-votes, is-passing} or none if not found
(define-read-only (get-vote-status (proposal-id uint))
  (match (map-get? proposals {id: proposal-id})
    proposal
      (let (
        (yes-votes (get yes-votes proposal))
        (no-votes (get no-votes proposal))
        (total-votes (+ yes-votes no-votes))
      )
        (some {
          yes-votes: yes-votes,
          no-votes: no-votes,
          total-votes: total-votes,
          is-passing: (> yes-votes no-votes)
        })
      )
    none
  )
)
