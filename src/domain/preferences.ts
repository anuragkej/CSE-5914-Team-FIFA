import { z } from "zod";
export const preferencesSchema = z.object({
  budgetBasis: z.enum(["household", "person"]).default("household"),
  householdSize: z.number().int().min(1).max(20).default(1),
  budget: z.number().min(1).max(100000),
  bedrooms: z.number().int().min(0).max(6).nullable(),
  distanceMiles: z.number().min(0.1).max(5),
  pets: z.boolean(),
  parking: z.boolean(),
  furnished: z.boolean(),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const DEFAULT_PREFERENCES: Preferences = {
  budgetBasis: "household",
  householdSize: 1,
  budget: 1700,
  bedrooms: null,
  distanceMiles: 3,
  pets: false,
  parking: false,
  furnished: false,
};
export const PREFERENCE_KEY = "leaselens-preferences-v1";
