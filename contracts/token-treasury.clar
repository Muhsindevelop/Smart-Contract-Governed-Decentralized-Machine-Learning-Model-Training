;; token-treasury.clar
;;
;; Description: TRAIN token contract implementing SIP-010 fungible token standard.
;; Manages token supply, transfers, approvals, and treasury operations for the ML training network.
;; Enables staking, rewards distribution, and governance voting through token holdings.
;;
;; Author: Smart Contract Governance Team
;; Version: 1.0.0
;;

;; ============================================================================
;; FUNGIBLE TOKEN DEFINITION
;; ============================================================================

;; Define the TRAIN fungible token with standard SIP-010 interface
;; This token is used for staking, rewards, and governance voting
(define-fungible-token TRAIN)

;; ============================================================================
;; CONSTANTS
;; ============================================================================

;; Contract owner - set at deployment
(define-constant CONTRACT_OWNER tx-sender)

;; Total supply of TRAIN tokens (100 million tokens with 6 decimals)
(define-constant TOTAL_SUPPLY u100000000000000)

;; Error codes for token operations
(define-constant ERR_UNAUTHORIZED u200)
(define-constant ERR_INSUFFICIENT_BALANCE u201)
(define-constant ERR_INSUFFICIENT_ALLOWANCE u202)
(define-constant ERR_INVALID_AMOUNT u203)
(define-constant ERR_TRANSFER_FAILED u204)
(define-constant ERR_BURN_FAILED u205)
(define-constant ERR_MINT_FAILED u206)

;; ============================================================================
;; DATA VARIABLES
;; ============================================================================

;; Tracks total tokens minted (starts at 0, can be increased up to TOTAL_SUPPLY)
(define-data-var total-minted uint u0)

;; ============================================================================
;; DATA MAPS
;; ============================================================================

;; Stores token balances for each principal
;; Maps principal -> balance (in smallest units)
(define-map balances
  {owner: principal}
  {amount: uint}
)

;; Stores allowances for token transfers
;; Maps {owner, spender} -> {amount}
;; Allows spender to transfer up to amount on behalf of owner
(define-map allowances
  {owner: principal, spender: principal}
  {amount: uint}
)

;; ============================================================================
;; PUBLIC FUNCTIONS - TOKEN OPERATIONS
;; ============================================================================

;; Transfers tokens from caller to recipient
;; Parameters:
;;   amount: number of tokens to transfer (in smallest units)
;;   sender: principal sending the tokens (must be tx-sender)
;;   recipient: principal receiving the tokens
;; Returns: ok on success
;; Security: Validates sender is tx-sender, checks balance sufficiency
(define-public (transfer (amount uint) (sender principal) (recipient principal))
  (begin
    ;; Authorization check: sender must be tx-sender
    (asserts! (is-eq sender tx-sender) (err ERR_UNAUTHORIZED))

    ;; Validate amount is positive
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))

    ;; Validate recipient is not zero address
    (asserts! (not (is-eq recipient (as-contract tx-sender))) (err ERR_INVALID_AMOUNT))

    ;; Get sender's current balance
    (let ((sender-balance (default-to u0 (get amount (map-get? balances {owner: sender})))))

      ;; Check sender has sufficient balance
      (asserts! (>= sender-balance amount) (err ERR_INSUFFICIENT_BALANCE))

      ;; Get recipient's current balance
      (let ((recipient-balance (default-to u0 (get amount (map-get? balances {owner: recipient})))))

        ;; Update sender's balance (decrease)
        (map-set balances
          {owner: sender}
          {amount: (- sender-balance amount)}
        )

        ;; Update recipient's balance (increase)
        (map-set balances
          {owner: recipient}
          {amount: (+ recipient-balance amount)}
        )

        ;; Emit transfer event via fungible token interface
        (ft-transfer? TRAIN amount sender recipient)
      )
    )
  )
)

;; Approves a spender to transfer tokens on behalf of the caller
;; Parameters:
;;   spender: principal authorized to spend tokens
;;   amount: maximum amount spender can transfer
;; Returns: ok on success
;; Security: Only caller can approve their own tokens
(define-public (approve (spender principal) (amount uint))
  (begin
    ;; Validate spender is not zero address
    (asserts! (not (is-eq spender (as-contract tx-sender))) (err ERR_INVALID_AMOUNT))

    ;; Validate amount is positive
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))

    ;; Set allowance for spender
    (map-set allowances
      {owner: tx-sender, spender: spender}
      {amount: amount}
    )

    (ok true)
  )
)

