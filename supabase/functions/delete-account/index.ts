import { serviceClient, userClient } from "../_shared/clients.ts";
import { json, logError, serverError } from "../_shared/http.ts";

const PRESCRIPTION_BUCKET = "prescriptions";
// About 100 years: the login can never come back, yet the auth row stays for the orders.
const BAN_DURATION = "876000h";

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return json({ error: "Sign in first" }, 401);

  // The account to delete always comes from the verified token, never from the request body.
  const { data: authData, error: authError } = await userClient(authorization).auth.getUser();
  if (authError || !authData.user) return json({ error: "Sign in first" }, 401);
  const userId = authData.user.id;

  try {
    const db = serviceClient();

    const { data: paths, error: rpcError } = await db.rpc("anonymise_customer", {
      p_user_id: userId,
    });
    if (rpcError) {
      if (rpcError.message.includes("active_orders")) {
        return json(
          {
            error:
              "You have an order in progress. You can delete your account once it is complete.",
          },
          409,
        );
      }
      if (rpcError.message.includes("not_customer")) {
        return json({ error: "This account cannot be deleted from the app." }, 403);
      }
      throw new Error(rpcError.message);
    }

    const imagePaths = (paths ?? []) as string[];
    if (imagePaths.length > 0) {
      const { error: removeError } = await db.storage.from(PRESCRIPTION_BUCKET).remove(imagePaths);
      if (removeError) throw new Error(removeError.message);
    }

    const { error: updateError } = await db.auth.admin.updateUserById(userId, {
      email: `deleted-${userId}@deleted.invalid`,
      password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true,
      ban_duration: BAN_DURATION,
      user_metadata: {},
    });
    if (updateError) {
      logError("delete-account.updateUser", updateError.message);
      throw new Error("Could not close the login");
    }

    return json({ ok: true });
  } catch (error) {
    return serverError("delete-account", error);
  }
});
