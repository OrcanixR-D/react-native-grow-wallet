# Grow wallet SDK: what the frontend actually does

Read from the public runtime on 2026-12-15 (`gs.min.js` loader → runtime `1.4.2` production / `1.4.3` dev).
Scope: credit card, Bit, bank transfer, PayBox. Apple Pay / Google Pay left out.

> These are Grow's **undocumented** client endpoints. They can change with any SDK release.
> Before shipping, confirm with Grow that an app may call them directly.

## Loading chain

1. `gs.min.js` (1.7 KB loader) → `GET cdn.meshulam.co.il/sdk/api-versions.json` → `{"1":{"production":"1.4.2","dev":"1.4.3"}}`
2. Loads the runtime: `sdk/{ver}/js/mp.min.js` (production) or `sdk/dev/{ver}/js/mp.min.js` (sandbox)
3. The runtime loads `html/w.html` (the wallet markup), `css/w.css` and **`config/params.json`** (API base URLs)

`params.json`:

| target | Sandbox (Grow's `dev` runtime) | Production |
|---|---|---|
| default | `https://dev.meshulam.co.il/api/light/web/1.0` | `https://sdk.meshulam.co.il/api/light/web/1.0` |
| paybox | `https://devpaybox.grow.security/api/providers/server/1.0` (+ `X-API-KEY` header) | `https://paybox.grow.security/...` (+ `X-API-KEY`) |
| payboxPhp | `https://dev.meshulam.co.il/api/providers/server/1.0` | `https://sdk.meshulam.co.il/api/providers/server/1.0` |

Load `params.json` at runtime (as `grow-headless.js` does). Don't hardcode its values, because Grow can rotate the key.

`grow-headless.js` overrides only the `default` target: `https://sandbox.meshulam.co.il/api/light/web/1.0` (sandbox) and `https://secure.meshulam.co.il/api/light/web/1.0` (production). Both serve the same wallet API (checked 2026-12-15); sandbox payments draw on the sandbox host and are rejected by the production host.

## Transport

- All calls are `POST` with a form-urlencoded body (`new URLSearchParams(obj)`). The one exception is `getBankBranches`, which is a `GET`.
- CORS is `access-control-allow-origin: *` (checked). React Native `fetch` doesn't apply CORS anyway.
- Responses are `{ status: 0|1, err: "" | {id, message}, data }`.
- `platform` = `web` | `iphone` | `android`. The runtime picks it from the User-Agent. **On mobile, Bit and PayBox come back as app deep links instead of QR codes.**

## Flow

### Open (`renderPaymentOptions(authCode)`)
`POST default/drawWalletPageData` with `{ page_hash: authCode, platform, origin: location.host }`

The response `data` includes:
- `transaction_typesArr`
- `do_payment_base_requestArr`: the base body of every later call (customer fields, `page_hash`, `type_id`, `payment_num`, …)
- `seconds_left`: the wallet countdown
- `paymentNumArr` / `payment_num`
- `display_fields`, `extra_display_fields`
- `bank_list`
- `bit_paymentArr` (mobile only)
- `parameters`: the polling intervals
- `translationsArr`, `is_3ds_payment`

Mobile + PayBox enabled: `POST paybox/StartPayBoxProcess` with `{ pageHash, platform }` and header `X-API-KEY`. The response includes `l` (the transaction id), `payboxApplicationLink` and `payboxApplicationLinkParametersArr`.

### Customer fields
Fields: `full_name`, `phone`, `email`, `invoice_name`, `invoice_license_number`, `address`. Merge them into the base body.

On mobile, Bit and PayBox links already exist when the wallet opens. If the user edited any field, send the changed keys first: `POST default/saveFieldsOnInitialPayment` with `{ ...changed, page_hash }`.

Validation the runtime applies:
- **Name:** at least 2 words, each of 2+ letters.
- **Phone:** Israeli mobile, `05X` + 7 digits.
- **Invoice license number:** 9-digit Israeli ID with a checksum.

### Credit card (type 1)
1. `POST default/doPayment` with `{ ...base, transaction_type_id: 1, show_payments_select: 0, parent_domain }` → `data.url`
2. The runtime puts `data.url` in an **iframe**: Grow's hosted card form.
3. The form posts `{ action: "web_wallet_sdk", status: "1", data: {fullName, asmachta, allPaymentsNum, …} }` to its parent window. The runtime only accepts messages from these origins: `https://{plus,dev,sdk,secure}.meshulam.co.il` and `https://meshulam.co.il`.

**There's no card API.** Card digits are always typed into Grow's page, so the app needs *one* web surface for cards. It can be a small WebView inside the native modal. It can't be fully native.

### Bit (type 6)
- **web:** `doPayment` with `{ ...base, payment_num: 1, type_id: 2, transaction_type_id: 6, platform: "generate_qr" }` → `data.payment_id`, `data.binary_qr` (a data-URI image).
- **mobile:** use `draw.bit_paymentArr.application_link` and `.bit_payment_id`. Open the link, which goes to the Bit app.
- **Poll:** `POST default/getBitPaymentStatus` with `{ ...base, bit_payment_id }`. `data.payment_status` is 1 = success, 2 = failed, 3 = pending. The interval is `parameters.bit_status_polling_interval_seconds` (default 5 s).
- **Finalize on 1 or 2:** `POST default/setBitPayment` with `{ bit_payment_id }`.
  - On success: `data.wallet_sdk_dataArr` (`asmachta` → `confirmation_number`).
  - `status: 0` means failure, and may carry a new `bitArr` for a retry.
- **Cancel:** `POST default/cancelBitPayment` with `{ ...base, bit_payment_id }`. Error `275` means it's already paid, so keep polling. On mobile a successful cancel returns a fresh `bit_payment_id` and link.
- The runtime pauses polling when the page is hidden and resumes when it's visible again. In React Native, use `AppState` for this.

### Bank transfer (type 15)
1. **Fields:** `bank_code` (keys of `draw.bank_list`), `branch_code`, `bank_account`, `account_owner_name`. Which ones are required depends on the display fields.
   - Branches: `GET default/getBankBranches/?bank_code=` → `data.bank_branchesArr`
   - Account check: `POST default/bankAccountValidation` with `{ bank_code, branch_code, bank_account }`. `err === ""` means valid.
2. `doPayment` with `{ ...base, payment_num: 1, transaction_type_id: 15, type_id: 2 }` → `data.end_to_end_id`, `data.isRedirect`.
3. If `isRedirect`: poll `POST default/getInstantPaymentDeepLink` with `{ end_to_end_id, platform }` until it returns `deep_link` (mobile, opens the bank app) or `binary_qr` (web).
4. **Poll:** `POST default/getInstantPaymentStatus` with `{ ...base, end_to_end_id }`. `payment_status` is 1 = success (`grow_reference`), 2 = rejected, 3 = pending, 4 = canceled, 5 = canceled by Grow.
5. **Cancel:** `POST default/cancelInstantPayment` with `{ end_to_end_id }`. Error `1613` means it's already paid.

### PayBox (type 5)
- **web:** `doPayment` with `{ ...base, platform: "generate_qr", transaction_type_id: 5 }` → `data.binary_qr`, `data.l`.
- **mobile:**
  1. Start from `StartPayBoxProcess.payboxApplicationLink`.
  2. For each `[baseKey, urlParam]` in `payboxApplicationLinkParametersArr`, set `urlParam` = `base[baseKey]`.
  3. Apply `overridePaymentType` / `overridePaymentNum` if present.
  4. Open the link, which goes to the PayBox app.
- **Poll:** `POST payboxPhp/getPayBoxTransactionStatus` with `{ ...base, l }`. `payment_status` is 1 = success (`wallet_sdk_dataArr`), 2 = failed (`startPayBoxResponseArr` = a new link for a retry), 3 = pending, 4 = timeout.
- **Cancel:** `POST payboxPhp/cancelPayBoxTransaction` with `{ ...base, l }`. Error `590` means it's already paid.

### Timeout
The countdown runs from `seconds_left`. When it reaches 0, polling stops and `onTimeout` fires.

### Events (same names as the SDK)
- `onSuccess({status:1, data:{full_name, confirmation_number, payment_num, payment_method, …}})`
- `onFailure` / `onError` / `onTimeout`: `{status:0, message}`
- `onWalletChange('open'|'close')`
- `onPaymentStart` / `onPaymentCancel`: `{paymentType, paymentName}`

## Still true on your server
The client flow doesn't replace the server side: `createPaymentProcess` → `authCode`, then `notifyUrl` webhook → `approveTransaction`. Trust the webhook, not the client event, before you fulfil an order.

## Not verified yet
No real `authCode` has been run: these test runs had no sandbox `userId`/`pageCode`. Only the error path (`708` invalid link) was exercised live, for both the official SDK and `grow-headless.js`, and both sent the identical request. Response field names above come from reading the runtime code.
