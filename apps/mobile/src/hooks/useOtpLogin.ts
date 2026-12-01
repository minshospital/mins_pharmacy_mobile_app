import { useState } from "react";
import { supabase } from "../lib/supabase";
import { toE164 } from "../lib/phone";

type Step = "phone" | "code";

export function useOtpLogin() {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCode(input: string) {
    const e164 = toE164(input);
    if (!e164) {
      setError("Enter a valid 10 digit mobile number.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (err) {
      setError("We could not send the code. Please wait a minute and try again.");
      return;
    }
    setPhone(e164);
    setStep("code");
  }

  async function verifyCode(token: string) {
    if (!phone) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
    setBusy(false);
    if (err) setError("That code is incorrect or has expired.");
  }

  async function resendCode(): Promise<boolean> {
    if (!phone) return false;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({ phone });
    setBusy(false);
    if (err) {
      setError("We could not resend the code. Please wait a minute and try again.");
      return false;
    }
    return true;
  }

  function changeNumber() {
    setStep("phone");
    setError(null);
  }

  return { step, phone, busy, error, requestCode, verifyCode, resendCode, changeNumber };
}
