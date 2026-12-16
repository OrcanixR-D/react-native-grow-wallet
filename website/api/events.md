# Events

Pass callbacks in the provider's `events` prop. Names and shapes follow Grow's web SDK, so code written for a Grow web checkout reads the same.

```tsx
<GrowWalletProvider
  environment="SANDBOX"
  cardParentOrigin="https://localhost"
  events={{
    onSuccess: (r) => showReceipt(r.data.confirmation_number),
    onError: (r) => Alert.alert("Payment failed", r.message),
    onTimeout: () => Alert.alert("The payment session expired"),
  }}
>
```

## Reference

| Event | Argument | When |
|---|---|---|
| `onSuccess` | [`GrowSuccess`](#growsuccess) | The payment went through. |
| `onFailure` | [`GrowFailure`](#growfailure) | The wallet could not open. |
| `onError` | [`GrowFailure`](#growfailure) | Any failure after the wallet opened. Messages are Grow's own. |
| `onTimeout` | [`GrowFailure`](#growfailure) | The session's time ran out while no payment was under way. A payment in progress can still succeed. |
| `onPaymentStart` | [`GrowPaymentEvent`](#growpaymentevent) | The customer started paying with a method. |
| `onPaymentCancel` | [`GrowPaymentEvent`](#growpaymentevent) | A payment was cancelled. |
| `onWalletChange` | `"open" \| "close"` | The sheet opened or closed. |
| `onTick` | `number` | Every second, with the session time left in seconds. |

## Types

### GrowSuccess

```ts
interface GrowSuccess {
  status: 1;
  data: {
    payment_sum: number | string;
    full_name?: string;
    payment_method: "credit" | "bit" | "bank_transfer" | "paybox" | "google_pay";
    number_of_payments: number;
    confirmation_number?: string;
    masav_reference?: string; // bank transfer only
  };
}
```

### GrowFailure

```ts
interface GrowFailure {
  status: 0;
  message: string;
  raw?: unknown;
}
```

### GrowPaymentEvent

```ts
interface GrowPaymentEvent {
  paymentType: 1 | 5 | 6 | 14 | 15; // see PaymentType
  paymentName: string;
}
```

::: tip
`onSuccess` is for the customer's screen. Fulfil orders from Grow's `notifyUrl` webhook on your server.
:::
