;; training-registry.clar
;;
;; Description: Training registry contract for decentralized ML model training.
;; Manages training session registration, participant tracking, and model metadata.
;; Enables transparent coordination of distributed training processes on-chain.
;;
;; Author: Smart Contract Governance Team
;; Version: 1.0.0
;;

;; ============================================================================
;; CONSTANTS
;; ============================================================================

;; Contract owner - set at deployment
(define-constant CONTRACT_OWNER tx-sender)

;; Training session status constants
(define-constant SESSION_STATUS_ACTIVE u1)
(define-constant SESSION_STATUS_COMPLETED u2)
(define-constant SESSION_STATUS_CANCELLED u3)

;; Error codes for training registry operations
(define-constant ERR_UNAUTHORIZED u300)
(define-constant ERR_SESSION_NOT_FOUND u301)
(define-constant ERR_SESSION_ALREADY_EXISTS u302)
(define-constant ERR_SESSION_NOT_ACTIVE u303)
(define-constant ERR_INVALID_SESSION_DATA u304)
(define-constant ERR_PARTICIPANT_NOT_FOUND u305)
(define-constant ERR_PARTICIPANT_ALREADY_REGISTERED u306)
(define-constant ERR_INVALID_HASH u307)

;; Hash size constants (64 bytes for SHA-256)
(define-constant HASH_SIZE u64)

;; ============================================================================
;; DATA VARIABLES
;; ============================================================================

;; Global counter for training session IDs
(define-data-var session-counter uint u0)

;; ============================================================================
;; DATA MAPS
;; ============================================================================

;; Stores training session metadata
;; session-id -> {initiator, model-hash, dataset-hash, status, block-height, participant-count}
;; initiator: principal who created the training session
;; model-hash: SHA-256 hash of the initial model (64 bytes)
;; dataset-hash: SHA-256 hash of the dataset (64 bytes)
;; status: current session status (active, completed, cancelled)
;; block-height: block number when session was created
;; participant-count: number of registered participants
(define-map training-sessions
  {session-id: uint}
  {
    initiator: principal,
    model-hash: (buff 64),
    dataset-hash: (buff 64),
    status: uint,
    block-height: uint,
    participant-count: uint
  }
)

;; Tracks participants in each training session
;; {session-id, participant} -> {joined-at, contribution-count}
;; joined-at: block height when participant joined
;; contribution-count: number of contributions submitted
(define-map session-participants
  {session-id: uint, participant: principal}
  {joined-at: uint, contribution-count: uint}
)

;; Stores model metadata for each session
;; {session-id, version} -> {model-hash, accuracy, uploader, timestamp}
;; model-hash: SHA-256 hash of the model checkpoint
;; accuracy: model accuracy metric (as integer, e.g., 9500 = 95.00%)
;; uploader: principal who submitted this model version
;; timestamp: block height when model was submitted
(define-map model-metadata
  {session-id: uint, version: uint}
  {
    model-hash: (buff 64),
    accuracy: int,
    uploader: principal,
    timestamp: uint
  }
)

;; Tracks current model version for each session
;; session-id -> current-version
(define-map session-model-versions
  {session-id: uint}
  {current-version: uint}
)

;; ============================================================================
;; PUBLIC FUNCTIONS
;; ============================================================================

;; Creates a new training session
;; Parameters:
;;   model-hash: SHA-256 hash of initial model (64 bytes)
;;   dataset-hash: SHA-256 hash of dataset (64 bytes)
;; Returns: session ID (uint) on success
;; Security: Only contract owner can create sessions, validates hash sizes
(define-public (create-training-session (model-hash (buff 64)) (dataset-hash (buff 64)))
  (begin
    ;; Authorization check: only contract owner can create sessions
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Validate model hash is correct size
    (asserts! (is-eq (len model-hash) HASH_SIZE) (err ERR_INVALID_HASH))

    ;; Validate dataset hash is correct size
    (asserts! (is-eq (len dataset-hash) HASH_SIZE) (err ERR_INVALID_HASH))

    ;; Get new session ID
    (let ((session-id (var-get session-counter)))

      ;; Create new training session
      (map-set training-sessions
        {session-id: session-id}
        {
          initiator: tx-sender,
          model-hash: model-hash,
          dataset-hash: dataset-hash,
          status: SESSION_STATUS_ACTIVE,
          block-height: burn-block-height,
          participant-count: u0
        }
      )

      ;; Initialize model version tracking
      (map-set session-model-versions
        {session-id: session-id}
        {current-version: u0}
      )

      ;; Increment session counter
      (var-set session-counter (+ session-id u1))

      ;; Return new session ID
      (ok session-id)
    )
  )
)

;; Registers a participant in a training session
;; Parameters:
;;   session-id: ID of the training session
;;   participant: principal of the participant to register
;; Returns: ok on success
;; Security: Only contract owner can register participants, validates session exists and is active
(define-public (register-participant (session-id uint) (participant principal))
  (begin
    ;; Authorization check: only contract owner can register participants
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Retrieve the session or return error if not found
    (let ((session (unwrap! (map-get? training-sessions {session-id: session-id}) (err ERR_SESSION_NOT_FOUND))))

      ;; Verify session is active
      (asserts! (is-eq (get status session) SESSION_STATUS_ACTIVE) (err ERR_SESSION_NOT_ACTIVE))

      ;; Check participant is not already registered
      (asserts! (is-none (map-get? session-participants {session-id: session-id, participant: participant})) (err ERR_PARTICIPANT_ALREADY_REGISTERED))

      ;; Register participant
      (map-set session-participants
        {session-id: session-id, participant: participant}
        {joined-at: burn-block-height, contribution-count: u0}
      )

      ;; Increment participant count
      (map-set training-sessions
        {session-id: session-id}
        (merge session {participant-count: (+ (get participant-count session) u1)})
      )

      (ok true)
    )
  )
)