;; Transfers tokens on behalf of another principal (using allowance)
;; Parameters:
;;   amount: number of tokens to transfer
;;   sender: principal whose tokens are being transferred
;;   recipient: principal receiving the tokens
;; Returns: ok on success
;; Security: Validates caller has sufficient allowance, checks sender balance
(define-public (transfer-from (amount uint) (sender principal) (recipient principal))
  (begin
    ;; Validate amount is positive
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))

    ;; Get caller's allowance from sender
    (let ((allowance-amount (default-to u0 (get amount (map-get? allowances {owner: sender, spender: tx-sender})))))

      ;; Check caller has sufficient allowance
      (asserts! (>= allowance-amount amount) (err ERR_INSUFFICIENT_ALLOWANCE))

      ;; Get sender's current balance
      (let ((sender-balance (default-to u0 (get amount (map-get? balances {owner: sender})))))

        ;; Check sender has sufficient balance
        (asserts! (>= sender-balance amount) (err ERR_INSUFFICIENT_BALANCE))

        ;; Get recipient's current balance
        (let ((recipient-balance (default-to u0 (get amount (map-get? balances {owner: recipient})))))

          ;; Update sender's balance (decrease)
          (map-set balances
            {owner: sender}
            {amount: (- sender-balance amount)}
          )

          ;; Update recipient's balance (increase)
          (map-set balances
            {owner: recipient}
            {amount: (+ recipient-balance amount)}
          )

          ;; Decrease allowance
          (map-set allowances
            {owner: sender, spender: tx-sender}
            {amount: (- allowance-amount amount)}
          )

          ;; Emit transfer event
          (ft-transfer? TRAIN amount sender recipient)
        )
      )
    )
  )
)

;; Mints new tokens (only contract owner can mint)
;; Parameters:
;;   amount: number of tokens to mint
;;   recipient: principal receiving the minted tokens
;; Returns: ok on success
;; Security: Only contract owner can mint, validates total supply limit
(define-public (mint (amount uint) (recipient principal))
  (begin
    ;; Authorization check: only contract owner can mint
    (asserts! (is-eq tx-sender CONTRACT_OWNER) (err ERR_UNAUTHORIZED))

    ;; Validate amount is positive
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))

    ;; Get current total minted
    (let ((current-minted (var-get total-minted)))

      ;; Check total supply limit won't be exceeded
      (asserts! (<= (+ current-minted amount) TOTAL_SUPPLY) (err ERR_MINT_FAILED))

      ;; Get recipient's current balance
      (let ((recipient-balance (default-to u0 (get amount (map-get? balances {owner: recipient})))))

        ;; Update recipient's balance
        (map-set balances
          {owner: recipient}
          {amount: (+ recipient-balance amount)}
        )

        ;; Update total minted
        (var-set total-minted (+ current-minted amount))

        ;; Emit mint event via fungible token interface
        (ft-mint? TRAIN amount recipient)
      )
    )
  )
)

;; Burns tokens (removes them from circulation)
;; Parameters:
;;   amount: number of tokens to burn
;;   owner: principal whose tokens are being burned (must be tx-sender)
;; Returns: ok on success
;; Security: Only owner can burn their own tokens
(define-public (burn (amount uint) (owner principal))
  (begin
    ;; Authorization check: owner must be tx-sender
    (asserts! (is-eq owner tx-sender) (err ERR_UNAUTHORIZED))

    ;; Validate amount is positive
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))

    ;; Get owner's current balance
    (let ((owner-balance (default-to u0 (get amount (map-get? balances {owner: owner})))))

      ;; Check owner has sufficient balance
      (asserts! (>= owner-balance amount) (err ERR_INSUFFICIENT_BALANCE))

      ;; Update owner's balance (decrease)
      (map-set balances
        {owner: owner}
        {amount: (- owner-balance amount)}
      )

      ;; Emit burn event via fungible token interface
      (ft-burn? TRAIN amount owner)
    )
  )
)

;; ============================================================================
;; READ-ONLY FUNCTIONS
;; ============================================================================

;; Gets the balance of a principal
;; Parameters:
;;   owner: principal to check balance for
;; Returns: balance amount (in smallest units)
(define-read-only (get-balance (owner principal))
  (default-to u0 (get amount (map-get? balances {owner: owner})))
)

;; Gets the total supply of TRAIN tokens
;; Returns: total minted tokens
(define-read-only (get-total-supply)
  (var-get total-minted)
)

;; Gets the maximum supply of TRAIN tokens
;; Returns: TOTAL_SUPPLY constant
(define-read-only (get-max-supply)
  TOTAL_SUPPLY
)

;; Gets the allowance for a spender
;; Parameters:
;;   owner: principal who approved the allowance
;;   spender: principal authorized to spend
;; Returns: allowance amount (in smallest units)
(define-read-only (get-allowance (owner principal) (spender principal))
  (default-to u0 (get amount (map-get? allowances {owner: owner, spender: spender})))
)

;; Gets token metadata (name, symbol, decimals)
;; Returns: tuple with token information
(define-read-only (get-token-info)
  {
    name: "TRAIN Token",
    symbol: "TRAIN",
    decimals: u6,
    description: "Utility token for ML training network governance and rewards"
  }
)
