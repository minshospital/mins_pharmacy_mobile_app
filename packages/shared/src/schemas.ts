import { z } from "zod";

export const PaiseSchema = z.number().int().safe();

export const PincodeSchema = z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit pincode");

export const IndianMobileSchema = z
  .string()
  .regex(/^\+91[6-9][0-9]{9}$/, "Enter a valid Indian mobile number");

export const EmailSchema = z.string().trim().toLowerCase().email("Enter a valid email address");

// Mirrors the Supabase Auth policy (supabase/config.toml) so people see the rule before the server rejects it.
export const PasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/[0-9]/, "Include a digit");

export const OtpCodeSchema = z.string().regex(/^[0-9]{6}$/, "Enter the 6 digit code");

export const SignUpSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(100),
  email: EmailSchema,
  password: PasswordSchema,
});
export type SignUp = z.infer<typeof SignUpSchema>;

// Sign-in only checks the shape: the server decides whether the password is right.
export const SignInSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, "Enter your password").max(72),
});
export type SignIn = z.infer<typeof SignInSchema>;

export const AddressSchema = z.object({
  recipientName: z.string().trim().min(1).max(100),
  phone: IndianMobileSchema,
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  pincode: PincodeSchema,
});
export type Address = z.infer<typeof AddressSchema>;

export const InvoiceLineSchema = z.object({
  medicineName: z.string().min(1),
  batch: z.string().min(1),
  expiry: z.string().regex(/^\d{4}-\d{2}$/, "Expiry must be YYYY-MM"),
  quantity: z.number().int().positive(),
  unitPricePaise: PaiseSchema.nonnegative(),
  gstRatePercent: z.number().min(0).max(28),
  lineTotalPaise: PaiseSchema.nonnegative(),
});
export type InvoiceLine = z.infer<typeof InvoiceLineSchema>;

export const InvoiceSchema = z
  .object({
    invoiceNumber: z.string().trim().min(1).max(64),
    invoiceDate: z.string().datetime({ offset: true }),
    lines: z.array(InvoiceLineSchema).min(1),
    cgstPaise: PaiseSchema.nonnegative(),
    sgstPaise: PaiseSchema.nonnegative(),
    igstPaise: PaiseSchema.nonnegative(),
    totalPaise: PaiseSchema.nonnegative(),
  })
  .refine((inv) => inv.lines.reduce((sum, l) => sum + l.lineTotalPaise, 0) === inv.totalPaise, {
    message: "Invoice total does not match the sum of its lines",
    path: ["totalPaise"],
  });
export type Invoice = z.infer<typeof InvoiceSchema>;

export const MedicineSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  manufacturer: z.string().optional(),
  mrpPaise: PaiseSchema.nonnegative(),
  gstRatePercent: z.number().min(0).max(28),
  schedule: z.enum(["OTC", "H", "H1", "X"]),
});
export type Medicine = z.infer<typeof MedicineSchema>;

export const StockSchema = z.object({
  medicineId: z.string().min(1),
  quantity: z.number().int().nonnegative(),
  batch: z.string().min(1),
  expiry: z.string().regex(/^\d{4}-\d{2}$/),
});
export type Stock = z.infer<typeof StockSchema>;

// What a pharmacist sends: medicines and quantities only. Prices and stock come from the
// pharmacy cache on the server (send_proforma), never from the client.
export const ProformaLineInputSchema = z.object({
  medicineId: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(999),
  substituteFor: z.string().trim().max(200).optional(),
});
export type ProformaLineInput = z.infer<typeof ProformaLineInputSchema>;

export const SendProformaInputSchema = z.object({
  orderId: z.string().uuid(),
  lines: z
    .array(ProformaLineInputSchema)
    .min(1, "Add at least one medicine")
    .max(50, "A proforma can have at most 50 lines")
    .refine((lines) => new Set(lines.map((l) => l.medicineId)).size === lines.length, {
      message: "Each medicine can only be added once",
    }),
});
export type SendProformaInput = z.infer<typeof SendProformaInputSchema>;

export const StaffRoleSchema = z.enum(["pharmacist", "packer", "rider", "admin"]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const CreateStaffSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  fullName: z.string().trim().min(1, "Enter the staff member's name").max(100),
  role: StaffRoleSchema,
  temporaryPassword: PasswordSchema.min(12, "The temporary password needs at least 12 characters"),
});
export type CreateStaff = z.infer<typeof CreateStaffSchema>;

// "customer" removes someone from staff.
export const SetRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.union([StaffRoleSchema, z.literal("customer")]),
});
export type SetRole = z.infer<typeof SetRoleSchema>;

const MAX_SETTING_PAISE = 10_000_00;

export const DeliverySettingsSchema = z.object({
  pincodes: z
    .array(PincodeSchema)
    .min(1, "Add at least one delivery pincode")
    .max(500, "At most 500 pincodes")
    .refine((codes) => new Set(codes).size === codes.length, {
      message: "Each pincode can only be listed once",
    }),
  deliveryFeePaise: PaiseSchema.nonnegative().max(MAX_SETTING_PAISE),
  minOrderPaise: PaiseSchema.nonnegative().max(MAX_SETTING_PAISE),
});
export type DeliverySettings = z.infer<typeof DeliverySettingsSchema>;
