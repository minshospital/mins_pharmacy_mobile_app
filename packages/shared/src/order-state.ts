export const ORDER_STATES = [
  "prescription_submitted",
  "under_review",
  "needs_clarification",
  "rejected",
  "proforma_sent",
  "proforma_rejected",
  "approved",
  "invoice_created",
  "payment_pending",
  "paid",
  "cod_confirmed",
  "packing",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
  "cancelled",
] as const;

export type OrderState = (typeof ORDER_STATES)[number];

export const ACTOR_ROLES = [
  "customer",
  "pharmacist",
  "packer",
  "rider",
  "admin",
  "system",
] as const;

export type ActorRole = (typeof ACTOR_ROLES)[number];

export interface Actor {
  id: string;
  role: ActorRole;
}

export interface OrderEvent {
  orderId: string;
  from: OrderState;
  to: OrderState;
  actor: Actor;
  at: Date;
  reason?: string;
}

export type TransitionError =
  | { code: "invalid_transition"; from: OrderState; to: OrderState }
  | { code: "forbidden_actor"; from: OrderState; to: OrderState; role: ActorRole }
  | { code: "reason_required"; from: OrderState; to: OrderState };

export type TransitionResult =
  { ok: true; event: OrderEvent } | { ok: false; error: TransitionError };

type TransitionTable = Partial<
  Record<OrderState, Partial<Record<OrderState, readonly ActorRole[]>>>
>;

// Only a pharmacist may review a prescription or send a proforma, so no order reaches
// `invoice_created` without a registered pharmacist having approved it.
const TRANSITIONS: TransitionTable = {
  prescription_submitted: {
    under_review: ["pharmacist", "system"],
    cancelled: ["customer", "admin"],
  },
  under_review: {
    needs_clarification: ["pharmacist"],
    rejected: ["pharmacist"],
    proforma_sent: ["pharmacist"],
    cancelled: ["customer", "admin"],
  },
  needs_clarification: {
    under_review: ["customer"],
    cancelled: ["customer", "admin"],
  },
  proforma_sent: {
    proforma_rejected: ["customer"],
    approved: ["customer"],
    cancelled: ["customer", "admin"],
  },
  proforma_rejected: {
    under_review: ["pharmacist"],
    cancelled: ["customer", "admin"],
  },
  approved: {
    invoice_created: ["pharmacist"],
    cancelled: ["customer", "pharmacist", "admin"],
  },
  invoice_created: {
    payment_pending: ["pharmacist", "system"],
    cancelled: ["customer", "pharmacist", "admin"],
  },
  payment_pending: {
    paid: ["system"],
    cod_confirmed: ["customer", "system"],
    cancelled: ["customer", "admin"],
  },
  paid: {
    packing: ["packer", "pharmacist"],
    cancelled: ["admin"],
  },
  cod_confirmed: {
    packing: ["packer", "pharmacist"],
    cancelled: ["customer", "admin"],
  },
  packing: {
    out_for_delivery: ["packer", "rider", "admin"],
    cancelled: ["admin"],
  },
  out_for_delivery: {
    delivered: ["rider"],
    delivery_failed: ["rider", "admin"],
  },
  delivery_failed: {
    out_for_delivery: ["admin", "pharmacist"],
    cancelled: ["admin"],
  },
};

const REASON_REQUIRED: ReadonlySet<OrderState> = new Set([
  "needs_clarification",
  "rejected",
  "proforma_rejected",
  "cancelled",
  "delivery_failed",
]);

export interface TransitionRule {
  from: OrderState;
  to: OrderState;
  roles: readonly ActorRole[];
  reasonRequired: boolean;
}

// Flat view of the table, used to check that the database copy of the rules has not drifted.
export function listTransitions(): TransitionRule[] {
  return (
    Object.entries(TRANSITIONS) as [OrderState, Partial<Record<OrderState, readonly ActorRole[]>>][]
  ).flatMap(([from, targets]) =>
    (Object.entries(targets) as [OrderState, readonly ActorRole[]][]).map(([to, roles]) => ({
      from,
      to,
      roles,
      reasonRequired: REASON_REQUIRED.has(to),
    })),
  );
}

export function allowedNextStates(from: OrderState): OrderState[] {
  return Object.keys(TRANSITIONS[from] ?? {}) as OrderState[];
}

// Whether this role may make this move; used to decide which buttons to show.
export function canActorTransition(from: OrderState, to: OrderState, role: ActorRole): boolean {
  return TRANSITIONS[from]?.[to]?.includes(role) ?? false;
}

export function isTerminal(state: OrderState): boolean {
  return allowedNextStates(state).length === 0;
}

export interface TransitionInput {
  orderId: string;
  from: OrderState;
  to: OrderState;
  actor: Actor;
  at: Date;
  reason?: string;
}

export function transition(input: TransitionInput): TransitionResult {
  const { orderId, from, to, actor, at, reason } = input;
  const allowedRoles = TRANSITIONS[from]?.[to];

  if (!allowedRoles) {
    return { ok: false, error: { code: "invalid_transition", from, to } };
  }
  if (!allowedRoles.includes(actor.role)) {
    return { ok: false, error: { code: "forbidden_actor", from, to, role: actor.role } };
  }
  const trimmedReason = reason?.trim();
  if (REASON_REQUIRED.has(to) && !trimmedReason) {
    return { ok: false, error: { code: "reason_required", from, to } };
  }

  const event: OrderEvent = {
    orderId,
    from,
    to,
    actor,
    at,
    ...(trimmedReason ? { reason: trimmedReason } : {}),
  };
  return { ok: true, event };
}
