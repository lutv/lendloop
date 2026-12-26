import {
  anyApi,
  type ApiFromModules,
  type FilterApi,
  type FunctionReference,
} from "convex/server";
import type * as admin from "../admin";
import type * as automation from "../automation";
import type * as loans from "../loans";
import type * as tools from "../tools";
import type * as users from "../users";

type FullApi = ApiFromModules<{
  admin: typeof admin;
  automation: typeof automation;
  loans: typeof loans;
  tools: typeof tools;
  users: typeof users;
}>;

export const api: FilterApi<
  FullApi,
  FunctionReference<"query" | "mutation" | "action", "public">
> = anyApi as unknown as FilterApi<
  FullApi,
  FunctionReference<"query" | "mutation" | "action", "public">
>;

export const internal: FilterApi<
  FullApi,
  FunctionReference<"query" | "mutation" | "action", "internal">
> = anyApi as unknown as FilterApi<
  FullApi,
  FunctionReference<"query" | "mutation" | "action", "internal">
>;
