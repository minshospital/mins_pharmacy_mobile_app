import { Slot, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { usePushNotifications } from "../src/hooks/usePushNotifications";
import { useSession } from "../src/hooks/useSession";

export default function RootLayout() {
  const { session, loading } = useSession();
  const segments = useSegments();
  const router = useRouter();
  usePushNotifications(session);

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === "(auth)";
    if (!session && !inAuthGroup) router.replace("/login");
    if (session && inAuthGroup) router.replace("/");
  }, [session, loading, segments, router]);

  return <Slot />;
}
