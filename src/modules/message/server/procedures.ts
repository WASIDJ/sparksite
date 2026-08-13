import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";
import { protectedProcedure, createTRPCRouter } from "@/trpc/init";
import { TRPCError } from "@trpc/server";
import z from "zod";

import { consumeCredits } from "@/lib/usage";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

export const messageRouter = createTRPCRouter({
  // getMany
  getMany: protectedProcedure
    .input(
      z.object({
        projectId: z.string().min(1, "Project ID cannot be empty"),
      }),
    )
    .query(async ({ ctx, input }) => {
      const project = await prisma.project.findFirst({
        where: {
          id: input.projectId,
          userId: ctx.userId,
        },
      });
      if (!project) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Project not found or unauthorized",
        });
      }

      const messages = await prisma.message.findMany({
        where: {
          projectId: input.projectId,
        },
        orderBy: {
          createdAt: "asc",
        },
        include: {
          fragment: true,
        },
      });
      return messages;
    }),
  create: protectedProcedure
    .input(
      z.object({
        value: z.string().min(1, "Message cannot be empty"),
        projectId: z.string().min(1, "Project ID cannot be empty"),
        language: z.enum(SUPPORTED_LANGUAGES),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const project = await prisma.project.findFirst({
        where: {
          id: input.projectId,
          userId: ctx.userId,
        },
      });
      if (!project) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Project not found or unauthorized",
        });
      }
      try {
        await consumeCredits();
      } catch (error) {
        if (error instanceof Error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error.message,
          });
        } else {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "You have run out of credits.",
          });
        }
      }

      const createMessage = await prisma.message.create({
        data: {
          projectId: input.projectId,
          content: input.value,
          role: "USER",
          type: "RESULT",
        },
      });
      await inngest.send({
        name: "codeAgent/run",
        data: {
          value: input.value,
          projectId: input.projectId,
          language: input.language,
        },
      });
      return createMessage;
    }),
});
