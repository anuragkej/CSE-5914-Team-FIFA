import { z } from "zod";
export const preferencesSchema = z.object({
  budget: z.number().min(1).max(100000),
  bedrooms: z.number().int().min(0).max(6).nullable(),
  distanceMiles: z.number().min(0.1).max(5),
  pets: z.boolean(),
  parking: z.boolean(),
  furnished: z.boolean(),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const DEFAULT_PREFERENCES: Preferences = {
  budget: 1700,
  bedrooms: null,
  distanceMiles: 3,
  pets: false,
  parking: false,
  furnished: false,
};
export const PREFERENCE_KEY = "leaselens-preferences-v1";
