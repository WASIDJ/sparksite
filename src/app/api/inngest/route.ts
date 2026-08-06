import { inngest } from "@/inngest/client";
import { codeAgentFunction } from "@/inngest/functions";
import { processCodeTask } from "@/inngest/agent";
import { serve } from "inngest/next";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [codeAgentFunction, processCodeTask],
});
