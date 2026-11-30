import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef } from "react";
import { Alert, Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { orderRouteFromNotification, pushPlatform, shouldAskForPush } from "../lib/push";
import { supabase } from "../lib/supabase";

// Must match ORDER_UPDATES_CHANNEL in packages/shared/src/notifications.ts.
const ORDER_UPDATES_CHANNEL = "order-updates";
const ASKED_KEY = "push_permission_asked";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type TokenResult = { ok: true; token: string } | { ok: false; reason: string };

async function deviceToken(): Promise<TokenResult> {
  const projectId: unknown = Constants.expoConfig?.extra?.eas?.projectId;
  // Without an EAS project (before `eas init`) Expo cannot issue a push token.
  if (typeof projectId !== "string") return { ok: false, reason: "no_eas_project" };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { ok: true, token: data };
  } catch (error) {
    // Emulators without Google Play services and Expo Go cannot receive push.
    return { ok: false, reason: error instanceof Error ? error.message : "token_unavailable" };
  }
}

// Returns false when this phone cannot get notifications yet; setUpPush runs again on the next
// app start, so there is nothing for the customer to do.
async function registerDevice(): Promise<boolean> {
  const platform = pushPlatform(Platform.OS);
  if (!platform) return false;
  if (platform === "android") {
    await Notifications.setNotificationChannelAsync(ORDER_UPDATES_CHANNEL, {
      name: "Order updates",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const token = await deviceToken();
  if (!token.ok) return false;
  const { error } = await supabase.rpc("register_push_token", {
    p_token: token.token,
    p_platform: platform,
  });
  return !error;
}

async function hasAnyOrder(): Promise<boolean> {
  const { count, error } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true });
  return !error && (count ?? 0) > 0;
}

function explainThenAsk(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Get order updates?",
      "We will tell you when the pharmacist replies, when your invoice is ready and when your " +
        "order is on its way. Notifications never show medicine names.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Allow",
          onPress: () => {
            void Notifications.requestPermissionsAsync().then((r) => resolve(r.granted));
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

async function setUpPush(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") {
    await registerDevice();
    return;
  }
  const alreadyAsked = (await SecureStore.getItemAsync(ASKED_KEY)) === "yes";
  const ask = shouldAskForPush({ permission: status, hasOrder: await hasAnyOrder(), alreadyAsked });
  if (!ask) return;
  await SecureStore.setItemAsync(ASKED_KEY, "yes");
  if (await explainThenAsk()) await registerDevice();
}

// Removes this phone's token before signing out, so a signed-out phone gets no order updates.
export async function unregisterThisDevice(): Promise<void> {
  const token = await deviceToken();
  if (!token.ok) return;
  await supabase.from("push_tokens").delete().eq("token", token.token);
}

export function usePushNotifications(session: Session | null): void {
  const router = useRouter();
  const lastResponse = Notifications.useLastNotificationResponse();
  const handledResponse = useRef<string | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    // Push is a convenience: if setup fails (storage or network), the app works without it and
    // tries again on the next start.
    setUpPush().catch(() => undefined);
  }, [userId]);

  useEffect(() => {
    if (!userId || !lastResponse) return;
    const id = lastResponse.notification.request.identifier;
    if (handledResponse.current === id) return;
    handledResponse.current = id;
    const route = orderRouteFromNotification(lastResponse.notification.request.content.data);
    if (route) router.push(route);
  }, [userId, lastResponse, router]);
}
