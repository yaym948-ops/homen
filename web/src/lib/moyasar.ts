declare global {
  interface Window {
    Moyasar?: { init: (cfg: Record<string, unknown>) => void };
  }
}

const MOYASAR_VERSION = "1.14.0";

/** Loads Moyasar's hosted payment form once. Card details never touch homeN's servers. */
export function loadMoyasar(): Promise<void> {
  if (window.Moyasar) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `https://cdn.moyasar.com/mpf/${MOYASAR_VERSION}/moyasar.css`;
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = `https://cdn.moyasar.com/mpf/${MOYASAR_VERSION}/moyasar.js`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("تعذّر تحميل بوابة الدفع"));
    document.head.appendChild(s);
  });
}

export function mountMoyasar(o: {
  element: string; amount: number; description: string; publishableKey: string; callbackUrl: string; orderId: string;
  /** Called with the payment id before Moyasar redirects, so a closed tab doesn't lose it. */
  onCompleted?: (paymentId: string) => Promise<unknown>;
}) {
  window.Moyasar!.init({
    element: o.element,
    amount: o.amount,
    currency: "SAR",
    description: o.description,
    publishable_api_key: o.publishableKey,
    callback_url: o.callbackUrl,
    methods: ["creditcard", "stcpay", "applepay"],
    apple_pay: { country: "SA", label: "homeN", validate_merchant_url: "https://api.moyasar.com/v1/applepay/initiate" },
    metadata: { order_id: o.orderId },
    language: "ar",
    ...(o.onCompleted ? { on_completed: (p: { id: string }) => o.onCompleted!(p.id).catch(() => undefined) } : {}),
  });
}
