import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";
import { baseProcedure, createTRPCRouter } from "@/trpc/init";
import { generateSlug } from "random-word-slugs";
import z from "zod";

export const projectRouter = createTRPCRouter({
  // getMany
  getMany: baseProcedure.query(async () => {
    const projects = await prisma.project.findMany({
      orderBy: {
        createdAt: "asc",
      },
    });
    return projects;
  }),
  create: baseProcedure
    .input(
      z.object({
        value: z
          .string()
          .min(1, "Message cannot be empty")
          .max(1000, "Message cannot exceed 1000 characters"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const createProject = await prisma.project.create({
        data: {
          name: generateSlug(2, { format: "title" }),
          userId: ctx.userID ?? "default-user-id",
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
        },
      });
      return createProject;
    }),
});
