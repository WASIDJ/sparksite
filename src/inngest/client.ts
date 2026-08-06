// src/inngest/client.ts
import { Inngest } from "inngest";

// 说明：inngest 4.14 内置 realtime（inngest/realtime），
// 函数内用 step/client.realtime.publish 即可，无需额外 middleware。
export const inngest = new Inngest({
  id: "sparksite-development",
  optimizeParallelism: true,
});
