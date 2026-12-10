/**
 * Admin alert DTOs
 *
 * Input validation for the admin alerts inbox server actions.
 */

import { z } from "zod";

export const AdminAlertFilterSchema = z.object({
  status: z.enum(["OPEN", "ACKNOWLEDGED"]).optional(),
  level: z.enum(["WARN", "ERROR"]).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
});

export type AdminAlertFilterDTO = z.input<typeof AdminAlertFilterSchema>;

export const AdminAlertIdSchema = z.string().min(1).max(64);