;; Submits a model update for a training session
;; Parameters:
;;   session-id: ID of the training session
;;   model-hash: SHA-256 hash of the updated model (64 bytes)
;;   accuracy: model accuracy metric (as integer)
;; Returns: ok on success
;; Security: Only registered participants can submit models, validates session and hash
(define-public (submit-model-update (session-id uint) (model-hash (buff 64)) (accuracy int))
  (begin
    ;; Validate model hash is correct size
    (asserts! (is-eq (len model-hash) HASH_SIZE) (err ERR_INVALID_HASH))

    ;; Retrieve the session or return error if not found
    (let ((session (unwrap! (map-get? training-sessions {session-id: session-id}) (err ERR_SESSION_NOT_FOUND))))

      ;; Verify session is active
      (asserts! (is-eq (get status session) SESSION_STATUS_ACTIVE) (err ERR_SESSION_NOT_ACTIVE))

      ;; Verify caller is a registered participant
      (let ((participant (unwrap! (map-get? session-participants {session-id: session-id, participant: tx-sender}) (err ERR_PARTICIPANT_NOT_FOUND))))

        ;; Get current model version
        (let ((version-info (unwrap! (map-get? session-model-versions {session-id: session-id}) (err ERR_SESSION_NOT_FOUND))))

          ;; Calculate next version number
          (let ((next-version (+ (get current-version version-info) u1)))

            ;; Store model metadata
            (map-set model-metadata
              {session-id: session-id, version: next-version}
              {
                model-hash: model-hash,
                accuracy: accuracy,
                uploader: tx-sender,
                timestamp: burn-block-height
              }
            )

            ;; Update current version
            (map-set session-model-versions
              {session-id: session-id}
              {current-version: next-version}
            )

            ;; Increment participant's contribution count
            (map-set session-participants
              {session-id: session-id, participant: tx-sender}
              (merge participant {contribution-count: (+ (get contribution-count participant) u1)})
            )

            (ok next-version)
          )
        )
      )
    )
  )
)

;; Completes a training session
;; Parameters:
;;   session-id: ID of the training session to complete
;; Returns: ok on success
;; Security: Only contract owner can complete sessions
(define-public (complete-training-session (session-id uint))
  (begin
    ;; Authorization check: only contract owner can complete sessions
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Retrieve the session or return error if not found
    (let ((session (unwrap! (map-get? training-sessions {session-id: session-id}) (err ERR_SESSION_NOT_FOUND))))

      ;; Verify session is active
      (asserts! (is-eq (get status session) SESSION_STATUS_ACTIVE) (err ERR_SESSION_NOT_ACTIVE))

      ;; Update session status to completed
      (map-set training-sessions
        {session-id: session-id}
        (merge session {status: SESSION_STATUS_COMPLETED})
      )

      (ok true)
    )
  )
)

;; ============================================================================
;; READ-ONLY FUNCTIONS
;; ============================================================================

;; Retrieves training session details
;; Parameters:
;;   session-id: ID of the training session
;; Returns: session data or none if not found
(define-read-only (get-training-session (session-id uint))
  (map-get? training-sessions {session-id: session-id})
)

;; Retrieves the current session counter
;; Returns: total number of training sessions created
(define-read-only (get-session-counter)
  (var-get session-counter)
)

;; Checks if a participant is registered in a session
;; Parameters:
;;   session-id: ID of the training session
;;   participant: principal to check
;; Returns: true if registered, false otherwise
(define-read-only (is-participant-registered (session-id uint) (participant principal))
  (is-some (map-get? session-participants {session-id: session-id, participant: participant}))
)

;; Retrieves participant information for a session
;; Parameters:
;;   session-id: ID of the training session
;;   participant: principal of the participant
;; Returns: participant data or none if not found
(define-read-only (get-participant-info (session-id uint) (participant principal))
  (map-get? session-participants {session-id: session-id, participant: participant})
)

;; Retrieves model metadata for a specific version
;; Parameters:
;;   session-id: ID of the training session
;;   version: version number of the model
;; Returns: model metadata or none if not found
(define-read-only (get-model-metadata (session-id uint) (version uint))
  (map-get? model-metadata {session-id: session-id, version: version})
)

;; Retrieves the current model version for a session
;; Parameters:
;;   session-id: ID of the training session
;; Returns: current version number or none if not found
(define-read-only (get-current-model-version (session-id uint))
  (match (map-get? session-model-versions {session-id: session-id})
    version-info (some (get current-version version-info))
    none
  )
)

;; Retrieves the latest model metadata for a session
;; Parameters:
;;   session-id: ID of the training session
;; Returns: latest model metadata or none if no models submitted
(define-read-only (get-latest-model (session-id uint))
  (match (map-get? session-model-versions {session-id: session-id})
    version-info
      (map-get? model-metadata {session-id: session-id, version: (get current-version version-info)})
    none
  )
)

;; Gets session status as a readable string
;; Parameters:
;;   session-id: ID of the training session
;; Returns: status string or none if not found
(define-read-only (get-session-status (session-id uint))
  (match (map-get? training-sessions {session-id: session-id})
    session
      (let ((status (get status session)))
        (if (is-eq status SESSION_STATUS_ACTIVE)
          (some "active")
          (if (is-eq status SESSION_STATUS_COMPLETED)
            (some "completed")
            (if (is-eq status SESSION_STATUS_CANCELLED)
              (some "cancelled")
              none
            )
          )
        )
      )
    none
  )
)
