import { DEFAULT_CONFIG } from "@campus-share/core";
import { z } from "zod";

export const RequestOtpSchema = z.object({ email: z.string().email().max(254).transform((value) => value.toLowerCase()), campusId: z.string().min(1).optional(), name: z.string().trim().min(1).max(80).default("Campus student") });
export const VerifyOtpSchema = z.object({ email: z.string().email().max(254).transform((value) => value.toLowerCase()), campusId: z.string().min(1), code: z.string().length(6) });
export const OnboardingSchema = z.object({ campusId: z.string().min(1), hostelId: z.string().min(1), consentSignals: z.boolean(), preferences: z.object({ vegOnly: z.boolean().default(false), cuisines: z.array(z.string().max(40)).max(12).default([]), quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("22:00"), quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("08:00") }).default({}) });
export const CreateCartSchema = z.object({ restaurantId: z.string().min(1), minParticipants: z.number().int().min(2).max(20).default(DEFAULT_CONFIG.cartDefaultMinParticipants), minSubtotalPaise: z.number().int().nonnegative().optional() });
export const CartItemSchema = z.object({ menuItemId: z.string().min(1), qty: z.number().int().min(1).max(20), notes: z.string().trim().max(200).default("") });
export const CartPaymentSchema = z.object({ simulateFailure: z.boolean().default(false) });
export const CartRewardsSchema = z.object({ points: z.number().int().min(0).max(10000) });
export const CartExtensionSchema = z.object({ minutes: z.number().int().min(1).max(5) });
export const MessMenuSubmitSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), mealType: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]), text: z.string().trim().min(3).max(1000) });
export const MessMenuVoteSchema = z.object({ tasteRating: z.number().int().min(1).max(5), accuracyVote: z.boolean() });
export const CampusEventSubmitSchema = z.object({ type: z.enum(["EXAM", "CLUB_EVENT", "CURFEW", "FEST"]), title: z.string().trim().min(4).max(120), startsAt: z.string().datetime(), endsAt: z.string().datetime(), expectedParticipants: z.number().int().min(0).max(100_000).default(0) }).refine((event) => new Date(event.endsAt).getTime() > new Date(event.startsAt).getTime(), "End time must be after start time");
export const AccountDeleteSchema = z.object({ confirm: z.literal(true) });
export const AdminFraudReviewSchema = z.object({ status: z.enum(["RESOLVED", "DISMISSED"]) });
export const AdminHostelUpdateSchema = z.object({ gateCurfewTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(), dropPointLabel: z.string().trim().min(2).max(120).optional() });
export const RestaurantCapacitySchema = z.object({ capacityPerSlot: z.number().int().min(0).max(500) });
export const RestaurantBatchAcceptSchema = z.object({ accept: z.literal(true) });
export const PreprepAccuracySchema = z.object({ actualQty: z.number().int().nonnegative().max(1000) });
export const SettingsSchema = z.object({ consentSignals: z.boolean().optional(), notifications: z.object({ carts: z.boolean(), orders: z.boolean(), signals: z.boolean(), dailyNudgeCap: z.number().int().min(0).max(5) }).optional(), preferences: z.object({ vegOnly: z.boolean(), cuisines: z.array(z.string().max(40)).max(12), quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).optional() });
export const OpsConfigSchema = z.object({ CART_WINDOW_MINUTES: z.number().int().min(10).max(20).optional(), BATCH_WINDOW_MINUTES: z.number().int().min(1).max(20).optional(), BATCH_MAX_WAIT_MINUTES: z.number().int().min(1).max(120).optional(), BATCH_DROP_RADIUS_METERS: z.number().int().min(100).max(5000).optional(), BATCH_MAX_ITEMS: z.number().int().min(1).max(100).optional(), BATCH_MAX_WEIGHT_GRAMS: z.number().int().min(1000).max(50000).optional(), FEE_SPLIT_STRATEGY: z.enum(["EQUAL", "PROPORTIONAL_TO_SUBTOTAL", "HYBRID"]).optional(), PREPREP_MIN_CONFIDENCE: z.number().min(0).max(1).optional(), RIDER_COST_PER_TRIP_PAISE: z.number().int().nonnegative().optional(), PAYMENT_COST_PER_ORDER_PAISE: z.number().int().nonnegative().optional(), CAC_PER_STUDENT_PAISE: z.number().int().nonnegative().optional() });
export const SharingSimulationSchema = z.object({ sharedParticipationPercent: z.number().min(0).max(100), participantsPerCart: z.number().int().min(2).max(20), mealType: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]).default("DINNER") });

