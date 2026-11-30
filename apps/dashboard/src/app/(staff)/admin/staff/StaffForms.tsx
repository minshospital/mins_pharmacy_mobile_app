"use client";

import { useActionState } from "react";
import { changeRoleAction, createStaffAction, type StaffFormState } from "./actions";

const initialState: StaffFormState = {};

const ROLE_OPTIONS = [
  { value: "pharmacist", label: "Pharmacist" },
  { value: "packer", label: "Packer" },
  { value: "rider", label: "Rider" },
  { value: "admin", label: "Admin" },
] as const;

function FormMessage({ state }: { state: StaffFormState }) {
  if (state.error) {
    return (
      <p className="alert" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.notice) return <p role="status">{state.notice}</p>;
  return null;
}

export function CreateStaffForm() {
  const [state, action, pending] = useActionState(createStaffAction, initialState);
  return (
    <form action={action} className="stack">
      <label>
        Full name
        <input name="fullName" required maxLength={100} autoComplete="off" />
      </label>
      <label>
        Email
        <input name="email" type="email" required autoComplete="off" />
      </label>
      <label>
        Role
        <select name="role" required defaultValue="pharmacist">
          {ROLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Temporary password
        <input
          name="temporaryPassword"
          type="text"
          required
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
        />
        <span className="muted small">
          At least 12 characters. They must change it when they first sign in.
        </span>
      </label>
      <FormMessage state={state} />
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "Creating…" : "Create staff account"}
      </button>
    </form>
  );
}

export function RoleForm({
  userId,
  role,
  isSelf,
}: {
  userId: string;
  role: string;
  isSelf: boolean;
}) {
  const [state, action, pending] = useActionState(changeRoleAction, initialState);
  if (isSelf) return <span className="muted small">You</span>;
  return (
    <form action={action} className="role-form">
      <input type="hidden" name="userId" value={userId} />
      <select name="role" defaultValue={role} aria-label="Role">
        {ROLE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
        <option value="customer">Remove from staff</option>
      </select>
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
