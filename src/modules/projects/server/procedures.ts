import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";
import { protectedProcedure, createTRPCRouter } from "@/trpc/init";
import { TRPCError } from "@trpc/server";
import { generateSlug } from "random-word-slugs";
import z from "zod";

import { consumeCredits } from "@/lib/usage";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

export const projectRouter = createTRPCRouter({
  getMany: protectedProcedure.query(async ({ ctx }) => {
    const projects = await prisma.project.findMany({
      where: {
        userId: ctx.userId,
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
    return projects;
  }),
  getOne: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1, "Project ID cannot be empty"),
      }),
    )
    .query(async ({ ctx, input }) => {
      const existingProject = await prisma.project.findFirst({
        where: {
          id: input.id,
          userId: ctx.userId,
        },
      });
      if (!existingProject) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Project with ID ${input.id} not found`,
        });
      }
      return existingProject;
    }),
  create: protectedProcedure
    .input(
      z.object({
        value: z
          .string()
          .min(1, "Message cannot be empty")
          .max(1000, "Message cannot exceed 1000 characters"),
        language: z.enum(SUPPORTED_LANGUAGES),
      }),
    )
    .mutation(async ({ ctx, input }) => {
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

      const createProject = await prisma.project.create({
        data: {
          name: generateSlug(2, { format: "title" }),
          userId: ctx.userId,
          messages: {
            create: {
              content: input.value,
              role: "USER",
              type: "RESULT",
            },
          },
        },
      });

      await inngest.send({
        name: "codeAgent/run",
        data: {
          value: input.value,
          projectId: createProject.id,
          language: input.language,
        },
      });
      return createProject;
    }),
});
