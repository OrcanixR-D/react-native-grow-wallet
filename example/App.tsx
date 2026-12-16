import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  API_URL,
  CARD_PARENT_ORIGIN,
  DEFAULT_GROW_ENV,
  GROW_SDK_ENV,
  type GrowEnv,
} from "./src/config";
import * as Linking from "expo-linking";
import { GrowWalletProvider, useGrowWallet } from "react-native-grow-wallet";

// Where Bit sends the customer back after approving: this app (exp://... in
// Expo Go, growexpodemo://... in a build) instead of Grow's web finish page.
const RETURN_URL = Linking.createURL("grow-return");

type LogLine = { t: string; msg: string; data?: string };

export default function App() {
  const [env, setEnv] = useState<GrowEnv>(DEFAULT_GROW_ENV);
  const [lines, setLines] = useState<LogLine[]>([]);

  const log = useCallback((msg: string, data?: unknown) => {
    const t = new Date().toLocaleTimeString();
    const d =
      data === undefined ? undefined : JSON.stringify(data).slice(0, 300);
    setLines((l) => [{ t, msg, data: d }, ...l].slice(0, 80));
    // Also in Metro's terminal, to follow a payment while the sheet is open.
    if (__DEV__) console.log(`[grow] ${msg}`, d ?? "");
  }, []);

  return (
    <SafeAreaProvider>
      <GrowWalletProvider
        environment={GROW_SDK_ENV[env]}
        cardParentOrigin={CARD_PARENT_ORIGIN}
        returnUrl={RETURN_URL}
        log={log}
        events={{
          onSuccess: (r) => log("onSuccess", r),
          onFailure: (r) => log("onFailure", r),
          onError: (r) => log("onError", r),
          onTimeout: (r) => log("onTimeout", r),
          onWalletChange: (st) => log("onWalletChange", st),
          onPaymentStart: (r) => log("onPaymentStart", r),
          onPaymentCancel: (r) => log("onPaymentCancel", r),
        }}
      >
        <Checkout
          env={env}
          setEnv={setEnv}
          lines={lines}
          log={log}
          clear={() => setLines([])}
        />
        <StatusBar style="dark" />
      </GrowWalletProvider>
    </SafeAreaProvider>
  );
}

function Checkout({
  env,
  setEnv,
  lines,
  log,
  clear,
}: {
  env: GrowEnv;
  setEnv: (e: GrowEnv) => void;
  lines: LogLine[];
  log: (m: string, d?: unknown) => void;
  clear: () => void;
}) {
  const { renderPaymentOptions } = useGrowWallet();
  const [sum, setSum] = useState("1");
  const [fullName, setFullName] = useState("Test Buyer");
  const [phone, setPhone] = useState("0500000000");
  // Empty = the customer picks the number of payments in the wallet.
  const [paymentNum, setPaymentNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      // 1. Your server creates the payment process (never from the app).
      log(`POST ${API_URL}/api/create-payment`, { env, sum });
      const res = await fetch(`${API_URL}/api/create-payment`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          env,
          sum,
          fullName,
          phone,
          paymentNum: paymentNum.trim() || undefined,
        }),
      });
      const json = await res.json();
      log("<- create-payment", json);
      const authCode: string | undefined = json?.data?.authCode;
      if (!authCode)
        throw new Error(
          typeof json?.err === "string"
            ? json.err
            : json?.err?.message || "No authCode returned",
        );
      // 2. Open the native wallet modal, like growPayment.renderPaymentOptions(authCode).
      await renderPaymentOptions(authCode);
    } catch (e: any) {
      setError(e?.message ?? String(e));
      log("pay failed", e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={st.safe}>
      <ScrollView
        contentContainerStyle={st.page}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={st.h1}>Grow wallet · Expo demo</Text>

        {__DEV__ && (
          <View style={st.segment}>
            {(["sandbox", "production"] as const).map((e) => (
              <Pressable
                key={e}
                onPress={() => setEnv(e)}
                style={[
                  st.segBtn,
                  env === e && (e === "production" ? st.segProd : st.segOn),
                ]}
              >
                <Text style={[st.segText, env === e && st.segTextOn]}>
                  {e === "sandbox" ? "Sandbox" : "Production"}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={st.envNote}>
          Grow env: <Text style={{ fontWeight: "700" }}>{env}</Text> → client{" "}
          {GROW_SDK_ENV[env]} · backend {API_URL}
        </Text>
        {env === "production" && (
          <Text style={st.warn}>
            Production charges real money. The server needs GROW_PRODUCTION_*
            credentials.
          </Text>
        )}

        <View style={st.card}>
          <Text style={st.product}>Demo order</Text>
          <Text style={st.label}>Amount (₪)</Text>
          <TextInput
            style={st.input}
            value={sum}
            onChangeText={setSum}
            keyboardType="decimal-pad"
          />
          <Text style={st.label}>Full name</Text>
          <TextInput
            style={st.input}
            value={fullName}
            onChangeText={setFullName}
          />
          <Text style={st.label}>Phone</Text>
          <TextInput
            style={st.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Text style={st.label}>
            Fixed payments (empty = customer chooses)
          </Text>
          <TextInput
            style={st.input}
            value={paymentNum}
            onChangeText={setPaymentNum}
            keyboardType="number-pad"
            placeholder="e.g. 3"
          />
          <Pressable
            style={[st.pay, busy && { opacity: 0.6 }]}
            onPress={pay}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={st.payText}>Pay ₪{sum || 0}</Text>
            )}
          </Pressable>
          {error && <Text style={st.error}>{error}</Text>}
        </View>

        <View style={st.logHead}>
          <Text style={st.h2}>Events & network</Text>
          <Pressable onPress={clear}>
            <Text style={st.link}>Clear</Text>
          </Pressable>
        </View>
        {lines.map((l, i) => (
          <View key={i} style={st.logLine}>
            <Text style={st.logMsg}>
              <Text style={st.logT}>{l.t} </Text>
              {l.msg}
            </Text>
            {l.data ? <Text style={st.logData}>{l.data}</Text> : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f6f7f9" },
  page: { padding: 18, paddingBottom: 60 },
  h1: { fontSize: 22, fontWeight: "700", color: "#1c2230", marginBottom: 12 },
  h2: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6b7385",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: "#e8ebf1",
    borderRadius: 10,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  segOn: { backgroundColor: "#fff" },
  segProd: { backgroundColor: "#d64545" },
  segText: { color: "#1c2230", fontWeight: "600" },
  segTextOn: { color: "#1c2230" },
  envNote: { color: "#6b7385", fontSize: 12, marginTop: 8 },
  warn: { color: "#d64545", fontSize: 12, marginTop: 4 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#e3e6ec",
  },
  product: { fontSize: 17, fontWeight: "600", color: "#1c2230" },
  label: { color: "#6b7385", fontSize: 12, marginTop: 12, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#e3e6ec",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: "#fff",
  },
  pay: {
    backgroundColor: "#2f6fed",
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 18,
  },
  payText: { color: "#fff", fontWeight: "700", fontSize: 17 },
  error: { color: "#d64545", marginTop: 10 },
  logHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 6,
  },
  link: { color: "#2f6fed" },
  logLine: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#dfe3ea",
  },
  logMsg: { fontSize: 12, color: "#1c2230", fontFamily: "Menlo" },
  logT: { color: "#9aa1b0" },
  logData: {
    fontSize: 11,
    color: "#6b7385",
    fontFamily: "Menlo",
    marginTop: 2,
  },
});
