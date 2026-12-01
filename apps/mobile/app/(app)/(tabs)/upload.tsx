import { Redirect } from "expo-router";

// The Upload tab button opens /orders/new directly; this route only exists to give the tab a slot.
export default function UploadTab() {
  return <Redirect href="/orders/new" />;
}
