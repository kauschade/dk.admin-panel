import { z } from 'zod';
import { emailSchema } from './common';

export const passwordSchema = z
  .string()
  .min(8, 'mínimo 8 caracteres')
  .max(128)
  .regex(/[a-z]/, 'precisa de letra minúscula')
  .regex(/[A-Z]/, 'precisa de letra maiúscula')
  .regex(/[0-9]/, 'precisa de número');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  mfaCode: z.string().length(6).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: passwordSchema,
});

export const acceptInviteSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().min(2).max(120),
  password: passwordSchema,
});

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  companyId: string | null;
  isPlatformAdmin: boolean;
  roles: string[];
  permissions: string[];
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
  company: { id: string; tradeName: string; status: string } | null;
}
