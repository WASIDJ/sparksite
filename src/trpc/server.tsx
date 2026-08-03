import "server-only";

import { cache } from "react";
import { appRouter } from "./routers/_app";
import { createCallerFactory, createTRPCContext } from "./init";

/**
 * This wraps the `createTRPCContext` helper and provides the required context for the tRPC API when
 * handling a tRPC call from a React Server Component.
 */
const createContext = cache(async () => {
  // You can inject headers or other request details here if needed.
  // const heads = new Headers(await headers());
  return createTRPCContext();
});

export const api = createCallerFactory(appRouter)(createContext);
