# Your server

The app never talks to Grow with your credentials. Your server creates each payment and confirms it afterwards.

## Create the payment

Call Grow's `createPaymentProcess` from your server and return the `authCode` to the app. Grow blocks this call from browsers and apps, and your `userId` and `pageCode` must stay on the server.

A minimal Node endpoint, based on the [example server](https://github.com/OrcanixR-D/react-native-grow-wallet/blob/main/example/server/index.mjs):

```js
const GROW = "https://sandbox.meshulam.co.il"; // production: https://secure.meshulam.co.il

async function createPayment({ sum, description, fullName, phone }) {
  const fd = new FormData();
  fd.append("pageCode", process.env.GROW_PAGE_CODE);
  fd.append("userId", process.env.GROW_USER_ID);
  fd.append("chargeType", "1");
  fd.append("sum", String(sum));
  fd.append("description", description);
  fd.append("successUrl", "https://your.site/success");
  fd.append("cancelUrl", "https://your.site/cancel");
  fd.append("notifyUrl", "https://your.server/grow-webhook");
  if (fullName) fd.append("pageField[fullName]", fullName);
  if (phone) fd.append("pageField[phone]", phone);

  const res = await fetch(`${GROW}/api/light/server/1.0/createPaymentProcess`, {
    method: "POST",
    body: fd,
  });
  const json = await res.json();
  if (json.status !== 1) throw new Error(JSON.stringify(json.err));
  return json.data.authCode; // send this to the app
}
```

### Useful fields

| Field | Effect in the sheet |
|---|---|
| `pageField[fullName]`, `pageField[phone]` | Prefill the customer. Leave them out and Grow asks for them: the sheet shows a name and phone step first. |
| `paymentNum` | Fixes the number of installments. The installments row shows the number without a dropdown; `1` hides the row. |
| `maxPaymentNum` | Caps the installments the customer can choose. |
| `transactionTypes[i]` | Narrows the payment methods. Without it, the Grow page's own settings decide. |
| `notifyUrl` | Your webhook. Grow calls it when the payment completes. |

See Grow's server API documentation for every field.

## Confirm the payment

When the customer pays, Grow calls your `notifyUrl`. Verify the call there, fulfil the order, then call Grow's `approveTransaction` as Grow's server API describes.

Treat the webhook as the source of truth. The app's `onSuccess` can be lost if the app is closed at the wrong moment; the webhook is not.

## Sandbox and production

Use one environment end to end. A payment created on `sandbox.meshulam.co.il` only opens with `environment="SANDBOX"` in the app, and a production payment only with `PRODUCTION`.

| | Server API | App `environment` |
|---|---|---|
| Sandbox | `https://sandbox.meshulam.co.il` | `SANDBOX` |
| Production | `https://secure.meshulam.co.il` | `PRODUCTION` |
