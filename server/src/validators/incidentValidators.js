import { z } from "zod";
import { SEVERITIES, STATUSES } from "../models/Incident.js";

const OBJECT_ID = /^[a-f\d]{24}$/i;

const requiredString = (field) => ({
  error: (issue) => (issue.input === undefined ? `${field} is required` : `${field} must be a string`),
});

const oneOf = (field, values) => ({
  error: (issue) =>
    issue.input === undefined ? `${field} is required` : `${field} must be one of: ${values.join(", ")}`,
});

// status and createdBy are not accepted: status is always "open", createdBy comes from the token
export const createIncidentSchema = z.object({
  title: z
    .string(requiredString("Title"))
    .trim()
    .min(5, { error: "Title must be at least 5 characters" })
    .max(120, { error: "Title must be at most 120 characters" }),
  description: z
    .string(requiredString("Description"))
    .trim()
    .min(1, { error: "Description is required" })
    .max(2000, { error: "Description must be at most 2000 characters" }),
  service: z.string(requiredString("Service")).regex(OBJECT_ID, { error: "Service must be a valid ID" }),
  severity: z.enum(SEVERITIES, oneOf("Severity", SEVERITIES)),
});

// Any of the design's statuses passes here; changeStatus decides which moves are allowed
export const changeStatusSchema = z.object({
  status: z.enum(STATUSES, oneOf("Status", STATUSES)),
});

// type and user are not accepted: a note is always type "note" by the logged-in user
export const addNoteSchema = z.object({
  message: z
    .string(requiredString("Message"))
    .trim()
    .min(1, { error: "Message is required" })
    .max(1000, { error: "Message must be at most 1000 characters" }),
});

// An empty query parameter (?status=) counts as not set
const emptyAsUnset = (schema) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

// Query values arrive as strings; a repeated parameter arrives as an array and is rejected
const wholeNumber = (message, min, max, fallback) =>
  z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string({ error: message })
      .regex(/^\d+$/, { error: message })
      .transform(Number)
      .pipe(z.number().min(min, { error: message }).max(max, { error: message }))
      .optional()
      .default(fallback)
  );

export const listIncidentsQuerySchema = z.object({
  status: emptyAsUnset(z.enum(STATUSES, oneOf("Status", STATUSES))),
  severity: emptyAsUnset(z.enum(SEVERITIES, oneOf("Severity", SEVERITIES))),
  service: emptyAsUnset(
    z.string({ error: "Service must be a valid ID" }).regex(OBJECT_ID, { error: "Service must be a valid ID" })
  ),
  // Capped so a huge page can't force a skip over the whole collection (10,000 × 100 = 1M rows)
  page: wholeNumber("Page must be a whole number from 1 to 10000", 1, 10_000, 1),
  limit: wholeNumber("Limit must be a whole number from 1 to 100", 1, 100, 20),
});
