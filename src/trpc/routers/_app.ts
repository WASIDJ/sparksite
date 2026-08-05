import { z } from "zod";
import { baseProcedure, createTRPCRouter } from "../init";
import { inngest } from "@/inngest/client";

export const appRouter = createTRPCRouter({
	invoke: baseProcedure
		.input(
			z.object({
				value: z.string(),
			}),
		)
		.mutation(async ({ input }) => {
			// 触发 src/inngest/functions.ts 的 helloWorld（监听 test/hello.world）
			await inngest.send({
				name: "test/hello.world",
				data: {
					value: input.value,
				},
			});
			return { ok: "success", value: input.value };
		}),
	hello: baseProcedure
		.input(z.object({ name: z.string().nullish() }).nullish())
		.query(({ input }) => {
			return {
				greeting: `Hello ${input?.name ?? "world"}`,
			};
		}),
	summarize: baseProcedure
		.input(
			z.object({
				text: z.string(),
			}),
		)
		.mutation(async ({ input }) => {
			// 触发 src/inngest/agent.ts 的 processCodeTask（兼容 app/summary.requested，data.text）
			await inngest.send({
				name: "app/summary.requested",
				data: {
					text: input.text,
				},
			});
			return { ok: "success", text: input.text };
		}),
});
export type AppRouter = typeof appRouter;
