import { useClerk } from "@clerk/nextjs";
import { useTRPC } from "@/trpc/client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import TextareaAutosize from "react-textarea-autosize";
import { Form, FormField } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState, useMemo } from "react";
import { ArrowUpIcon, Loader2Icon } from "lucide-react";
import { Usage } from "./usage";
import { useI18n } from "@/lib/i18n/i18n-context";

interface Props {
  projectId: string;
}

export const MessageForm = ({ projectId }: Props) => {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const clerk = useClerk();
  const { t, language } = useI18n();

  const { data: usage } = useQuery(trpc.usage.status.queryOptions());

  const formSchema = useMemo(
    () =>
      z.object({
        value: z
          .string()
          .min(1, t("project.validationEmpty"))
          .max(2000, t("project.validationMax")),
      }),
    [t],
  );

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      value: "",
    },
  });
  const createMessage = useMutation(
    trpc.messages.create.mutationOptions({
      onSuccess: () => {
        form.reset();
        queryClient.invalidateQueries({
          queryKey: trpc.messages.getMany.queryKey({
            projectId: projectId,
          }),
        });
        queryClient.invalidateQueries(trpc.usage.status.queryOptions());
      },
      onError: (error) => {
        toast.error(error.message);
        if (error.data?.code === "UNAUTHORIZED") {
          clerk.openSignIn();
          return;
        }
        if (error.data?.code === "TOO_MANY_REQUESTS") {
          router.push("/pricing");
        }
      },
    }),
  );
  const onSubmit = async (value: z.infer<typeof formSchema>) => {
    await createMessage.mutateAsync({
      value: value.value,
      projectId,
      language,
    });
  };
  const [isFocused, setIsFocused] = useState(false);
  const isPending = createMessage.isPending;
  const isButtonDisabled = isPending || !form.formState.isValid;
  const showUsage = !!usage;
  return (
    <Form {...form}>
      {showUsage && (
        <Usage
          points={usage.remainingPoints}
          msBeforeNext={usage.msBeforeNext}
        />
      )}
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn(
          "relative border p-4 pt-1 rounded-xl bg-sidebar dark:bg-sidebar transition-all",
          isFocused && "shadow-xs",
          showUsage && "rounded-t-none",
        )}
      >
        <FormField
          control={form.control}
          name="value"
          render={({ field }) => {
            return (
              <TextareaAutosize
                {...field}
                disabled={isPending}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                minRows={1}
                maxRows={4}
                placeholder={t("project.inputPlaceholder")}
                className="w-full focus:outline-none resize-none bg-transparent text-sm h-auto overflow-hidden min-h-9"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    form.handleSubmit(onSubmit)(e);
                  }
                }}
              />
            );
          }}
        />
        <div className="flex gap-x-2 items-end justify-between pt-2">
          <div className="text-[10px] text-muted-foreground font-mono">
            <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              <span>&#8984;</span>Enter
            </kbd>
            &nbsp;{t("home.submitHint")}
          </div>
          <Button
            type="submit"
            disabled={isButtonDisabled}
            suppressHydrationWarning
            className={cn(
              "size-8 rounded-full",
              isButtonDisabled && "bg-muted-foreground border",
            )}
          >
            {isPending ? (
              <Loader2Icon
                suppressHydrationWarning
                className="size-4 animate-spin"
              />
            ) : (
              <ArrowUpIcon suppressHydrationWarning />
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
};
