import { z } from "zod";

const requiredString = (field) => ({
  error: (issue) => (issue.input === undefined ? `${field} is required` : `${field} must be a string`),
});

export const createServiceSchema = z.object({
  name: z
    .string(requiredString("Name"))
    .trim()
    .min(1, { error: "Name is required" })
    .max(100, { error: "Name must be at most 100 characters" }),
  description: z
    .string({ error: "Description must be a string" })
    .trim()
    .max(500, { error: "Description must be at most 500 characters" })
    .optional(),
});
