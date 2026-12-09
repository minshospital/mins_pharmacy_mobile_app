const MESSAGES: Record<string, string> = {
  invalid_credentials: "The email or password is incorrect.",
  otp_expired: "That code is incorrect or has expired.",
  over_email_send_rate_limit: "Too many emails sent. Please wait a few minutes and try again.",
  over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  weak_password: "Choose a stronger password.",
  same_password: "Choose a password you have not used before.",
  user_already_exists: "An account with this email already exists. Please log in.",
};

export function authErrorMessage(code: string | undefined, fallback: string): string {
  return (code && MESSAGES[code]) || fallback;
}
